import { MeanReversionStrategy } from './mean-reversion/mean-reversion.strategy';
import { MomentumStrategy } from './momentum/momentum.strategy';
import { StatArbStrategy } from './stat-arb/stat-arb.strategy';
import { Strategy } from './strategy.interface';

export class StrategyRegistry {
  readonly strategies: Strategy[] = [new MomentumStrategy(), new MeanReversionStrategy(), new StatArbStrategy()];
}
