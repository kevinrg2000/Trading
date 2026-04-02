import { macd } from '../../indicators/macd';
import { Strategy, StrategyContext } from '../strategy.interface';

export class StatArbStrategy implements Strategy {
  name = 'stat_arb';
  enabled = true;

  generate(ctx: StrategyContext): import("../../types/domain").Signal {
    const closes = ctx.klines.map((k) => k.close);
    const m = macd(closes);
    if (m.macd > m.signal) return { strategy: this.name, symbol: ctx.symbol, action: 'BUY', confidence: 0.55, reason: 'MACD spread positive' };
    if (m.macd < m.signal) return { strategy: this.name, symbol: ctx.symbol, action: 'SELL', confidence: 0.55, reason: 'MACD spread negative' };
    return { strategy: this.name, symbol: ctx.symbol, action: 'HOLD', confidence: 0.4, reason: 'Neutral spread' };
  }
}
