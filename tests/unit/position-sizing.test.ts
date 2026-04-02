import test from 'node:test';
import assert from 'node:assert/strict';
import { PositionSizing } from '../../src/risk/position-sizing';

test('PositionSizing fixedRisk', () => {
  const p = new PositionSizing();
  assert.equal(p.fixedRisk(10000, 1, 100, 99), 100);
});
