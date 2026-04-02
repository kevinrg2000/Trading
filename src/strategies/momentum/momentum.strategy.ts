import { macd } from '../../indicators/macd';
import { Strategy, StrategyContext } from '../strategy.interface';

export class MomentumStrategy implements Strategy {
  name = 'momentum';
  enabled = true;

  onMarketData(ctx: StrategyContext) {
    const m = macd(ctx.closes);
    if (m.hist > 0) return { strategy: this.name, symbol: ctx.latest.symbol, action: 'BUY' as const, confidence: 0.65, reason: 'MACD bullish', stopLossPct: 1, takeProfitPct: 2 };
    if (m.hist < 0) return { strategy: this.name, symbol: ctx.latest.symbol, action: 'SELL' as const, confidence: 0.65, reason: 'MACD bearish', stopLossPct: 1, takeProfitPct: 2 };
    return { strategy: this.name, symbol: ctx.latest.symbol, action: 'HOLD' as const, confidence: 0.5, reason: 'No momentum edge', stopLossPct: 1, takeProfitPct: 2 };
  }
}
