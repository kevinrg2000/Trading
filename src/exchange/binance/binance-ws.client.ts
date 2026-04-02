import { EventEmitter } from 'events';
import WebSocket from 'ws';
import { env } from '../../config/env';
import { logger } from '../../lib/logger';
import { BinanceKlineEvent } from './binance.types';
import { normalizeSymbol } from './symbol-normalizer';

export class BinanceWsClient extends EventEmitter {
  private ws?: WebSocket;
  private reconnectMs = 1000;
  private heartbeat?: NodeJS.Timeout;
  private symbol = '';
  private interval = '';

  connect(symbol: string, interval: string): void {
    this.symbol = normalizeSymbol(symbol);
    this.interval = interval;
    const streams = `${this.symbol.toLowerCase()}@kline_${interval}/${this.symbol.toLowerCase()}@trade/${this.symbol.toLowerCase()}@depth20@100ms`;
    this.ws = new WebSocket(`${env.BINANCE_WS_BASE_URL}/${streams}`);
    this.ws.on('open', () => {
      this.reconnectMs = 1000;
      this.heartbeat = setInterval(() => this.ws?.ping(), 15000);
      logger.info({ symbol }, 'WS connected');
    });
    this.ws.on('message', (raw) => this.onMessage(raw.toString()));
    this.ws.on('close', () => this.reconnect());
    this.ws.on('error', (err) => {
      logger.error({ err }, 'WS error');
      this.reconnect();
    });
  }

  private onMessage(msg: string): void {
    const data = JSON.parse(msg) as { stream?: string; data?: unknown } | BinanceKlineEvent;
    const payload = 'data' in data ? data.data : data;
    if (typeof payload === 'object' && payload && 'e' in payload) {
      this.emit((payload as { e: string }).e, payload);
    }
  }

  private reconnect(): void {
    if (this.heartbeat) clearInterval(this.heartbeat);
    setTimeout(() => this.connect(this.symbol, this.interval), this.reconnectMs);
    this.reconnectMs = Math.min(this.reconnectMs * 2, 15000);
  }

  close(): void {
    if (this.heartbeat) clearInterval(this.heartbeat);
    this.ws?.close();
  }
}
