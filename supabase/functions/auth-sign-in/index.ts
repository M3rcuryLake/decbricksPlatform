// Task 1.13: auth-sign-in Edge Function
// Signs in by email or handle with DB-backed rate limiting, optional Turnstile verification,
// and uniform 401 errors to prevent handle/email enumeration.

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.7';
import { corsHeaders, jsonResponse } from '../_shared/cors.ts';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SUPABASE_SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const SUPABASE_ANON_KEY =
  Deno.env.get('SUPABASE_ANON_KEY') ??
  Deno.env.get('SUPABASE_PUBLISHABLE_KEY') ??
  '';
const TURNSTILE_SECRET_KEY = Deno.env.get('TURNSTILE_SECRET_KEY') ?? '';

function clientIp(req: Request): string {
  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first;
  }
  return req.headers.get('x-real-ip')?.trim() || 'unknown';
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }
  if (req.method !== 'POST') {
    return jsonResponse({ error: 'method_not_allowed' }, 405);
  }

  try {
    let body: { identifier?: unknown; password?: unknown; captchaToken?: unknown };
    try {
      body = await req.json();
    } catch {
      return jsonResponse({ error: 'invalid_json' }, 400);
    }

    const identifier = typeof body?.identifier === 'string' ? body.identifier.trim() : '';
    const password = typeof body?.password === 'string' ? body.password : '';
    const captchaToken = typeof body?.captchaToken === 'string' ? body.captchaToken.trim() : '';

    if (
      !identifier ||
      identifier.length > 254 ||
      !password ||
      password.length > 256
    ) {
      return jsonResponse({ error: 'invalid_input' }, 400);
    }

    const service = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const ip = clientIp(req);
    const normalized = identifier.toLowerCase();

    const { data: allowed, error: rlError } = await service.rpc('rate_limit_hit', {
      p_key: `signin:${ip}:${normalized}`,
      p_max: 5,
      p_window_seconds: 900,
    });

    if (rlError) {
      console.error(`[auth-sign-in] rate_limit_hit failed: ${rlError.message}`);
      return jsonResponse({ error: 'service_unavailable' }, 503);
    }
    if (allowed === false) {
      return jsonResponse({ error: 'rate_limited' }, 429);
    }

    if (TURNSTILE_SECRET_KEY) {
      if (!captchaToken) {
        return jsonResponse({ error: 'captcha_failed' }, 400);
      }
      const form = new URLSearchParams({
        secret: TURNSTILE_SECRET_KEY,
        response: captchaToken,
      });
      if (ip !== 'unknown') {
        form.set('remoteip', ip);
      }

      const verifyRes = await fetch(
        'https://challenges.cloudflare.com/turnstile/v0/siteverify',
        { method: 'POST', body: form },
      );
      if (!verifyRes.ok) {
        return jsonResponse({ error: 'captcha_failed' }, 400);
      }
      const verifyData = await verifyRes.json();
      if (!verifyData?.success) {
        return jsonResponse({ error: 'captcha_failed' }, 400);
      }
    }

    let email: string;
    if (normalized.includes('@')) {
      email = normalized;
    } else {
      const { data: profile, error: profileErr } = await service
        .from('profiles')
        .select('id')
        .eq('handle', normalized)
        .maybeSingle();

      if (profileErr || !profile?.id) {
        return jsonResponse({ error: 'invalid_credentials' }, 401);
      }

      const { data: authUserData, error: authUserErr } =
        await service.auth.admin.getUserById(profile.id);
      if (authUserErr || !authUserData?.user?.email) {
        return jsonResponse({ error: 'invalid_credentials' }, 401);
      }
      email = authUserData.user.email;
    }

    const anonClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data, error } = await anonClient.auth.signInWithPassword({
      email,
      password,
    });

    if (error || !data?.session || !data?.user) {
      return jsonResponse({ error: 'invalid_credentials' }, 401);
    }

    return jsonResponse({ session: data.session, user: data.user }, 200);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'unexpected_error';
    console.error(`[auth-sign-in] Unexpected error: ${message}`);
    return jsonResponse({ error: 'internal_error' }, 500);
  }
});
