import { describe, expect, it } from 'vitest';
import { MarketRegimeClassifier } from '../../src/strategies/regime/market-regime.classifier';

describe('regime', () => {
  it('classifies bullish', () => {
    const closes = Array.from({ length: 60 }, (_, i) => 100 + i);
    expect(new MarketRegimeClassifier().classify(closes)).toBe('bullish');
  });
});
