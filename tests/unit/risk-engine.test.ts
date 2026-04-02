import { describe, expect, it } from 'vitest';
import { RiskEngine } from '../../src/risk/risk-engine';

describe('RiskEngine', () => {
  it('blocks when daily drawdown breached', () => {
    const engine = new RiskEngine();
    expect(engine.allowTrade({ openCount: 0, symbolExposure: 0.1, maxOpen: 5, maxSymbolExposure: 1, dailyPnlPct: -10, flashCrash: false, circuitBreaker: false })).toBe(false);
  });
});
