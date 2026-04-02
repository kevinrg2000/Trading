import { Kline, OrderBookTop, TradeTick } from '../types';

export interface ExchangeStreamHandlers {
  onKline: (k: Kline) => Promise<void> | void;
  onTrade: (t: TradeTick) => Promise<void> | void;
  onOrderbook: (o: OrderBookTop) => Promise<void> | void;
}

export interface ExchangeClient {
  connect(): void;
  disconnect(): void;
}
