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

// ─── Brain Decision ──────────────────────────────────────────────────────────
export interface BrainDecision {
  action: 'BUY' | 'SELL' | 'HOLD' | 'EMERGENCY_CLOSE';
  confidence: number; // 0–100
  reason: string;
}

// ─── Trade Record (persisted) ────────────────────────────────────────────────
export type TradeStatus = 'open' | 'closed' | 'cancelled';
export type CloseReason =
  | 'take_profit'
  | 'stop_loss'
  | 'manual'
  | 'circuit_breaker'
  | 'brain_reversal';  // Brain detected trend reversal — closed before SL/TP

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

// ─── Advanced Market Analysis ───────────────────────────────────────────────

export interface VWAPData {
  vwap: number;
  band1Upper: number;    // +1σ
  band1Lower: number;    // -1σ
  band2Upper: number;    // +2σ
  band2Lower: number;    // -2σ
  distancePct: number;   // % distance of price from VWAP (+= above, -= below)
}

export interface MarketProfile {
  poc: number;           // Point of Control — highest-volume price level
  vah: number;           // Value Area High  — top of 70% volume zone
  val: number;           // Value Area Low   — bottom of 70% volume zone
  hvn: number[];         // High Volume Nodes — expect slow/rejection
  lvn: number[];         // Low Volume Nodes  — expect fast moves
  priceZone: 'above_vah' | 'value_area' | 'below_val';
  inLVN: boolean;        // true when price is in a low-volume node
}

export interface OrderFlowData {
  delta: number;              // latest candle: buy vol − sell vol
  cumulativeDelta: number;    // running delta over analysis window
  cdTrend: 'rising' | 'falling' | 'flat';
  divergence: boolean;        // price and cumDelta moving in opposite directions
  buyPressurePct: number;     // % of total volume that was buying
}

export interface AdvancedAnalysis {
  vwap: VWAPData;
  profile: MarketProfile;
  orderFlow: OrderFlowData;
  structureBias: 'bullish' | 'bearish' | 'neutral';
  confluenceScore: number;    // 0–1: how aligned VWAP + profile + OF are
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
