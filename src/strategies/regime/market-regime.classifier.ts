import { ema } from '../../indicators/ema';
import { realizedVolatility } from '../../indicators/volatility';
import { MarketRegime } from '../../types';

export class MarketRegimeClassifier {
  classify(closes: number[]): MarketRegime {
    if (closes.length < 30) return 'sideways';
    const fast = ema(closes, 10).at(-1) ?? 0;
    const slow = ema(closes, 30).at(-1) ?? 0;
    const vol = realizedVolatility(closes);
    if (fast > slow && vol < 1.2) return 'bullish';
    if (fast < slow && vol < 1.2) return 'bearish';
    return 'sideways';
  }
}
