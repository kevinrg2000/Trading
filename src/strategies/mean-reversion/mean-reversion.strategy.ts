import { bollinger } from '../../indicators/bollinger';
import { rsi } from '../../indicators/rsi';
import { Strategy, StrategyContext } from '../strategy.interface';

export class MeanReversionStrategy implements Strategy {
  name = 'mean_reversion';
  enabled = true;

  generate(ctx: StrategyContext): import("../../types/domain").Signal {
    const closes = ctx.klines.map((k) => k.close);
    const last = closes.at(-1) ?? 0;
    const bb = bollinger(closes);
    const currentRsi = rsi(closes, 14);
    if (last < bb.lower && currentRsi < 35) return { strategy: this.name, symbol: ctx.symbol, action: 'BUY', confidence: 0.65, reason: 'Oversold' };
    if (last > bb.upper && currentRsi > 65) return { strategy: this.name, symbol: ctx.symbol, action: 'SELL', confidence: 0.65, reason: 'Overbought' };
    return { strategy: this.name, symbol: ctx.symbol, action: 'HOLD', confidence: 0.5, reason: 'Inside bands' };
  }
}
