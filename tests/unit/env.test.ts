import test from 'node:test';
import assert from 'node:assert/strict';
import { assertLiveTradingAllowed } from '../../src/config/env';

test('env live guard', () => {
  assert.doesNotThrow(() => assertLiveTradingAllowed());
});
