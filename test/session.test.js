import test from 'node:test';
import assert from 'node:assert/strict';
import { SESSION_TTL_SECONDS, createSessionToken, verifySessionToken } from '../src/auth/session.js';

const secret = 'test-secret';
const now = Date.UTC(2026, 0, 1);

test('session tokens round-trip', () => {
  const { token, maxAge } = createSessionToken(secret, 'user-1', now);
  assert.equal(maxAge, SESSION_TTL_SECONDS);
  assert.deepEqual(verifySessionToken(secret, token, now + 1000), {
    uid: 'user-1',
    exp: Math.floor(now / 1000) + SESSION_TTL_SECONDS,
  });
});

test('expired sessions are rejected', () => {
  const { token } = createSessionToken(secret, 'user-1', now);
  assert.equal(verifySessionToken(secret, token, now + (SESSION_TTL_SECONDS + 1) * 1000), null);
});

test('sessions signed with another secret are rejected', () => {
  const { token } = createSessionToken(secret, 'user-1', now);
  assert.equal(verifySessionToken('other-secret', token, now), null);
});

test('malformed sessions are rejected', () => {
  for (const bad of [undefined, null, '', 'abc', 'a.b']) {
    assert.equal(verifySessionToken(secret, bad, now), null);
  }
});
