import { ema } from '../../indicators/ema';
import { Strategy, StrategyContext } from '../strategy.interface';

export class MomentumStrategy implements Strategy {
  name = 'momentum';
  enabled = true;

  generate(ctx: StrategyContext): import("../../types/domain").Signal {
    const closes = ctx.klines.map((k) => k.close);
    const fast = ema(closes, 9).at(-1) ?? 0;
    const slow = ema(closes, 21).at(-1) ?? 0;
    if (fast > slow) return { strategy: this.name, symbol: ctx.symbol, action: 'BUY', confidence: 0.7, reason: 'EMA9>EMA21' };
    if (fast < slow) return { strategy: this.name, symbol: ctx.symbol, action: 'SELL', confidence: 0.7, reason: 'EMA9<EMA21' };
    return { strategy: this.name, symbol: ctx.symbol, action: 'HOLD', confidence: 0.5, reason: 'No trend' };
  }
}
