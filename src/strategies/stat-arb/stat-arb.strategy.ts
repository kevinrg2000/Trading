import { Strategy, StrategyContext } from '../strategy.interface';

export class StatArbStrategy implements Strategy {
  name = 'stat_arb';
  enabled = true;

  onMarketData(ctx: StrategyContext) {
    const window = ctx.closes.slice(-20);
    const mean = window.reduce((a, b) => a + b, 0) / Math.max(1, window.length);
    const z = ((ctx.latest.close - mean) / mean) * 100;
    if (z < -0.35) return { strategy: this.name, symbol: ctx.latest.symbol, action: 'BUY' as const, confidence: 0.55, reason: 'Negative deviation from rolling mean', stopLossPct: 0.8, takeProfitPct: 1.2 };
    if (z > 0.35) return { strategy: this.name, symbol: ctx.latest.symbol, action: 'SELL' as const, confidence: 0.55, reason: 'Positive deviation from rolling mean', stopLossPct: 0.8, takeProfitPct: 1.2 };
    return { strategy: this.name, symbol: ctx.latest.symbol, action: 'HOLD' as const, confidence: 0.5, reason: 'Neutral deviation', stopLossPct: 0.8, takeProfitPct: 1.2 };
  }
}
