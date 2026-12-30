import assert from 'node:assert/strict';
import test from 'node:test';
import {
  clearIdempotencyKey,
  ensureIdempotencyKey,
} from '../src/features/purchases/utils/idempotency.js';

test('identical receive retries reuse one key', () => {
  const state = { key: null, payload: null };
  let factoryCalls = 0;
  const factory = () => {
    factoryCalls += 1;
    return `receive-${factoryCalls}`;
  };
  const payload = { items: [{ purchaseItemId: 7, receivedQuantity: 3 }] };

  const first = ensureIdempotencyKey(state, payload, factory);
  const retry = ensureIdempotencyKey(state, payload, factory);

  assert.equal(first, 'receive-1');
  assert.equal(retry, 'receive-1');
  assert.equal(factoryCalls, 1);
});

test('a changed receive payload starts a new key', () => {
  const state = { key: null, payload: null };
  let factoryCalls = 0;
  const factory = () => `key-${++factoryCalls}`;

  const first = ensureIdempotencyKey(state, { receivedQuantity: 2 }, factory);
  const changed = ensureIdempotencyKey(state, { receivedQuantity: 3 }, factory);

  assert.equal(first, 'key-1');
  assert.equal(changed, 'key-2');
  assert.equal(factoryCalls, 2);
});

test('payment and receipt key state is cleared on success or mismatch', () => {
  const state = { key: null, payload: null };
  ensureIdempotencyKey(state, { amount: 25 }, () => 'payment-1');
  clearIdempotencyKey(state);

  assert.equal(state.key, null);
  assert.equal(state.payload, null);
});
