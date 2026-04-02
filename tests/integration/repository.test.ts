import { describe, expect, it } from 'vitest';
import { normalizeSentiment } from '../../src/sentiment/nlp/sentiment-score';

describe('basic repository-adjacent util', () => {
  it('normalizes sentiment bounds', () => {
    expect(normalizeSentiment([2, 2])).toBe(1);
  });
});
