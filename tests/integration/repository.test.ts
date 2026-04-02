import test from 'node:test';
import assert from 'node:assert/strict';
import { MarketDataRepository } from '../../src/storage/repositories/market-data.repository';

test('Repository shape', () => {
  const repo = new MarketDataRepository();
  assert.equal(typeof repo.saveKline, 'function');
  assert.equal(typeof repo.saveTrade, 'function');
  assert.equal(typeof repo.saveOrderbook, 'function');
});
