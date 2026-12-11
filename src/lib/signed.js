import { hmac, safeEqual } from './crypto.js';

/**
 * Sign a JSON payload as `<base64url(body)>.<hmac>`.
 * Expiry is not enforced here; callers decide what the payload means.
 */
export function signPayload(secret, payload) {
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  return `${body}.${hmac(secret, body)}`;
}

/** Verify the signature and return the payload, or null if invalid. */
export function verifyPayload(secret, token) {
  if (typeof token !== 'string') return null;
  const dot = token.lastIndexOf('.');
  if (dot <= 0) return null;

  const body = token.slice(0, dot);
  const signature = token.slice(dot + 1);
  if (!safeEqual(hmac(secret, body), signature)) return null;

  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    return payload && typeof payload === 'object' ? payload : null;
  } catch {
    return null;
  }
}
