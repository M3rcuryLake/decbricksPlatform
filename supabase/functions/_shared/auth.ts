// Shared Edge Function security helpers: trusted client IP, AAL2-enforced JWT auth,
// and DB-backed rate limiting with Retry-After.

import type { SupabaseClient, User } from 'https://esm.sh/@supabase/supabase-js@2.39.7';
import { jsonResponse } from './cors.ts';

export function clientIp(req: Request): string {
  const cf = req.headers.get('cf-connecting-ip')?.trim();
  if (cf) return cf;

  const fly = req.headers.get('fly-client-ip')?.trim();
  if (fly) return fly;

  const realIp = req.headers.get('x-real-ip')?.trim();
  if (realIp) return realIp;

  // Use the rightmost X-Forwarded-For entry appended by the reverse proxy rather than
  // the client-spoofable leftmost entry.
  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) {
    const parts = forwarded.split(',').map((s) => s.trim()).filter(Boolean);
    if (parts.length > 0) return parts[parts.length - 1];
  }

  return 'unknown';
}

function jwtAalClaim(token: string): string {
  try {
    const parts = token.split('.');
    if (parts.length < 2) return 'aal1';
    const base64 = parts[1].replaceAll('-', '+').replaceAll('_', '/');
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
    const payload = JSON.parse(atob(padded)) as { aal?: unknown };
    return typeof payload?.aal === 'string' ? payload.aal : 'aal1';
  } catch {
    return 'aal1';
  }
}

export type AuthResult =
  | { ok: true; user: User; token: string; authHeader: string }
  | { ok: false; response: Response };

export async function authenticateRequest(
  req: Request,
  service: SupabaseClient,
): Promise<AuthResult> {
  const authHeader = req.headers.get('Authorization');
  if (!authHeader?.startsWith('Bearer ')) {
    return {
      ok: false,
      response: jsonResponse(req, { error: 'missing_authorization' }, 401),
    };
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    return {
      ok: false,
      response: jsonResponse(req, { error: 'missing_authorization' }, 401),
    };
  }

  const { data: { user }, error: userError } = await service.auth.getUser(token);
  if (userError || !user) {
    return {
      ok: false,
      response: jsonResponse(req, { error: 'unauthorized' }, 401),
    };
  }

  // Match Postgres public.is_active(): users with a verified MFA factor must present an aal2 JWT.
  const hasVerifiedMfa = Array.isArray(user.factors) &&
    user.factors.some((factor) => factor.status === 'verified');
  if (hasVerifiedMfa && jwtAalClaim(token) !== 'aal2') {
    return {
      ok: false,
      response: jsonResponse(req, { error: 'mfa_required' }, 403),
    };
  }

  return { ok: true, user, token, authHeader };
}

export type RateLimitCheck =
  | { ok: true }
  | { ok: false; response: Response };

export async function enforceRateLimits(
  req: Request,
  service: SupabaseClient,
  rules: Array<{ key: string; max: number; windowSeconds: number }>,
  logTag: string,
): Promise<RateLimitCheck> {
  for (const rule of rules) {
    const { data, error } = await service.rpc('rate_limit_hit_detail', {
      p_key: rule.key,
      p_max: rule.max,
      p_window_seconds: rule.windowSeconds,
    });

    if (error) {
      console.error(`[${logTag}] rate_limit_hit_detail failed: ${error.message}`);
      return {
        ok: false,
        response: jsonResponse(req, { error: 'service_unavailable' }, 503),
      };
    }

    const row = Array.isArray(data) ? data[0] : data;
    if (!row || row.allowed === false) {
      const retryAfter = Math.max(1, Number(row?.retry_after ?? rule.windowSeconds));
      return {
        ok: false,
        response: jsonResponse(
          req,
          { error: 'rate_limited', retry_after: retryAfter },
          429,
          { 'Retry-After': String(retryAfter) },
        ),
      };
    }
  }

  return { ok: true };
}
