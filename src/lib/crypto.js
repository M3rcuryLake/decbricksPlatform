import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

/** URL-safe random token. */
export function randomToken(bytes = 32) {
  return randomBytes(bytes).toString('base64url');
}

/** SHA-256 digest encoded as base64url (used for PKCE S256). */
export function sha256Base64Url(value) {
  return createHash('sha256').update(value).digest('base64url');
}

/** PKCE verifier/challenge pair (RFC 7636, S256). */
export function createPkcePair() {
  const verifier = randomToken(48);
  return { verifier, challenge: sha256Base64Url(verifier) };
}

/** HMAC-SHA256 encoded as base64url. */
export function hmac(secret, value) {
  return createHmac('sha256', secret).update(value).digest('base64url');
}

/** Constant-time string comparison. */
export function safeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const left = Buffer.from(a, 'utf8');
  const right = Buffer.from(b, 'utf8');
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}
