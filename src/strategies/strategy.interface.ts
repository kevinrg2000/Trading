import { Kline, MarketRegime, StrategySignal } from '../types';

export interface StrategyContext {
  regime: MarketRegime;
  closes: number[];
  highs: number[];
  lows: number[];
  latest: Kline;
}

export interface Strategy {
  name: string;
  enabled: boolean;
  onMarketData(ctx: StrategyContext): StrategySignal;
}
