// Task 1.15: sign-resume-url Edge Function (hardened)
// Validates input with Zod, enforces AAL2 MFA & rate limits, authorizes via can_view_resume(),
// verifies PDF magic bytes & size server-side, writes an audit_log entry, and returns a
// 60-second signed attachment download URL.

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.7';
import { z } from 'https://esm.sh/zod@3.24.2';
import { authenticateRequest, clientIp, enforceRateLimits } from '../_shared/auth.ts';
import { corsPreflight, jsonResponse } from '../_shared/cors.ts';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SUPABASE_SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const SUPABASE_ANON_KEY =
  Deno.env.get('SUPABASE_ANON_KEY') ??
  Deno.env.get('SUPABASE_PUBLISHABLE_KEY') ??
  '';

const MAX_RESUME_BYTES = 5 * 1024 * 1024;
const PDF_MAGIC = [0x25, 0x50, 0x44, 0x46, 0x2d] as const;

const signResumeSchema = z
  .object({
    owner_id: z.string().uuid(),
  })
  .strict();

function hasPdfMagicBytes(bytes: Uint8Array): boolean {
  if (bytes.length < PDF_MAGIC.length) return false;
  return PDF_MAGIC.every((b, idx) => bytes[idx] === b);
}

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
    const { user, authHeader } = auth;

    const ip = clientIp(req);
    const rl = await enforceRateLimits(
      req,
      service,
      [
        { key: `sign_resume:user:${user.id}`, max: 30, windowSeconds: 300 },
        { key: `sign_resume:ip:${ip}`, max: 60, windowSeconds: 300 },
      ],
      'sign-resume-url',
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

    const parsed = signResumeSchema.safeParse(rawBody);
    if (!parsed.success) {
      return jsonResponse(req, { error: 'invalid_owner_id' }, 400);
    }
    const ownerId = parsed.data.owner_id;

    if (ownerId === user.id) {
      const { data: ownProfile } = await service
        .from('profiles')
        .select('status')
        .eq('id', user.id)
        .maybeSingle();
      if (!ownProfile || ownProfile.status === 'suspended') {
        return jsonResponse(req, { error: 'forbidden' }, 403);
      }
    } else {
      const callerClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
        global: { headers: { Authorization: authHeader } },
        auth: { persistSession: false, autoRefreshToken: false },
      });

      const { data: canView, error: rpcError } = await callerClient.rpc(
        'can_view_resume',
        { owner: ownerId },
      );

      if (rpcError || canView !== true) {
        return jsonResponse(req, { error: 'forbidden' }, 403);
      }
    }

    // Server-side content verification: ensure object exists, respects size limit, and starts with %PDF-.
    const objectPath = `${ownerId}/resume.pdf`;
    const { data: fileBlob, error: downloadError } = await service.storage
      .from('resumes')
      .download(objectPath);

    if (downloadError || !fileBlob) {
      return jsonResponse(req, { error: 'resume_not_found' }, 404);
    }

    if (fileBlob.size === 0 || fileBlob.size > MAX_RESUME_BYTES) {
      return jsonResponse(req, { error: 'invalid_resume_file' }, 422);
    }

    const headerBytes = new Uint8Array(await fileBlob.slice(0, 5).arrayBuffer());
    if (!hasPdfMagicBytes(headerBytes)) {
      return jsonResponse(req, { error: 'invalid_resume_file' }, 422);
    }

    const { error: auditError } = await service.from('audit_log').insert({
      actor_id: user.id,
      action: 'resume.read',
      target_type: 'resumes',
      target_id: ownerId,
      meta: { owner_id: ownerId },
    });

    if (auditError) {
      console.error(`[sign-resume-url] audit_log insert failed: ${auditError.message}`);
      return jsonResponse(req, { error: 'audit_failed' }, 500);
    }

    const { data: signed, error: signError } = await service.storage
      .from('resumes')
      .createSignedUrl(objectPath, 60, { download: 'resume.pdf' });

    if (signError || !signed?.signedUrl) {
      return jsonResponse(req, { error: 'resume_not_found' }, 404);
    }

    return jsonResponse(req, { url: signed.signedUrl, expires_in: 60 }, 200);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'unexpected_error';
    console.error(`[sign-resume-url] Unexpected error: ${message}`);
    return jsonResponse(req, { error: 'internal_error' }, 500);
  }
});
