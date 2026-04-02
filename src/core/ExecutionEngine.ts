/**
 * ExecutionEngine — places and manages orders via CCXT.
 *
 * monitorPositions() now applies 3-phase exit management per tick:
 *   1. Static SL/TP hit check (original levels)
 *   2. Dynamic trailing SL update (breakeven → trailing)
 *   3. Early TP detection (reversal signals + sufficient profit)
 */

import { Exchange } from 'ccxt';
import { EventEmitter } from 'events';
import {
  TradeRecord,
  OrderResult,
  IndicatorSnapshot,
  MarketRegime,
} from '../types';
import { RiskManager, PositionSize } from './RiskManager';
import { TradeLogger } from '../learning/TradeLogger';
import { CircuitBreaker } from '../utils/CircuitBreaker';
import { logger } from '../utils/Logger';

export class ExecutionEngine extends EventEmitter {
  private exchange: Exchange;
  private riskManager: RiskManager;
  private tradeLogger: TradeLogger;
  private circuitBreaker: CircuitBreaker;
  private readonly maxOpenTrades: number;
  private readonly maxOpenTradesPerSymbol: number;
  readonly symbol: string;

  // HWM is now persisted in Supabase — no in-memory Map needed

  constructor(
    exchange: Exchange,
    riskManager: RiskManager,
    tradeLogger: TradeLogger,
    circuitBreaker: CircuitBreaker,
    symbol: string,
    maxOpenTrades = 3,
    maxOpenTradesPerSymbol = 2
  ) {
    super();
    this.exchange                = exchange;
    this.riskManager             = riskManager;
    this.tradeLogger             = tradeLogger;
    this.circuitBreaker          = circuitBreaker;
    this.symbol                  = symbol;
    this.maxOpenTrades           = maxOpenTrades;
    this.maxOpenTradesPerSymbol  = maxOpenTradesPerSymbol;
  }

  // ─── Order Entry ──────────────────────────────────────────────────────────

  async openPosition(
    direction: 'BUY' | 'SELL',
    balance: number,
    currentPrice: number,
    indicators: IndicatorSnapshot,
    regime: MarketRegime
  ): Promise<TradeRecord | null> {
    if (this.circuitBreaker.isTriggered()) {
      logger.warn(`[${this.symbol}] Circuit breaker active — trade blocked`);
      return null;
    }
    if (!this.riskManager.hasSufficientBalance(balance)) return null;

    const allOpen = await this.tradeLogger.getOpenTrades();

    if (allOpen.length >= this.maxOpenTrades) {
      logger.debug(`[${this.symbol}] Global max reached (${allOpen.length}/${this.maxOpenTrades})`);
      return null;
    }
    const symbolOpen = allOpen.filter(t => t.symbol === this.symbol).length;
    if (symbolOpen >= this.maxOpenTradesPerSymbol) {
      logger.debug(`[${this.symbol}] Symbol max reached (${symbolOpen}/${this.maxOpenTradesPerSymbol})`);
      return null;
    }

    const sizing = this.riskManager.calcPosition(direction, currentPrice, balance, indicators);
    if (!sizing) return null;

    try {
      const orderResult = await this.placeOrder(direction, sizing, currentPrice);
      const actualEntry = orderResult.price || currentPrice;

      const record = await this.tradeLogger.openTrade({
        symbol: this.symbol, direction,
        entryPrice:    actualEntry,
        amount:        sizing.amountBase,
        costUsdt:      sizing.costUsdt,
        slPrice:       sizing.slPrice,
        tpPrice:       sizing.tpPrice,
        openedAt:      Date.now(),
        highWaterMark: actualEntry,   // TradeLogger will persist this
        indicators, regime,
      });

      // HWM initialised to entry price inside TradeLogger.openTrade

      this.emit('trade:opened', record);
      return record;
    } catch (err) {
      logger.error(`[${this.symbol}] openPosition failed`, { error: String(err), direction });
      return null;
    }
  }

  // ─── Position Monitor ─────────────────────────────────────────────────────

  /**
   * Called every tick. Applies 3-phase exit logic:
   *   1. Check if current SL/TP has been hit → close immediately
   *   2. Compute new dynamic SL (breakeven or trail) → update in DB if improved
   *   3. Check early TP signal → close to lock gains
   *
   * @param indicators  latest indicator snapshot — used for trailing distance
   *                    and early TP detection. Pass null if not yet available.
   */
  async monitorPositions(
    currentPrice: number,
    indicators: IndicatorSnapshot | null
  ): Promise<void> {
    const allOpen  = await this.tradeLogger.getOpenTrades();
    const myTrades = allOpen.filter(t => t.symbol === this.symbol);

    for (const trade of myTrades) {
      try {
        // ── 1. Static SL/TP hit ─────────────────────────────────────────────
        const exitReason = this.riskManager.checkExit(
          trade.direction, currentPrice, trade.slPrice, trade.tpPrice
        );

        if (exitReason) {
          await this.closePosition(trade, currentPrice, exitReason);
          continue;
        }

        // Skip dynamic logic if we don't have indicators yet
        if (!indicators) continue;

        // ── 2. Dynamic trailing SL ──────────────────────────────────────────
        await this.updateHWM(trade, currentPrice);
        const hwm = trade.highWaterMark;   // already updated by updateHWM above

        const trailResult = this.riskManager.calcDynamicSL(
          trade.direction, trade.entryPrice, currentPrice,
          trade.slPrice, hwm, indicators
        );

        if (trailResult) {
          await this.tradeLogger.updateTradeSL(trade.id, trailResult.newSL);
          // Update local copy so early-TP check below uses latest SL
          trade.slPrice = trailResult.newSL;

          logger.info(`[${this.symbol}] SL updated → ${trailResult.phase.toUpperCase()} [${trade.id.slice(0, 8)}]`, {
            oldSL:  trade.slPrice.toFixed(4),
            newSL:  trailResult.newSL.toFixed(4),
            reason: trailResult.reason,
          });
        }

        // ── 3. Early Take-Profit ────────────────────────────────────────────
        const takeEarly = this.riskManager.shouldTakeEarlyProfit(
          trade.direction, trade.entryPrice, currentPrice, trade.tpPrice, indicators
        );

        if (takeEarly) {
          logger.info(`[${this.symbol}] Early TP triggered [${trade.id.slice(0, 8)}]`, {
            price:     currentPrice.toFixed(4),
            profitPct: (((currentPrice - trade.entryPrice) / trade.entryPrice) * 100).toFixed(3) + '%',
          });
          await this.closePosition(trade, currentPrice, 'take_profit');
        }
      } catch (err) {
        logger.error(`[${this.symbol}] Monitor error for trade ${trade.id.slice(0, 8)}`, {
          error: String(err),
        });
      }
    }
  }

  // ─── Brain-triggered emergency exit ──────────────────────────────────────

  /**
   * Called when Brain emits EMERGENCY_CLOSE.
   * Closes every open position for this symbol immediately at market price.
   */
  async emergencyCloseAll(currentPrice: number): Promise<void> {
    const allOpen  = await this.tradeLogger.getOpenTrades();
    const myTrades = allOpen.filter(t => t.symbol === this.symbol);

    if (myTrades.length === 0) return;

    logger.warn(`[${this.symbol}] Brain EMERGENCY_CLOSE — closing ${myTrades.length} position(s)`);

    for (const trade of myTrades) {
      try {
        await this.closePosition(trade, currentPrice, 'brain_reversal');
      } catch (err) {
        logger.error(`[${this.symbol}] emergencyCloseAll failed for trade ${trade.id.slice(0, 8)}`, {
          error: String(err),
        });
      }
    }
  }

  // ─── Private ─────────────────────────────────────────────────────────────

  /** Persist HWM only when price reaches a new extreme — minimises DB writes. */
  private async updateHWM(trade: TradeRecord, currentPrice: number): Promise<void> {
    const updated = trade.direction === 'BUY'
      ? Math.max(trade.highWaterMark, currentPrice)
      : Math.min(trade.highWaterMark, currentPrice);

    if (updated !== trade.highWaterMark) {
      await this.tradeLogger.updateHighWaterMark(trade.id, updated);
      trade.highWaterMark = updated;   // update local copy for this tick
    }
  }

  private async closePosition(
    trade: TradeRecord,
    exitPrice: number,
    reason: TradeRecord['closeReason']
  ): Promise<void> {
    const closeSide = trade.direction === 'BUY' ? 'SELL' : 'BUY';
    await this.exchange.createMarketOrder(this.symbol, closeSide, trade.amount);

    const closed = await this.tradeLogger.closeTrade(trade.id, exitPrice, reason);
    if (!closed) return;

    const tripped = this.circuitBreaker.registerPnl(closed.pnlUsdt ?? 0);
    if (tripped) this.emit('circuit:trip', this.circuitBreaker.getState());

    this.emit('trade:closed', closed);
  }

  private async placeOrder(
    direction: 'BUY' | 'SELL',
    sizing: PositionSize,
    currentPrice: number
  ): Promise<OrderResult> {
    const side   = direction.toLowerCase() as 'buy' | 'sell';
    const amount = sizing.amountBase;
    const raw    = await this.exchange.createMarketOrder(this.symbol, side, amount);

    const result: OrderResult = {
      orderId:   String(raw.id),
      symbol:    raw.symbol,
      side,
      type:      'market',
      price:     (raw.average ?? raw.price ?? currentPrice) as number,
      amount:    (raw.amount ?? amount) as number,
      cost:      (raw.cost   ?? sizing.costUsdt) as number,
      status:    String(raw.status),
      timestamp: (raw.timestamp ?? Date.now()) as number,
    };

    logger.info(`[${this.symbol}] Order placed — ${direction} ${amount.toFixed(6)}`, {
      orderId: result.orderId,
      price:   result.price.toFixed(4),
      cost:    result.cost.toFixed(2) + ' USDT',
    });

    return result;
  }
}
