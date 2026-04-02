import { Kline, Signal } from '../types/domain';

export interface StrategyContext {
  symbol: string;
  klines: Kline[];
}

export interface Strategy {
  name: string;
  enabled: boolean;
  generate(ctx: StrategyContext): Signal;
}
