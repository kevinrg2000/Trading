import test from 'node:test';
import assert from 'node:assert/strict';
import { MomentumStrategy } from '../../src/strategies/momentum/momentum.strategy';

test('MomentumStrategy emite señal válida', () => {
  const s = new MomentumStrategy();
  const closes = Array.from({ length: 50 }, (_, i) => 100 + i);
  const signal = s.onMarketData({ regime: 'bullish', closes, highs: closes, lows: closes, latest: { symbol: 'BTCUSDT', interval: '1m', openTime: 0, closeTime: 1, open: 1, high: 1, low: 1, close: 1, volume: 1, isClosed: true } });
  assert.ok(['BUY', 'SELL', 'HOLD'].includes(signal.action));
});
