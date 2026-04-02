import { describe, expect, it } from 'vitest';
import { fixedRiskSize } from '../../src/risk/position-sizing';

describe('position sizing', () => {
  it('computes size', () => {
    expect(fixedRiskSize(1000, 1, 100, 95)).toBe(2);
  });
});
