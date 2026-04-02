import { ema } from '../../indicators/ema';
import { volatility } from '../../indicators/volatility';

export type Regime = 'bullish' | 'bearish' | 'sideways';

export class MarketRegimeClassifier {
  classify(closes: number[]): Regime {
    const vol = volatility(closes);
    const trend = (ema(closes, 8).at(-1) ?? 0) - (ema(closes, 34).at(-1) ?? 0);
    if (Math.abs(trend) < closes.at(-1)! * 0.002 || vol < 0.002) return 'sideways';
    return trend > 0 ? 'bullish' : 'bearish';
  }
}
