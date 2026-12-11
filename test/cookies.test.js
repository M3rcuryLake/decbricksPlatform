import test from 'node:test';
import assert from 'node:assert/strict';
import { clearCookie, parseCookies, serializeCookie } from '../src/lib/cookies.js';

test('parseCookies parses a cookie header', () => {
  assert.deepEqual(parseCookies('a=1; b=hello%20world; c='), { a: '1', b: 'hello world', c: '' });
  assert.deepEqual(parseCookies(undefined), {});
  assert.deepEqual(parseCookies(''), {});
});

test('parseCookies keeps the first value for duplicate names', () => {
  assert.deepEqual(parseCookies('a=1; a=2'), { a: '1' });
});

test('serializeCookie includes security attributes', () => {
  const cookie = serializeCookie('session', 'abc', { maxAge: 60, secure: true, sameSite: 'Lax', httpOnly: true });
  assert.equal(cookie, 'session=abc; Path=/; Max-Age=60; HttpOnly; SameSite=Lax; Secure');
});

test('clearCookie expires the cookie', () => {
  assert.match(clearCookie('session'), /Max-Age=0/);
});
