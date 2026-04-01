/**
 * DataIngestor — real-time OHLCV + order book via CCXT WebSockets.
 * Falls back to REST polling when the exchange doesn't support WS.
 */

import ccxt, { Exchange } from 'ccxt';
import { Candle, OrderBook, OrderBookLevel } from '../types';
import { logger } from '../utils/Logger';

const CANDLE_BUFFER_SIZE = 300; // keep last 300 candles in memory

export class DataIngestor {
  private exchange: Exchange;
  private candleBuffer: Candle[]  = [];
  private latestOrderBook: OrderBook | null = null;
  private pollInterval: ReturnType<typeof setInterval> | null = null;
  private wsWatchHandle: Promise<void> | null = null;
  private running = false;

  readonly symbol: string;
  readonly timeframe: string;

  constructor(
    exchangeId: string,
    apiKey: string,
    apiSecret: string,
    symbol: string,
    timeframe: string,
    sandbox = true
  ) {
    this.symbol    = symbol;
    this.timeframe = timeframe;

    const ExchangeClass = (ccxt as unknown as Record<string, new (config: object) => Exchange>)[exchangeId];
    if (!ExchangeClass) throw new Error(`Exchange "${exchangeId}" not found in ccxt`);

    this.exchange = new ExchangeClass({
      apiKey,
      secret: apiSecret,
      enableRateLimit: true,
      options: { defaultType: 'spot' },
    });

    if (sandbox && 'setSandboxMode' in this.exchange) {
      (this.exchange as Exchange & { setSandboxMode: (v: boolean) => void }).setSandboxMode(true);
      logger.info('Exchange running in SANDBOX mode');
    }
  }

  // ─── Public API ───────────────────────────────────────────────────────────

  async start(): Promise<void> {
    if (this.running) return;
    this.running = true;

    await this.exchange.loadMarkets();
    logger.info(`DataIngestor started: ${this.symbol} @ ${this.timeframe}`);

    // Seed the candle buffer with historical data
    await this.seedCandles();

    // Prefer WebSocket watch if available
    if (this.exchange.has['watchOHLCV']) {
      this.wsWatchHandle = this.watchOHLCV();
    } else {
      logger.warn('Exchange does not support watchOHLCV — falling back to REST polling');
      this.startPolling();
    }
  }

  async stop(): Promise<void> {
    this.running = false;
    if (this.pollInterval) clearInterval(this.pollInterval);
    logger.info('DataIngestor stopped');
  }

  /** Returns an immutable copy of the current candle buffer */
  getCandles(): Readonly<Candle[]> {
    return [...this.candleBuffer];
  }

  getLatestCandle(): Candle | null {
    return this.candleBuffer.at(-1) ?? null;
  }

  getLatestOrderBook(): OrderBook | null {
    return this.latestOrderBook;
  }

  async fetchBalance(): Promise<number> {
    try {
      const bal = await this.exchange.fetchBalance();
      const quote = this.symbol.split('/')[1] ?? 'USDT';
      return ((bal.free as unknown as Record<string, number | undefined>)[quote]) ?? 0;
    } catch (err) {
      logger.error('fetchBalance failed', { error: String(err) });
      return 0;
    }
  }

  /** Snapshot the order book and update the internal cache */
  async snapshotOrderBook(depth = 20): Promise<OrderBook> {
    try {
      const raw = await this.exchange.fetchOrderBook(this.symbol, depth);

      const bids: OrderBookLevel[] = raw.bids.map(([price, amount]) => ({ price: (price as number) ?? 0, amount: (amount as number) ?? 0 }));
      const asks: OrderBookLevel[] = raw.asks.map(([price, amount]) => ({ price: (price as number) ?? 0, amount: (amount as number) ?? 0 }));

      const bidDepth = bids.reduce((s, l) => s + l.amount, 0);
      const askDepth = asks.reduce((s, l) => s + l.amount, 0);

      this.latestOrderBook = {
        symbol:    this.symbol,
        timestamp: raw.timestamp ?? Date.now(),
        bids,
        asks,
        bidDepth,
        askDepth,
      };

      logger.debug('Order book snapshot', {
        bidDepth:    bidDepth.toFixed(4),
        askDepth:    askDepth.toFixed(4),
        spread:      ((asks[0]?.price ?? 0) - (bids[0]?.price ?? 0)).toFixed(4),
      });

      return this.latestOrderBook;
    } catch (err) {
      logger.error('snapshotOrderBook failed', { error: String(err) });
      throw err;
    }
  }

  getExchange(): Exchange {
    return this.exchange;
  }

  // ─── Private ──────────────────────────────────────────────────────────────

  private async seedCandles(): Promise<void> {
    try {
      const raw = await this.exchange.fetchOHLCV(
        this.symbol,
        this.timeframe,
        undefined,
        CANDLE_BUFFER_SIZE
      );
      this.candleBuffer = raw.map(this.rawToCandle);
      logger.info(`Candle buffer seeded with ${this.candleBuffer.length} candles`);
    } catch (err) {
      logger.error('seedCandles failed', { error: String(err) });
    }
  }

  private async watchOHLCV(): Promise<void> {
    const exchange = this.exchange as Exchange & {
      watchOHLCV: (symbol: string, timeframe: string) => Promise<(number | undefined)[][]>;
    };

    while (this.running) {
      try {
        const candles = await exchange.watchOHLCV(this.symbol, this.timeframe);
        for (const raw of candles) {
          this.upsertCandle(this.rawToCandle(raw));
        }
      } catch (err) {
        logger.error('watchOHLCV error — reconnecting in 5s', { error: String(err) });
        await sleep(5000);
      }
    }
  }

  private startPolling(): void {
    const ms = timeframeToMs(this.timeframe);
    this.pollInterval = setInterval(async () => {
      try {
        const raw = await this.exchange.fetchOHLCV(this.symbol, this.timeframe, undefined, 3);
        for (const r of raw) this.upsertCandle(this.rawToCandle(r));
      } catch (err) {
        logger.error('REST poll error', { error: String(err) });
      }
    }, ms);
  }

  private upsertCandle(candle: Candle): void {
    const last = this.candleBuffer.at(-1);
    if (last && last.timestamp === candle.timestamp) {
      this.candleBuffer[this.candleBuffer.length - 1] = candle; // update in-progress candle
    } else {
      this.candleBuffer.push(candle);
      if (this.candleBuffer.length > CANDLE_BUFFER_SIZE) this.candleBuffer.shift();
    }
  }

  private rawToCandle(raw: (number | undefined)[]): Candle {
    return {
      timestamp: (raw[0] as number) ?? 0,
      open:      (raw[1] as number) ?? 0,
      high:      (raw[2] as number) ?? 0,
      low:       (raw[3] as number) ?? 0,
      close:     (raw[4] as number) ?? 0,
      volume:    (raw[5] as number) ?? 0,
    };
  }
}

function timeframeToMs(tf: string): number {
  const map: Record<string, number> = {
    '1m': 60_000, '3m': 180_000, '5m': 300_000,
    '15m': 900_000, '30m': 1_800_000, '1h': 3_600_000,
  };
  return map[tf] ?? 60_000;
}

function sleep(ms: number): Promise<void> {
  return new Promise(r => setTimeout(r, ms));
}
