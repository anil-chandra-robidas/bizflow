export function createIdempotencyKey() {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  throw new Error('Secure UUID generation is unavailable.');
}

export function ensureIdempotencyKey(state, payload, keyFactory = createIdempotencyKey) {
  const signature = JSON.stringify(payload);
  if (state.key && state.payload === signature) {
    return state.key;
  }
  state.key = keyFactory();
  state.payload = signature;
  return state.key;
}

export function clearIdempotencyKey(state) {
  state.key = null;
  state.payload = null;
}
