import { BinanceWsClient } from '../exchange/binance/binance-ws.client';
import { logger } from '../lib/logger';
import { KlineStreamService } from './kline-stream.service';
import { TradeStreamService } from './trade-stream.service';

export class MarketDataService {
  constructor(
    private readonly ws: BinanceWsClient,
    private readonly klineSvc: KlineStreamService,
    private readonly tradeSvc: TradeStreamService,
  ) {}

  start(symbol: string, interval: string): void {
    this.ws.on('kline', async (evt: { k?: { x: boolean; i: string; t: number; T: number; o: string; h: string; l: string; c: string; v: string }; s: string }) => {
      if (!evt.k?.x) return;
      await this.klineSvc.persist({
        symbol: evt.s,
        interval: evt.k.i,
        openTime: evt.k.t,
        closeTime: evt.k.T,
        open: Number(evt.k.o),
        high: Number(evt.k.h),
        low: Number(evt.k.l),
        close: Number(evt.k.c),
        volume: Number(evt.k.v),
      });
    });
    this.ws.on('trade', async (evt: { s: string; p: string; q: string; T: number }) => {
      await this.tradeSvc.persist({ symbol: evt.s, price: Number(evt.p), quantity: Number(evt.q), trade_time: new Date(evt.T).toISOString() });
    });
    this.ws.on('depthUpdate', async (evt: { s: string; b: unknown; a: unknown }) => {
      await this.tradeSvc.persist({ symbol: evt.s, price: 0, quantity: 0, raw: evt, trade_time: new Date().toISOString() });
    });
    this.ws.on('error', (err) => logger.error({ err }, 'Market data stream error'));
    this.ws.connect(symbol, interval);
  }

  stop(): void {
    this.ws.close();
  }
}
