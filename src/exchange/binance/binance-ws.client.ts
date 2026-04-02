import WebSocket from 'ws';
import { HEARTBEAT_MS, RECONNECT_BASE_MS } from '../../config/constants';
import { logger } from '../../lib/logger';
import { Kline, OrderBookTop, TradeTick } from '../../types';
import { ExchangeClient, ExchangeStreamHandlers } from '../exchange.interface';

export class BinanceWsClient implements ExchangeClient {
  private ws?: WebSocket;
  private reconnectAttempts = 0;
  private heartbeat?: NodeJS.Timeout;

  constructor(
    private readonly baseUrl: string,
    private readonly symbol: string,
    private readonly interval: string,
    private readonly handlers: ExchangeStreamHandlers,
  ) {}

  connect(): void {
    const streams = `${this.symbol.toLowerCase()}@kline_${this.interval}/${this.symbol.toLowerCase()}@trade/${this.symbol.toLowerCase()}@depth5@100ms`;
    this.ws = new WebSocket(`${this.baseUrl}?streams=${streams}`);

    this.ws.on('open', () => {
      this.reconnectAttempts = 0;
      logger.info('Binance WS connected');
      this.heartbeat = setInterval(() => this.ws?.ping(), HEARTBEAT_MS);
    });

    this.ws.on('message', async (raw) => {
      const event = JSON.parse(raw.toString()) as { stream: string; data: Record<string, unknown> };
      if (event.stream.includes('@kline_')) {
        const k = event.data.k as Record<string, string | number | boolean>;
        const normalized: Kline = { symbol: String(k.s), interval: String(k.i), openTime: Number(k.t), closeTime: Number(k.T), open: Number(k.o), high: Number(k.h), low: Number(k.l), close: Number(k.c), volume: Number(k.v), isClosed: Boolean(k.x) };
        await this.handlers.onKline(normalized);
      } else if (event.stream.includes('@trade')) {
        const d = event.data;
        const normalized: TradeTick = { id: String(d.t), symbol: String(d.s), price: Number(d.p), qty: Number(d.q), tradeTime: Number(d.T), isBuyerMaker: Boolean(d.m) };
        await this.handlers.onTrade(normalized);
      } else if (event.stream.includes('@depth')) {
        const d = event.data;
        const bids = d.b as [string, string][];
        const asks = d.a as [string, string][];
        const bestBid = Number(bids[0]?.[0] ?? 0);
        const bestAsk = Number(asks[0]?.[0] ?? 0);
        const normalized: OrderBookTop = {
          symbol: this.symbol,
          eventTime: Number(d.E),
          bestBid,
          bestAsk,
          bidDepth: bids.reduce((acc, [, qty]) => acc + Number(qty), 0),
          askDepth: asks.reduce((acc, [, qty]) => acc + Number(qty), 0),
          spread: bestAsk - bestBid,
        };
        await this.handlers.onOrderbook(normalized);
      }
    });

    this.ws.on('pong', () => logger.debug('Binance WS heartbeat pong'));
    this.ws.on('error', (err) => logger.error({ err }, 'Binance WS error'));
    this.ws.on('close', () => {
      if (this.heartbeat) clearInterval(this.heartbeat);
      const delay = RECONNECT_BASE_MS * Math.max(1, this.reconnectAttempts + 1);
      this.reconnectAttempts += 1;
      logger.warn({ delay }, 'Binance WS disconnected, reconnecting');
      setTimeout(() => this.connect(), delay);
    });
  }

  disconnect(): void {
    if (this.heartbeat) clearInterval(this.heartbeat);
    this.ws?.close();
  }
}
