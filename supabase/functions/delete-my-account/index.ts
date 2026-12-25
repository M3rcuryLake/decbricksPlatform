// Task 1.17: delete-my-account Edge Function (hardened)
// Validates confirmation with Zod, enforces AAL2 MFA & rate limits, and deletes the
// caller's resume object and auth user (preserving audit_log rows with actor_id = NULL).

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.7';
import { z } from 'https://esm.sh/zod@3.24.2';
import { authenticateRequest, clientIp, enforceRateLimits } from '../_shared/auth.ts';
import { corsPreflight, jsonResponse } from '../_shared/cors.ts';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SUPABASE_SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

const deleteSchema = z
  .object({
    confirm: z.literal('DELETE'),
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
    const service = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const auth = await authenticateRequest(req, service);
    if (!auth.ok) {
      return auth.response;
    }
    const { user } = auth;

    const ip = clientIp(req);
    const rl = await enforceRateLimits(
      req,
      service,
      [
        { key: `delete_account:user:${user.id}`, max: 5, windowSeconds: 3600 },
        { key: `delete_account:ip:${ip}`, max: 10, windowSeconds: 3600 },
      ],
      'delete-my-account',
    );
    if (!rl.ok) {
      return rl.response;
    }

    let rawBody: unknown;
    try {
      rawBody = await req.json();
    } catch {
      return jsonResponse(req, { error: 'invalid_json' }, 400);
    }

    const parsed = deleteSchema.safeParse(rawBody);
    if (!parsed.success) {
      return jsonResponse(req, { error: 'confirmation_required' }, 400);
    }

    // Best-effort resume cleanup; ignore missing file.
    await service.storage.from('resumes').remove([`${user.id}/resume.pdf`]);

    const { error: deleteError } = await service.auth.admin.deleteUser(user.id);
    if (deleteError) {
      console.error(`[delete-my-account] deleteUser failed: ${deleteError.message}`);
      return jsonResponse(req, { error: 'delete_failed' }, 500);
    }

    return jsonResponse(req, { deleted: true }, 200);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'unexpected_error';
    console.error(`[delete-my-account] Unexpected error: ${message}`);
    return jsonResponse(req, { error: 'internal_error' }, 500);
  }
});
