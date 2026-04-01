// ─── Candle / OHLCV ────────────────────────────────────────────────────────
export interface Candle {
  timestamp: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

// ─── Order Book ─────────────────────────────────────────────────────────────
export interface OrderBookLevel {
  price: number;
  amount: number;
}

export interface OrderBook {
  symbol: string;
  timestamp: number;
  bids: OrderBookLevel[];
  asks: OrderBookLevel[];
  bidDepth: number;   // total base currency on bid side
  askDepth: number;   // total base currency on ask side
}

// ─── Market Regime ──────────────────────────────────────────────────────────
export type MarketRegime = 'trend' | 'range' | 'unknown';

// ─── Technical Indicators ───────────────────────────────────────────────────
export interface IndicatorSnapshot {
  rsi: number;
  macd: number;
  macdSignal: number;
  macdHistogram: number;
  bbUpper: number;
  bbMiddle: number;
  bbLower: number;
  lastClose: number;
}

// ─── Signal ─────────────────────────────────────────────────────────────────
export type SignalDirection = 'BUY' | 'SELL' | 'HOLD';

export interface TradeSignal {
  direction: SignalDirection;
  reason: string;
  indicators: IndicatorSnapshot;
  regime: MarketRegime;
  confidence: number; // 0–1
}

// ─── Trade Record (persisted) ────────────────────────────────────────────────
export type TradeStatus = 'open' | 'closed' | 'cancelled';
export type CloseReason = 'take_profit' | 'stop_loss' | 'manual' | 'circuit_breaker';

export interface TradeRecord {
  id: string;
  symbol: string;
  direction: 'BUY' | 'SELL';
  entryPrice: number;
  exitPrice?: number;
  amount: number;           // base currency
  costUsdt: number;         // entry cost in USDT
  slPrice: number;
  tpPrice: number;
  status: TradeStatus;
  openedAt: number;         // unix ms
  closedAt?: number;        // unix ms
  pnlUsdt?: number;
  pnlPct?: number;
  closeReason?: CloseReason;
  indicators: IndicatorSnapshot;
  regime: MarketRegime;
  highWaterMark: number;  // highest price for BUY / lowest for SELL since entry
}

// ─── Adaptive Thresholds (self-learning state) ──────────────────────────────
export interface AdaptiveThresholds {
  rsiOversold: number;      // default 30
  rsiOverbought: number;    // default 70
  macdConfirmRequired: boolean;
  bbBounceConfirmRequired: boolean;
  minConfidence: number;    // minimum signal confidence to enter
  updatedAt: number;
}

// ─── Circuit Breaker State ───────────────────────────────────────────────────
export interface CircuitBreakerState {
  triggered: boolean;
  dailyPnlUsdt: number;
  dailyPnlPct: number;
  sessionStartBalance: number;
  triggeredAt?: number;
}

// ─── Execution Result ────────────────────────────────────────────────────────
export interface OrderResult {
  orderId: string;
  symbol: string;
  side: 'buy' | 'sell';
  type: 'market' | 'limit';
  price: number;
  amount: number;
  cost: number;
  status: string;
  timestamp: number;
}
