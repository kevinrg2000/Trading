/**
 * TradeLogger — persists trade records to Supabase (PostgreSQL) and exposes
 * the self-learning feedback loop used by StrategyManager.
 *
 * All methods are async because Supabase uses the network.
 *
 * Self-Learning Algorithm (simplified Q-learning inspired):
 *   - Evaluate the last N closed trades (LEARNING_WINDOW)
 *   - Compute win rate and average PnL%
 *   - If performance is poor  → tighten entry filters (raise confidence bar,
 *     require MACD confirmation, tighten RSI thresholds toward 50)
 *   - If performance is strong → slightly relax filters to capture more signals
 *   - Thresholds are bounded to prevent extreme drift
 *
 * Supabase tables required — run supabase/schema.sql in the SQL editor first.
 */

import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { TradeRecord, AdaptiveThresholds } from '../types';
import { logger } from '../utils/Logger';

const DEFAULT_THRESHOLDS: AdaptiveThresholds = {
  rsiOversold:             30,
  rsiOverbought:           70,
  macdConfirmRequired:     false,
  bbBounceConfirmRequired: false,
  minConfidence:           0.55,
  updatedAt:               Date.now(),
};

// Absolute bounds to prevent runaway adaptation
const BOUNDS = {
  rsiOversold:   { min: 20, max: 42 },
  rsiOverbought: { min: 58, max: 80 },
  minConfidence: { min: 0.45, max: 0.85 },
};

// ─── Row shapes (match schema.sql column names) ──────────────────────────────

interface TradeRow {
  id:           string;
  symbol:       string;
  direction:    string;
  entry_price:  number;
  exit_price:   number | null;
  amount:       number;
  cost_usdt:    number;
  sl_price:     number;
  tp_price:     number;
  status:       string;
  opened_at:    number;
  closed_at:    number | null;
  pnl_usdt:     number | null;
  pnl_pct:      number | null;
  close_reason: string | null;
  indicators:       Record<string, unknown>;
  regime:           string;
  high_water_mark:  number | null;
}

interface ThresholdRow {
  id:                    number;
  rsi_oversold:          number;
  rsi_overbought:        number;
  macd_confirm_required: boolean;
  bb_bounce_confirm:     boolean;
  min_confidence:        number;
  updated_at:            number;
}

export class TradeLogger {
  private db: SupabaseClient;
  private readonly learningWindow: number;
  private readonly winRateThreshold: number;

  constructor(supabaseUrl: string, supabaseKey: string, learningWindow = 10, winRateThreshold = 0.6) {
    if (!supabaseUrl || !supabaseKey) {
      throw new Error('SUPABASE_URL and SUPABASE_SERVICE_KEY are required');
    }
    this.db = createClient(supabaseUrl, supabaseKey, {
      auth: { persistSession: false },
    });
    this.learningWindow   = learningWindow;
    this.winRateThreshold = winRateThreshold;
    logger.info('TradeLogger initialised (Supabase)', { learningWindow });
  }

  // ─── Connectivity check ───────────────────────────────────────────────────

  /** Call once at startup to verify connection and seed default thresholds. */
  async init(): Promise<void> {
    const { error } = await this.db.from('thresholds').select('id').eq('id', 1).maybeSingle();
    if (error) throw new Error(`Supabase connection failed: ${error.message}`);

    // Seed default thresholds row if it doesn't exist yet
    await this.db.from('thresholds').upsert(
      {
        id:                    1,
        rsi_oversold:          DEFAULT_THRESHOLDS.rsiOversold,
        rsi_overbought:        DEFAULT_THRESHOLDS.rsiOverbought,
        macd_confirm_required: DEFAULT_THRESHOLDS.macdConfirmRequired,
        bb_bounce_confirm:     DEFAULT_THRESHOLDS.bbBounceConfirmRequired,
        min_confidence:        DEFAULT_THRESHOLDS.minConfidence,
        updated_at:            DEFAULT_THRESHOLDS.updatedAt,
      },
      { onConflict: 'id', ignoreDuplicates: true }   // only insert if absent
    );

    logger.info('Supabase connection OK — thresholds row ready');
  }

  // ─── Trade CRUD ───────────────────────────────────────────────────────────

  async openTrade(trade: Omit<TradeRecord, 'id' | 'status'>): Promise<TradeRecord> {
    const id = crypto.randomUUID();
    const row: TradeRow = {
      id,
      symbol:       trade.symbol,
      direction:    trade.direction,
      entry_price:  trade.entryPrice,
      exit_price:   null,
      amount:       trade.amount,
      cost_usdt:    trade.costUsdt,
      sl_price:     trade.slPrice,
      tp_price:     trade.tpPrice,
      status:       'open',
      opened_at:    trade.openedAt,
      closed_at:    null,
      pnl_usdt:     null,
      pnl_pct:      null,
      close_reason: null,
      indicators:       trade.indicators as unknown as Record<string, unknown>,
      regime:           trade.regime,
      high_water_mark:  trade.entryPrice,   // initialise to entry price
    };

    const { error } = await this.db.from('trades').insert(row);
    if (error) throw new Error(`openTrade insert failed: ${error.message}`);

    const record: TradeRecord = { ...trade, id, status: 'open', highWaterMark: trade.entryPrice };

    logger.info(`Trade OPENED [${id.slice(0, 8)}]`, {
      symbol:    record.symbol,
      direction: record.direction,
      entry:     record.entryPrice,
      sl:        record.slPrice,
      tp:        record.tpPrice,
    });

    return record;
  }

  async closeTrade(
    id: string,
    exitPrice: number,
    closeReason: TradeRecord['closeReason']
  ): Promise<TradeRecord | null> {
    // Fetch the open trade first
    const { data, error: fetchErr } = await this.db
      .from('trades')
      .select('*')
      .eq('id', id)
      .eq('status', 'open')
      .single();

    if (fetchErr || !data) {
      logger.warn(`closeTrade: no open trade found with id ${id}`);
      return null;
    }

    const trade = this.rowToRecord(data as TradeRow);
    const multiplier = trade.direction === 'BUY' ? 1 : -1;
    const pnlUsdt    = (exitPrice - trade.entryPrice) * trade.amount * multiplier;
    const pnlPct     = (pnlUsdt / trade.costUsdt) * 100;
    const closedAt   = Date.now();

    const { error: updateErr } = await this.db
      .from('trades')
      .update({
        exit_price:   exitPrice,
        pnl_usdt:     pnlUsdt,
        pnl_pct:      pnlPct,
        close_reason: closeReason,
        status:       'closed',
        closed_at:    closedAt,
      })
      .eq('id', id);

    if (updateErr) throw new Error(`closeTrade update failed: ${updateErr.message}`);

    const closed: TradeRecord = {
      ...trade,
      exitPrice,
      pnlUsdt,
      pnlPct,
      closeReason,
      status: 'closed',
      closedAt,
    };

    const sign = pnlUsdt >= 0 ? '+' : '';
    logger.info(`Trade CLOSED [${id.slice(0, 8)}] — ${closeReason?.toUpperCase()}`, {
      exitPrice,
      pnlUsdt: `${sign}${pnlUsdt.toFixed(4)} USDT`,
      pnlPct:  `${sign}${pnlPct.toFixed(3)}%`,
    });

    // Trigger self-learning after every closed trade (non-blocking)
    this.adapt().catch(err =>
      logger.error('adapt() failed after closeTrade', { error: String(err) })
    );

    return closed;
  }

  /** Persist the high-water mark for a trade (only called when price makes a new extreme). */
  async updateHighWaterMark(id: string, hwm: number): Promise<void> {
    const { error } = await this.db
      .from('trades')
      .update({ high_water_mark: hwm })
      .eq('id', id)
      .eq('status', 'open');
    if (error) throw new Error(`updateHighWaterMark failed: ${error.message}`);
  }

  /** Update the SL (and optionally TP) of an open trade in-place. */
  async updateTradeSL(id: string, newSL: number, newTP?: number): Promise<void> {
    const update: Record<string, number> = { sl_price: newSL };
    if (newTP !== undefined) update['tp_price'] = newTP;

    const { error } = await this.db
      .from('trades')
      .update(update)
      .eq('id', id)
      .eq('status', 'open');

    if (error) throw new Error(`updateTradeSL failed: ${error.message}`);
  }

  async getOpenTrades(): Promise<TradeRecord[]> {
    const { data, error } = await this.db
      .from('trades')
      .select('*')
      .eq('status', 'open');

    if (error) {
      logger.error('getOpenTrades failed', { error: error.message });
      return [];
    }
    return (data as TradeRow[]).map(this.rowToRecord);
  }

  async getRecentClosedTrades(n: number): Promise<TradeRecord[]> {
    const { data, error } = await this.db
      .from('trades')
      .select('*')
      .eq('status', 'closed')
      .order('closed_at', { ascending: false })
      .limit(n);

    if (error) {
      logger.error('getRecentClosedTrades failed', { error: error.message });
      return [];
    }
    return (data as TradeRow[]).map(this.rowToRecord);
  }

  // ─── Adaptive Thresholds ─────────────────────────────────────────────────

  async loadThresholds(): Promise<AdaptiveThresholds> {
    const { data, error } = await this.db
      .from('thresholds')
      .select('*')
      .eq('id', 1)
      .single();

    if (error || !data) {
      logger.warn('loadThresholds: could not read from Supabase, using defaults');
      return { ...DEFAULT_THRESHOLDS };
    }

    const row = data as ThresholdRow;
    return {
      rsiOversold:             row.rsi_oversold,
      rsiOverbought:           row.rsi_overbought,
      macdConfirmRequired:     row.macd_confirm_required,
      bbBounceConfirmRequired: row.bb_bounce_confirm,
      minConfidence:           row.min_confidence,
      updatedAt:               row.updated_at,
    };
  }

  private async saveThresholds(t: AdaptiveThresholds): Promise<void> {
    const { error } = await this.db.from('thresholds').upsert(
      {
        id:                    1,
        rsi_oversold:          t.rsiOversold,
        rsi_overbought:        t.rsiOverbought,
        macd_confirm_required: t.macdConfirmRequired,
        bb_bounce_confirm:     t.bbBounceConfirmRequired,
        min_confidence:        t.minConfidence,
        updated_at:            t.updatedAt,
      },
      { onConflict: 'id' }
    );
    if (error) throw new Error(`saveThresholds upsert failed: ${error.message}`);
  }

  // ─── Self-Learning Core ───────────────────────────────────────────────────

  async adapt(): Promise<void> {
    const recent = await this.getRecentClosedTrades(this.learningWindow);
    if (recent.length < Math.floor(this.learningWindow / 2)) {
      logger.debug('Not enough trades for adaptation yet', { count: recent.length });
      return;
    }

    const wins    = recent.filter(t => (t.pnlUsdt ?? 0) > 0).length;
    const winRate = wins / recent.length;
    const avgPnl  = recent.reduce((s, t) => s + (t.pnlPct ?? 0), 0) / recent.length;

    const current = await this.loadThresholds();
    const next    = { ...current, updatedAt: Date.now() };

    const deviation = winRate - this.winRateThreshold;
    const stepRsi   = Math.min(Math.abs(deviation) * 10, 3);
    const stepConf  = Math.min(Math.abs(deviation) * 0.2, 0.05);

    if (deviation < 0) {
      // Underperforming → tighten filters
      next.rsiOversold   = clamp(current.rsiOversold   - stepRsi,  BOUNDS.rsiOversold.min,   BOUNDS.rsiOversold.max);
      next.rsiOverbought = clamp(current.rsiOverbought + stepRsi,  BOUNDS.rsiOverbought.min, BOUNDS.rsiOverbought.max);
      next.minConfidence = clamp(current.minConfidence + stepConf, BOUNDS.minConfidence.min, BOUNDS.minConfidence.max);

      const recentLosses = recent.slice(0, 3).filter(t => (t.pnlUsdt ?? 0) < 0).length;
      if (recentLosses >= 3) {
        next.macdConfirmRequired     = true;
        next.bbBounceConfirmRequired = true;
      }
    } else {
      // Outperforming → widen slightly
      next.rsiOversold   = clamp(current.rsiOversold   + stepRsi / 2, BOUNDS.rsiOversold.min,   BOUNDS.rsiOversold.max);
      next.rsiOverbought = clamp(current.rsiOverbought - stepRsi / 2, BOUNDS.rsiOverbought.min, BOUNDS.rsiOverbought.max);
      next.minConfidence = clamp(current.minConfidence - stepConf / 2, BOUNDS.minConfidence.min, BOUNDS.minConfidence.max);

      if (winRate >= 0.75 && avgPnl > 0) {
        next.macdConfirmRequired     = false;
        next.bbBounceConfirmRequired = false;
      }
    }

    await this.saveThresholds(next);

    logger.info('🧠 Thresholds adapted (self-learning)', {
      trades:        recent.length,
      winRate:       `${(winRate * 100).toFixed(1)}%`,
      avgPnl:        `${avgPnl.toFixed(3)}%`,
      rsiOversold:   `${current.rsiOversold} → ${next.rsiOversold}`,
      rsiOverbought: `${current.rsiOverbought} → ${next.rsiOverbought}`,
      minConfidence: `${current.minConfidence.toFixed(2)} → ${next.minConfidence.toFixed(2)}`,
      macdRequired:  next.macdConfirmRequired,
    });
  }

  // ─── Helpers ─────────────────────────────────────────────────────────────

  private rowToRecord(row: TradeRow): TradeRecord {
    return {
      id:          row.id,
      symbol:      row.symbol,
      direction:   row.direction as 'BUY' | 'SELL',
      entryPrice:  row.entry_price,
      exitPrice:   row.exit_price ?? undefined,
      amount:      row.amount,
      costUsdt:    row.cost_usdt,
      slPrice:     row.sl_price,
      tpPrice:     row.tp_price,
      status:      row.status as TradeRecord['status'],
      openedAt:    row.opened_at,
      closedAt:    row.closed_at ?? undefined,
      pnlUsdt:     row.pnl_usdt ?? undefined,
      pnlPct:      row.pnl_pct ?? undefined,
      closeReason: row.close_reason as TradeRecord['closeReason'],
      indicators:     row.indicators as unknown as TradeRecord['indicators'],
      regime:         row.regime as TradeRecord['regime'],
      highWaterMark:  row.high_water_mark ?? row.entry_price,  // fallback for old rows
    };
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}
