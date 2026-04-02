import { describe, expect, it } from 'vitest';
import { trailingStop } from '../../src/risk/trailing-stop';

describe('trailing stop', () => {
  it('moves with high', () => {
    expect(trailingStop(110, 2, 2)).toBe(106);
  });
});
