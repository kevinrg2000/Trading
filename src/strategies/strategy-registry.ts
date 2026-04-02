import { MeanReversionStrategy } from './mean-reversion/mean-reversion.strategy';
import { MomentumStrategy } from './momentum/momentum.strategy';
import { StatArbStrategy } from './stat-arb/stat-arb.strategy';
import { Strategy } from './strategy.interface';

export const makeStrategies = (): Strategy[] => [new MomentumStrategy(), new MeanReversionStrategy(), new StatArbStrategy()];
