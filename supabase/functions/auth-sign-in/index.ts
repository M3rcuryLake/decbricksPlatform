// Task 1.13: auth-sign-in Edge Function (hardened)
// Signs in by email or handle with Zod validation, multi-window DB rate limiting
// (per-IP, per-IP+account, per-account, and 1h credential-stuffing lockout with Retry-After),
// optional Turnstile verification, and uniform 401 errors.

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.7';
import { z } from 'https://esm.sh/zod@3.24.2';
import { clientIp, enforceRateLimits } from '../_shared/auth.ts';
import { corsPreflight, jsonResponse } from '../_shared/cors.ts';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SUPABASE_SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const SUPABASE_ANON_KEY =
  Deno.env.get('SUPABASE_ANON_KEY') ??
  Deno.env.get('SUPABASE_PUBLISHABLE_KEY') ??
  '';
const TURNSTILE_SECRET_KEY = Deno.env.get('TURNSTILE_SECRET_KEY') ?? '';

const signInSchema = z
  .object({
    identifier: z.string().trim().min(1).max(254),
    password: z.string().min(1).max(256),
    captchaToken: z.string().trim().max(4096).optional(),
  })
  .strict();

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return corsPreflight(req);
  }
  if (req.method !== 'POST') {
    return jsonResponse(req, { error: 'method_not_allowed' }, 405);
  }

  try {
    let rawBody: unknown;
    try {
      rawBody = await req.json();
    } catch {
      return jsonResponse(req, { error: 'invalid_json' }, 400);
    }

    const parsed = signInSchema.safeParse(rawBody);
    if (!parsed.success) {
      return jsonResponse(req, { error: 'invalid_input' }, 400);
    }

    const { identifier, password, captchaToken = '' } = parsed.data;

    const service = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const ip = clientIp(req);
    const normalized = identifier.toLowerCase();

    const rl = await enforceRateLimits(
      req,
      service,
      [
        { key: `signin:ip:${ip}`, max: 20, windowSeconds: 900 },
        { key: `signin:pair:${ip}:${normalized}`, max: 5, windowSeconds: 900 },
        { key: `signin:acct:${normalized}`, max: 10, windowSeconds: 900 },
        { key: `signin:lock:${normalized}`, max: 20, windowSeconds: 3600 },
      ],
      'auth-sign-in',
    );
    if (!rl.ok) {
      return rl.response;
    }

    if (TURNSTILE_SECRET_KEY) {
      if (!captchaToken) {
        return jsonResponse(req, { error: 'captcha_failed' }, 400);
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
        return jsonResponse(req, { error: 'captcha_failed' }, 400);
      }
      const verifyData = await verifyRes.json();
      if (!verifyData?.success) {
        return jsonResponse(req, { error: 'captcha_failed' }, 400);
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
        return jsonResponse(req, { error: 'invalid_credentials' }, 401);
      }

      const { data: authUserData, error: authUserErr } =
        await service.auth.admin.getUserById(profile.id);
      if (authUserErr || !authUserData?.user?.email) {
        return jsonResponse(req, { error: 'invalid_credentials' }, 401);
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
      return jsonResponse(req, { error: 'invalid_credentials' }, 401);
    }

    return jsonResponse(req, { session: data.session, user: data.user }, 200);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'unexpected_error';
    console.error(`[auth-sign-in] Unexpected error: ${message}`);
    return jsonResponse(req, { error: 'internal_error' }, 500);
  }
});
