import { bollinger } from '../../indicators/bollinger';
import { rsi } from '../../indicators/rsi';
import { Strategy, StrategyContext } from '../strategy.interface';

export class MeanReversionStrategy implements Strategy {
  name = 'mean_reversion';
  enabled = true;

  onMarketData(ctx: StrategyContext) {
    const last = ctx.closes.at(-1) ?? 0;
    const bb = bollinger(ctx.closes);
    const r = rsi(ctx.closes, 14);
    if (last < bb.lower && r < 35) return { strategy: this.name, symbol: ctx.latest.symbol, action: 'BUY' as const, confidence: 0.6, reason: 'Lower band + RSI oversold', stopLossPct: 0.9, takeProfitPct: 1.8 };
    if (last > bb.upper && r > 65) return { strategy: this.name, symbol: ctx.latest.symbol, action: 'SELL' as const, confidence: 0.6, reason: 'Upper band + RSI overbought', stopLossPct: 0.9, takeProfitPct: 1.8 };
    return { strategy: this.name, symbol: ctx.latest.symbol, action: 'HOLD' as const, confidence: 0.5, reason: 'No mean reversion edge', stopLossPct: 0.9, takeProfitPct: 1.8 };
  }
}
