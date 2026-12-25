// Task 1.15: sign-resume-url Edge Function
// Authorizes resume access via can_view_resume(), writes an audit_log entry,
// and returns a 60-second signed URL.

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.7';
import { corsHeaders, jsonResponse } from '../_shared/cors.ts';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SUPABASE_SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const SUPABASE_ANON_KEY =
  Deno.env.get('SUPABASE_ANON_KEY') ??
  Deno.env.get('SUPABASE_PUBLISHABLE_KEY') ??
  '';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }
  if (req.method !== 'POST') {
    return jsonResponse({ error: 'method_not_allowed' }, 405);
  }

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader?.startsWith('Bearer ')) {
      return jsonResponse({ error: 'missing_authorization' }, 401);
    }

    let body: { owner_id?: unknown };
    try {
      body = await req.json();
    } catch {
      return jsonResponse({ error: 'invalid_json' }, 400);
    }

    const ownerId = typeof body?.owner_id === 'string' ? body.owner_id.trim() : '';
    if (!UUID_RE.test(ownerId)) {
      return jsonResponse({ error: 'invalid_owner_id' }, 400);
    }

    const service = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const token = authHeader.slice('Bearer '.length).trim();
    const { data: { user }, error: userError } = await service.auth.getUser(token);
    if (userError || !user) {
      return jsonResponse({ error: 'unauthorized' }, 401);
    }

    if (ownerId !== user.id) {
      const callerClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
        global: { headers: { Authorization: authHeader } },
        auth: { persistSession: false, autoRefreshToken: false },
      });

      const { data: canView, error: rpcError } = await callerClient.rpc(
        'can_view_resume',
        { owner: ownerId },
      );

      if (rpcError || canView !== true) {
        return jsonResponse({ error: 'forbidden' }, 403);
      }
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
      return jsonResponse({ error: 'audit_failed' }, 500);
    }

    const { data: signed, error: signError } = await service.storage
      .from('resumes')
      .createSignedUrl(`${ownerId}/resume.pdf`, 60);

    if (signError || !signed?.signedUrl) {
      return jsonResponse({ error: 'resume_not_found' }, 404);
    }

    return jsonResponse({ url: signed.signedUrl, expires_in: 60 }, 200);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'unexpected_error';
    console.error(`[sign-resume-url] Unexpected error: ${message}`);
    return jsonResponse({ error: 'internal_error' }, 500);
  }
});
