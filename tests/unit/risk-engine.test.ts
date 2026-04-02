import test from 'node:test';
import assert from 'node:assert/strict';
import { RiskEngine } from '../../src/risk/risk-engine';

test('RiskEngine qty positiva', () => {
  const r = new RiskEngine();
  assert.ok(r.calcOrderQty(10000, 100, 99) > 0);
});
