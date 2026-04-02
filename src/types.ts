export type SignalAction = 'BUY' | 'SELL' | 'HOLD';
export type MarketRegime = 'bullish' | 'bearish' | 'sideways';

export interface Kline {
  symbol: string;
  interval: string;
  openTime: number;
  closeTime: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  isClosed: boolean;
}

export interface TradeTick {
  id: string;
  symbol: string;
  price: number;
  qty: number;
  tradeTime: number;
  isBuyerMaker: boolean;
}

export interface OrderBookTop {
  symbol: string;
  eventTime: number;
  bestBid: number;
  bestAsk: number;
  bidDepth: number;
  askDepth: number;
  spread: number;
}

export interface StrategySignal {
  strategy: string;
  symbol: string;
  action: SignalAction;
  confidence: number;
  reason: string;
  stopLossPct: number;
  takeProfitPct: number;
}
