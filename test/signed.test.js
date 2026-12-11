import test from 'node:test';
import assert from 'node:assert/strict';
import { signPayload, verifyPayload } from '../src/lib/signed.js';

const secret = 'test-secret';

test('signed payloads round-trip', () => {
  const token = signPayload(secret, { state: 'abc', n: 1 });
  assert.deepEqual(verifyPayload(secret, token), { state: 'abc', n: 1 });
});

test('tampered payloads are rejected', () => {
  const token = signPayload(secret, { state: 'abc' });
  const [, signature] = token.split('.');
  const forged = Buffer.from(JSON.stringify({ state: 'evil' })).toString('base64url');
  assert.equal(verifyPayload(secret, `${forged}.${signature}`), null);
  assert.equal(verifyPayload(secret, `${token.split('.')[0]}.${'A'.repeat(signature.length)}`), null);
});

test('payloads signed with another secret are rejected', () => {
  assert.equal(verifyPayload('other-secret', signPayload(secret, { a: 1 })), null);
});

test('malformed tokens are rejected', () => {
  for (const bad of [undefined, null, '', '.', 'abc', 'a.b.c', 42, {}]) {
    assert.equal(verifyPayload(secret, bad), null);
  }
});
