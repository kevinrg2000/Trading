/**
 * ╔══════════════════════════════════════════════════════════════╗
 * ║                        BotWOW                               ║
 * ║     Multi-Symbol Scalping Bot with Self-Learning            ║
 * ╚══════════════════════════════════════════════════════════════╝
 *
 * Each symbol runs as an independent SymbolSession with its own
 * DataIngestor and ExecutionEngine. All sessions share:
 *   - TradeLogger  (single Supabase connection)
 *   - CircuitBreaker (global daily PnL across all symbols)
 *   - RiskManager  (stateless, safe to share)
 */

import 'dotenv/config';

import { DataIngestor }      from './core/DataIngestor';
import { StrategyManager }   from './core/StrategyManager';
import { RiskManager }       from './core/RiskManager';
import { ExecutionEngine }   from './core/ExecutionEngine';
import { TradeLogger }       from './learning/TradeLogger';
import { TradeHistoryFile }  from './learning/TradeHistoryFile';
import { Brain }             from './brain/Brain';
import { CircuitBreaker }    from './utils/CircuitBreaker';
import { logger }            from './utils/Logger';
import { TradeRecord }       from './types';

// ─── Config ──────────────────────────────────────────────────────────────────

const CONFIG = {
  exchangeId:        process.env['EXCHANGE_ID']           ?? 'binance',
  apiKey:            process.env['API_KEY']               ?? '',
  apiSecret:         process.env['API_SECRET']            ?? '',
  sandbox:           process.env['SANDBOX_MODE']          !== 'false',
  // Comma-separated list: BTC/USDT,ETH/USDT,SOL/USDT
  symbols:           (process.env['SYMBOLS'] ?? process.env['SYMBOL'] ?? 'BTC/USDT')
                       .split(',').map(s => s.trim()).filter(Boolean),
  timeframe:         process.env['TIMEFRAME']             ?? '1m',
  maxDailyLossPct:   Number(process.env['MAX_DAILY_LOSS_PCT']  ?? 5),
  riskPerTradePct:   Number(process.env['RISK_PER_TRADE_PCT']  ?? 1),
  slPct:             Number(process.env['SL_PCT']              ?? 0.5),
  tpPct:             Number(process.env['TP_PCT']              ?? 1.0),
  orderAmountUsdt:   Number(process.env['ORDER_AMOUNT_USDT']   ?? 10),
  minLiquidityDepth: Number(process.env['MIN_LIQUIDITY_DEPTH'] ?? 1),
  maxOpenTrades:          Number(process.env['MAX_OPEN_TRADES']            ?? 3),
  maxOpenTradesPerSymbol: Number(process.env['MAX_OPEN_TRADES_PER_SYMBOL'] ?? 2),
  breakevenTriggerPct:    Number(process.env['BREAKEVEN_TRIGGER_PCT']    ?? 0.3),
  trailTriggerPct:        Number(process.env['TRAIL_TRIGGER_PCT']        ?? 0.5),
  trailDistancePct:       Number(process.env['TRAIL_DISTANCE_PCT']       ?? 0.3),
  earlyTpRsiThreshold:    Number(process.env['EARLY_TP_RSI_THRESHOLD']   ?? 72),
  learningWindow:         Number(process.env['LEARNING_WINDOW']          ?? 15),
  winRateThreshold:  Number(process.env['WIN_RATE_THRESHOLD']  ?? 0.6),
  tickIntervalMs:    Number(process.env['TICK_INTERVAL_MS']    ?? 15_000),
  orderBookIntervalMs: 60_000,
  // Brain (DeepSeek / Ollama)
  ollamaHost:        process.env['OLLAMA_HOST']  ?? 'http://localhost:11434',
  ollamaModel:       process.env['OLLAMA_MODEL'] ?? 'deepseek-r1:14b',
  // Minimum Brain confidence (0–100) to act on BUY/SELL signals
  brainMinConfidence: Number(process.env['BRAIN_MIN_CONFIDENCE'] ?? 55),
  tradeHistoryFile:   process.env['TRADE_HISTORY_FILE'] ?? 'trade_history.json',
};

// ─── SymbolSession ────────────────────────────────────────────────────────────

/**
 * Encapsulates one symbol's trading loop.
 * Multiple sessions run concurrently, sharing TradeLogger and CircuitBreaker.
 */
class SymbolSession {
  readonly symbol: string;
  private dataIngestor: DataIngestor;
  private strategyManager: StrategyManager;
  private executionEngine: ExecutionEngine;
  private brain: Brain;
  private intervalHandle: ReturnType<typeof setInterval> | null = null;
  private lastOrderBookRefresh = 0;
  private readonly circuitBreaker: CircuitBreaker;
  private readonly tradeLogger: TradeLogger;
  private readonly historyFile: TradeHistoryFile;

  constructor(
    symbol: string,
    tradeLogger: TradeLogger,
    circuitBreaker: CircuitBreaker,
    riskManager: RiskManager,
    historyFile: TradeHistoryFile
  ) {
    this.symbol         = symbol;
    this.tradeLogger    = tradeLogger;
    this.circuitBreaker = circuitBreaker;
    this.historyFile    = historyFile;

    this.dataIngestor = new DataIngestor(
      CONFIG.exchangeId,
      CONFIG.apiKey,
      CONFIG.apiSecret,
      symbol,
      CONFIG.timeframe,
      CONFIG.sandbox
    );

    this.strategyManager = new StrategyManager(tradeLogger);

    this.brain = new Brain(historyFile, CONFIG.ollamaModel, CONFIG.ollamaHost);

    this.executionEngine = new ExecutionEngine(
      this.dataIngestor.getExchange(),
      riskManager,
      tradeLogger,
      circuitBreaker,
      symbol,
      CONFIG.maxOpenTrades,
      CONFIG.maxOpenTradesPerSymbol
    );

    this.executionEngine.on('trade:opened', (trade: TradeRecord) => {
      logger.info(`📈 [${symbol}] Trade opened [${trade.id.slice(0, 8)}]`, {
        direction: trade.direction,
        entry:     trade.entryPrice.toFixed(4),
        sl:        trade.slPrice.toFixed(4),
        tp:        trade.tpPrice.toFixed(4),
      });
    });

    this.executionEngine.on('trade:closed', (trade: TradeRecord) => {
      const emoji = (trade.pnlUsdt ?? 0) >= 0 ? '✅' : '❌';
      logger.info(`${emoji} [${symbol}] Trade closed [${trade.id.slice(0, 8)}]`, {
        reason: trade.closeReason,
        pnl:    `${(trade.pnlUsdt ?? 0).toFixed(4)} USDT`,
        pnlPct: `${(trade.pnlPct  ?? 0).toFixed(3)}%`,
      });
      // Persist to local trade_history.json for Brain's short-term memory
      this.historyFile.append(trade).catch(err =>
        logger.warn(`[${symbol}] TradeHistoryFile append failed`, { error: String(err) })
      );
    });

    this.executionEngine.on('circuit:trip', () => {
      logger.error('🔴 Circuit breaker tripped — all sessions will halt');
    });
  }

  async start(): Promise<void> {
    await this.dataIngestor.start();

    const book   = await this.dataIngestor.snapshotOrderBook();
    const regime = this.strategyManager.detectRegime(book);
    this.lastOrderBookRefresh = Date.now();

    logger.info(`[${this.symbol}] Session ready — regime: ${regime.toUpperCase()}`, {
      bidDepth: book.bidDepth.toFixed(2),
      askDepth: book.askDepth.toFixed(2),
    });

    // Stagger start by a few seconds per symbol to avoid simultaneous polls
    const index = CONFIG.symbols.indexOf(this.symbol);
    await sleep(index * 3_000);

    await this.tick();
    this.intervalHandle = setInterval(() => { void this.tick(); }, CONFIG.tickIntervalMs);
  }

  async stop(): Promise<void> {
    if (this.intervalHandle) clearInterval(this.intervalHandle);
    await this.dataIngestor.stop();
    logger.info(`[${this.symbol}] Session stopped`);
  }

  // ─── Tick ─────────────────────────────────────────────────────────────────

  private async tick(): Promise<void> {
    if (this.circuitBreaker.isTriggered()) return;

    try {
      // 1. Refresh order book periodically
      if (Date.now() - this.lastOrderBookRefresh >= CONFIG.orderBookIntervalMs) {
        await this.dataIngestor.snapshotOrderBook();
        this.lastOrderBookRefresh = Date.now();
      }

      const orderBook = this.dataIngestor.getLatestOrderBook();
      const latest    = this.dataIngestor.getLatestCandle();
      if (!orderBook || !latest) {
        logger.debug(`[${this.symbol}] Waiting for market data...`);
        return;
      }

      const currentPrice = latest.close;

      // 2. Compute indicators once — reused by monitor, Brain, and signal generator
      const candles    = this.dataIngestor.getCandles();
      const indicators = this.strategyManager.computeIndicators(candles);

      // 3. Monitor open positions (dynamic SL + early TP)
      await this.executionEngine.monitorPositions(currentPrice, indicators);

      // 4. Brain consultation — runs in parallel with liquidity / signal steps
      //    Only call Brain when we have enough indicator data
      if (indicators) {
        const openTrades  = await this.tradeLogger.getOpenTrades();
        const myOpenTrade = openTrades.find(t => t.symbol === this.symbol) ?? null;

        const brainDecision = await this.brain.decideTrade(
          indicators,
          orderBook,
          myOpenTrade,
          currentPrice
        );

        // Brain says bail out — close all open positions immediately
        if (brainDecision.action === 'EMERGENCY_CLOSE') {
          await this.executionEngine.emergencyCloseAll(currentPrice);
          return; // skip new entries this tick
        }

        // 5. Check liquidity
        if (orderBook.bidDepth < CONFIG.minLiquidityDepth) {
          logger.debug(`[${this.symbol}] Skipping — low liquidity`, {
            bidDepth: orderBook.bidDepth.toFixed(2),
          });
          return;
        }

        // 6. Generate technical signal
        const signal = await this.strategyManager.generateSignal(candles, orderBook);

        if (signal.direction === 'HOLD') return;

        // 7. Brain must agree with the technical signal (same direction + min confidence)
        //    This prevents the AI from blocking high-confidence technical setups,
        //    but adds a second opinion before entering a new position.
        const brainAgrees =
          brainDecision.action === signal.direction &&
          brainDecision.confidence >= CONFIG.brainMinConfidence;

        if (!brainAgrees) {
          logger.debug(`[${this.symbol}] Brain veto — technical=${signal.direction}, brain=${brainDecision.action} (${brainDecision.confidence}%)`);
          return;
        }

        // 8. Fetch balance and open position
        const balance = await this.dataIngestor.fetchBalance();
        await this.executionEngine.openPosition(
          signal.direction as 'BUY' | 'SELL',
          balance,
          currentPrice,
          signal.indicators,
          signal.regime
        );
      } else {
        // No indicators yet — run without Brain
        if (orderBook.bidDepth < CONFIG.minLiquidityDepth) return;

        const signal = await this.strategyManager.generateSignal(candles, orderBook);
        if (signal.direction === 'HOLD') return;

        const balance = await this.dataIngestor.fetchBalance();
        await this.executionEngine.openPosition(
          signal.direction as 'BUY' | 'SELL',
          balance,
          currentPrice,
          signal.indicators,
          signal.regime
        );
      }
    } catch (err) {
      logger.error(`[${this.symbol}] Tick error`, { error: String(err) });
    }
  }
}

// ─── Main ─────────────────────────────────────────────────────────────────────

async function main(): Promise<void> {
  logger.info('━━━ BotWOW starting (multi-symbol) ━━━', {
    exchange:      CONFIG.exchangeId,
    symbols:       CONFIG.symbols,
    timeframe:     CONFIG.timeframe,
    maxOpenTrades: CONFIG.maxOpenTrades,
    sandbox:       CONFIG.sandbox,
  });

  // ── Shared modules ────────────────────────────────────────────────────────

  const tradeLogger = new TradeLogger(
    process.env['SUPABASE_URL']         ?? '',
    process.env['SUPABASE_SERVICE_KEY'] ?? '',
    CONFIG.learningWindow,
    CONFIG.winRateThreshold
  );
  await tradeLogger.init();

  // Use a temporary DataIngestor just to fetch the initial balance
  const bootstrapIngestor = new DataIngestor(
    CONFIG.exchangeId, CONFIG.apiKey, CONFIG.apiSecret,
    CONFIG.symbols[0]!, CONFIG.timeframe, CONFIG.sandbox
  );
  await bootstrapIngestor.start();
  const initialBalance = await bootstrapIngestor.fetchBalance();
  await bootstrapIngestor.stop();

  logger.info(`Initial balance: ${initialBalance.toFixed(2)} USDT`);

  const circuitBreaker = new CircuitBreaker(initialBalance, CONFIG.maxDailyLossPct);
  const riskManager    = new RiskManager({
    slPct:                CONFIG.slPct,
    tpPct:                CONFIG.tpPct,
    riskPerTradePct:      CONFIG.riskPerTradePct,
    orderAmountUsdt:      CONFIG.orderAmountUsdt,
    breakevenTriggerPct:  CONFIG.breakevenTriggerPct,
    trailTriggerPct:      CONFIG.trailTriggerPct,
    trailDistancePct:     CONFIG.trailDistancePct,
    earlyTpRsiThreshold:  CONFIG.earlyTpRsiThreshold,
  });

  // Log current adaptive thresholds
  const thresholds = await tradeLogger.loadThresholds();
  logger.info('Adaptive thresholds loaded', {
    rsiOversold:   thresholds.rsiOversold,
    rsiOverbought: thresholds.rsiOverbought,
    minConfidence: thresholds.minConfidence.toFixed(2),
    macdRequired:  thresholds.macdConfirmRequired,
  });

  // ── Shared trade history file (Brain short-term memory) ──────────────────

  const historyFile = new TradeHistoryFile(CONFIG.tradeHistoryFile);
  const tradeCount  = await historyFile.count();
  logger.info(`TradeHistoryFile ready — ${tradeCount} prior trade(s) on disk`, {
    path:  CONFIG.tradeHistoryFile,
    model: CONFIG.ollamaModel,
    host:  CONFIG.ollamaHost,
  });

  // ── Launch one session per symbol ─────────────────────────────────────────

  const sessions = CONFIG.symbols.map(symbol =>
    new SymbolSession(symbol, tradeLogger, circuitBreaker, riskManager, historyFile)
  );

  // Start all sessions in parallel
  await Promise.all(sessions.map(s => s.start()));

  logger.info(`${sessions.length} session(s) running — tick every ${CONFIG.tickIntervalMs / 1000}s per symbol`);

  // ── Graceful shutdown ─────────────────────────────────────────────────────

  const shutdown = async (code: number) => {
    logger.info('Shutting down all sessions...');
    await Promise.all(sessions.map(s => s.stop()));
    logger.info('Shutdown complete');
    process.exit(code);
  };

  process.on('SIGINT',  () => { void shutdown(0); });
  process.on('SIGTERM', () => { void shutdown(0); });
}

function sleep(ms: number): Promise<void> {
  return new Promise(r => setTimeout(r, ms));
}

main().catch(err => {
  logger.error('Fatal error in main()', { error: String(err) });
  process.exit(1);
});
