import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { createPkcePair, hmac, randomToken, safeEqual, sha256Base64Url } from '../src/lib/crypto.js';

test('sha256Base64Url matches the RFC 7636 PKCE vector', () => {
  const verifier = 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk';
  assert.equal(sha256Base64Url(verifier), 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM');
});

test('createPkcePair produces a valid verifier and matching challenge', () => {
  const { verifier, challenge } = createPkcePair();
  assert.match(verifier, /^[A-Za-z0-9\-._~]{43,128}$/);
  assert.equal(challenge, sha256Base64Url(verifier));
});

test('randomToken returns url-safe tokens of the requested size', () => {
  const token = randomToken(32);
  assert.match(token, /^[A-Za-z0-9_-]+$/);
  assert.equal(Buffer.from(token, 'base64url').length, 32);
  assert.notEqual(randomToken(32), randomToken(32));
});

test('hmac matches node:crypto', () => {
  const expected = createHmac('sha256', 'secret').update('value').digest('base64url');
  assert.equal(hmac('secret', 'value'), expected);
});

test('safeEqual only accepts identical non-empty strings', () => {
  assert.equal(safeEqual('abc', 'abc'), true);
  assert.equal(safeEqual('', ''), true);
  assert.equal(safeEqual('abc', 'abd'), false);
  assert.equal(safeEqual('abc', 'abcd'), false);
  assert.equal(safeEqual(undefined, ''), false);
  assert.equal(safeEqual(null, null), false);
});
