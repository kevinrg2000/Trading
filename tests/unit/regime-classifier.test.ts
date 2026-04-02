import test from 'node:test';
import assert from 'node:assert/strict';
import { MarketRegimeClassifier } from '../../src/strategies/regime/market-regime.classifier';

test('Regime classifier detecta bullish', () => {
  const c = new MarketRegimeClassifier();
  const closes = Array.from({ length: 40 }, (_, i) => 100 + i * 0.5);
  assert.equal(c.classify(closes), 'bullish');
});
