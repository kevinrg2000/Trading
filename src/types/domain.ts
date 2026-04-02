export type Side = 'BUY' | 'SELL';
export type Action = Side | 'HOLD';

export interface MarketTick {
  symbol: string;
  price: number;
  ts: number;
}

export interface Kline {
  symbol: string;
  interval: string;
  openTime: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  closeTime: number;
}

export interface Signal {
  strategy: string;
  symbol: string;
  action: Action;
  confidence: number;
  reason: string;
}
