import test from 'node:test';
import assert from 'node:assert/strict';
import { TrailingStop } from '../../src/risk/trailing-stop';

test('TrailingStop solo sube en long', () => {
  const t = new TrailingStop();
  assert.equal(t.nextLongStop(90, 100, 2, 2), 96);
  assert.equal(t.nextLongStop(97, 100, 2, 2), 97);
});
