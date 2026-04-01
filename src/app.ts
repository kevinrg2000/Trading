/**
 * ╔══════════════════════════════════════════════════════════════╗
 * ║                        BotWOW                               ║
 * ║         Scalping Bot with Self-Learning Thresholds          ║
 * ╚══════════════════════════════════════════════════════════════╝
 *
 * Main entry point. Wires up all modules and runs the trading loop.
 *
 * Flow per tick:
 *   1. DataIngestor  → get latest candles + order book snapshot
 *   2. StrategyManager → detect regime, compute indicators, emit signal
 *   3. RiskManager   → size position, compute SL/TP
 *   4. ExecutionEngine → place order if signal != HOLD
 *   5. ExecutionEngine → monitor open positions for SL/TP exit
 *   6. TradeLogger   → persist results + adapt thresholds
 *   7. CircuitBreaker → halt if daily loss limit breached
 */

import 'dotenv/config';

import { DataIngestor }    from './core/DataIngestor';
import { StrategyManager } from './core/StrategyManager';
import { RiskManager }     from './core/RiskManager';
import { ExecutionEngine } from './core/ExecutionEngine';
import { TradeLogger }     from './learning/TradeLogger';
import { CircuitBreaker }  from './utils/CircuitBreaker';
import { logger }          from './utils/Logger';
import { TradeRecord }     from './types';

// ─── Config ──────────────────────────────────────────────────────────────────

function requireEnv(key: string): string {
  const val = process.env[key];
  if (!val) throw new Error(`Missing required env var: ${key}`);
  return val;
}

const CONFIG = {
  exchangeId:        process.env['EXCHANGE_ID']           ?? 'binance',
  apiKey:            process.env['API_KEY']               ?? '',
  apiSecret:         process.env['API_SECRET']            ?? '',
  sandbox:           process.env['SANDBOX_MODE']          !== 'false',
  symbol:            process.env['SYMBOL']                ?? 'BTC/USDT',
  timeframe:         process.env['TIMEFRAME']             ?? '1m',
  maxDailyLossPct:   Number(process.env['MAX_DAILY_LOSS_PCT']  ?? 5),
  riskPerTradePct:   Number(process.env['RISK_PER_TRADE_PCT']  ?? 1),
  slPct:             Number(process.env['SL_PCT']              ?? 0.5),
  tpPct:             Number(process.env['TP_PCT']              ?? 1.0),
  orderAmountUsdt:   Number(process.env['ORDER_AMOUNT_USDT']   ?? 20),
  minLiquidityDepth: Number(process.env['MIN_LIQUIDITY_DEPTH'] ?? 5000),
  learningWindow:    Number(process.env['LEARNING_WINDOW']     ?? 10),
  winRateThreshold:  Number(process.env['WIN_RATE_THRESHOLD']  ?? 0.6),

  // How often the main loop runs (ms) — should align with your timeframe
  tickIntervalMs:    15_000,  // 15 seconds for scalping

  // How often to refresh the order book snapshot
  orderBookIntervalMs: 60_000, // 1 minute
};

// ─── Bootstrap ───────────────────────────────────────────────────────────────

async function main(): Promise<void> {
  logger.info('━━━ BotWOW starting ━━━', {
    exchange:  CONFIG.exchangeId,
    symbol:    CONFIG.symbol,
    timeframe: CONFIG.timeframe,
    sandbox:   CONFIG.sandbox,
  });

  // ── Module init ──────────────────────────────────────────────────────────

  const tradeLogger = new TradeLogger(
    process.env['SUPABASE_URL']         ?? '',
    process.env['SUPABASE_SERVICE_KEY'] ?? '',
    CONFIG.learningWindow,
    CONFIG.winRateThreshold
  );
  await tradeLogger.init();

  const dataIngestor = new DataIngestor(
    CONFIG.exchangeId,
    CONFIG.apiKey,
    CONFIG.apiSecret,
    CONFIG.symbol,
    CONFIG.timeframe,
    CONFIG.sandbox
  );

  await dataIngestor.start();

  // Fetch initial balance for circuit breaker baseline
  const initialBalance = await dataIngestor.fetchBalance();
  logger.info(`Initial balance: ${initialBalance.toFixed(2)} USDT`);

  const circuitBreaker = new CircuitBreaker(initialBalance, CONFIG.maxDailyLossPct);

  const riskManager = new RiskManager({
    slPct:           CONFIG.slPct,
    tpPct:           CONFIG.tpPct,
    riskPerTradePct: CONFIG.riskPerTradePct,
    orderAmountUsdt: CONFIG.orderAmountUsdt,
  });

  const strategyManager = new StrategyManager(tradeLogger);

  const executionEngine = new ExecutionEngine(
    dataIngestor.getExchange(),
    riskManager,
    tradeLogger,
    circuitBreaker,
    CONFIG.symbol
  );

  // ── Event listeners ──────────────────────────────────────────────────────

  executionEngine.on('trade:opened', (trade: TradeRecord) => {
    logger.info(`📈 Trade opened [${trade.id.slice(0, 8)}]`, {
      direction: trade.direction,
      entry:     trade.entryPrice.toFixed(4),
      sl:        trade.slPrice.toFixed(4),
      tp:        trade.tpPrice.toFixed(4),
    });
  });

  executionEngine.on('trade:closed', (trade: TradeRecord) => {
    const emoji = (trade.pnlUsdt ?? 0) >= 0 ? '✅' : '❌';
    logger.info(`${emoji} Trade closed [${trade.id.slice(0, 8)}]`, {
      reason:  trade.closeReason,
      pnl:     `${(trade.pnlUsdt ?? 0).toFixed(4)} USDT`,
      pnlPct:  `${(trade.pnlPct  ?? 0).toFixed(3)}%`,
    });
  });

  executionEngine.on('circuit:trip', () => {
    logger.error('🔴 Circuit breaker tripped — stopping bot');
    gracefulShutdown(dataIngestor, tradeLogger, 1);
  });

  // ── Pre-session order book snapshot ──────────────────────────────────────

  logger.info('Taking pre-session order book snapshot...');
  const initialBook = await dataIngestor.snapshotOrderBook();
  const initialRegime = strategyManager.detectRegime(initialBook);

  logger.info(`Session regime detected: ${initialRegime.toUpperCase()}`, {
    bidDepth: initialBook.bidDepth.toFixed(2),
    askDepth: initialBook.askDepth.toFixed(2),
  });

  // Warn if liquidity is below minimum threshold
  if (initialBook.bidDepth < CONFIG.minLiquidityDepth) {
    logger.warn('Low bid liquidity detected — consider switching pairs', {
      bidDepth:  initialBook.bidDepth.toFixed(2),
      threshold: CONFIG.minLiquidityDepth,
    });
  }

  // ── Load and log current adaptive thresholds ─────────────────────────────

  const thresholds = await tradeLogger.loadThresholds();
  logger.info('Adaptive thresholds loaded', {
    rsiOversold:  thresholds.rsiOversold,
    rsiOverbought: thresholds.rsiOverbought,
    minConfidence: thresholds.minConfidence.toFixed(2),
    macdRequired:  thresholds.macdConfirmRequired,
    lastUpdated:   new Date(thresholds.updatedAt).toISOString(),
  });

  // ── Order book refresh interval ───────────────────────────────────────────

  let lastOrderBookRefresh = Date.now();

  // ── Main trading loop ─────────────────────────────────────────────────────

  logger.info(`Main loop started — tick every ${CONFIG.tickIntervalMs / 1000}s`);

  const tick = async (): Promise<void> => {
    if (circuitBreaker.isTriggered()) return;

    try {
      // 1. Refresh order book periodically
      if (Date.now() - lastOrderBookRefresh >= CONFIG.orderBookIntervalMs) {
        await dataIngestor.snapshotOrderBook();
        lastOrderBookRefresh = Date.now();
      }

      const orderBook = dataIngestor.getLatestOrderBook();
      if (!orderBook) {
        logger.debug('Waiting for order book data...');
        return;
      }

      // 2. Get latest candles
      const candles = dataIngestor.getCandles();
      const latestCandle = dataIngestor.getLatestCandle();
      if (!latestCandle) {
        logger.debug('Waiting for candle data...');
        return;
      }

      const currentPrice = latestCandle.close;

      // 3. Monitor existing positions for SL/TP
      await executionEngine.monitorPositions(currentPrice);

      // 4. Generate signal (only if no open position)
      const openTrades = await tradeLogger.getOpenTrades();
      if (openTrades.length === 0) {
        const signal = await strategyManager.generateSignal(candles, orderBook);

        if (signal.direction !== 'HOLD') {
          // 5. Check liquidity before entering
          if (orderBook.bidDepth < CONFIG.minLiquidityDepth) {
            logger.debug('Skipping trade — insufficient liquidity', {
              bidDepth:  orderBook.bidDepth.toFixed(2),
              threshold: CONFIG.minLiquidityDepth,
            });
            return;
          }

          // 6. Fetch current balance
          const balance = await dataIngestor.fetchBalance();

          // 7. Open position
          await executionEngine.openPosition(
            signal.direction as 'BUY' | 'SELL',
            balance,
            currentPrice,
            signal.indicators,
            signal.regime
          );
        }
      }
    } catch (err) {
      logger.error('Tick error', { error: String(err) });
    }
  };

  // Run first tick immediately, then on interval
  await tick();
  const intervalHandle = setInterval(tick, CONFIG.tickIntervalMs);

  // ── Graceful shutdown ────────────────────────────────────────────────────

  process.on('SIGINT',  () => { clearInterval(intervalHandle); gracefulShutdown(dataIngestor, tradeLogger, 0); });
  process.on('SIGTERM', () => { clearInterval(intervalHandle); gracefulShutdown(dataIngestor, tradeLogger, 0); });
}

async function gracefulShutdown(
  dataIngestor: DataIngestor,
  _tradeLogger: TradeLogger,
  exitCode: number
): Promise<void> {
  logger.info('Shutting down BotWOW...');
  await dataIngestor.stop();
  logger.info('Shutdown complete');
  process.exit(exitCode);
}

// ─── Run ─────────────────────────────────────────────────────────────────────

main().catch(err => {
  logger.error('Fatal error in main()', { error: String(err) });
  process.exit(1);
});
