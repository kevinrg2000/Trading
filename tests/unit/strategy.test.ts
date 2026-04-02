import { describe, expect, it } from 'vitest';
import { MomentumStrategy } from '../../src/strategies/momentum/momentum.strategy';

describe('momentum strategy', () => {
  it('returns signal', () => {
    const klines = Array.from({ length: 40 }, (_, i) => ({ symbol: 'BTCUSDT', interval: '1m', openTime: i, open: 100 + i, high: 101 + i, low: 99 + i, close: 100 + i, volume: 1, closeTime: i + 1 }));
    const signal = new MomentumStrategy().generate({ symbol: 'BTCUSDT', klines });
    expect(['BUY', 'SELL', 'HOLD']).toContain(signal.action);
  });
});
