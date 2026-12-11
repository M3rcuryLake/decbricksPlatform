import { signPayload, verifyPayload } from '../lib/signed.js';

export const SESSION_COOKIE = 'session';
export const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60;

/** Create a signed, stateless session token. */
export function createSessionToken(secret, userId, now = Date.now()) {
  const exp = Math.floor(now / 1000) + SESSION_TTL_SECONDS;
  return { token: signPayload(secret, { uid: userId, exp }), maxAge: SESSION_TTL_SECONDS };
}

/** Verify a session token; returns { uid, exp } or null. */
export function verifySessionToken(secret, token, now = Date.now()) {
  const payload = verifyPayload(secret, token);
  if (!payload) return null;
  if (typeof payload.uid !== 'string' || typeof payload.exp !== 'number') return null;
  if (payload.exp * 1000 <= now) return null;
  return payload;
}
