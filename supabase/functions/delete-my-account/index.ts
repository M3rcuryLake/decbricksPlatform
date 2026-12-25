// Task 1.17: delete-my-account Edge Function
// Deletes the caller's resume object and auth user (cascading profile rows while
// audit_log.actor_id sets NULL and preserves audit rows).

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.7';
import { corsHeaders, jsonResponse } from '../_shared/cors.ts';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SUPABASE_SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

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

    let body: { confirm?: unknown };
    try {
      body = await req.json();
    } catch {
      return jsonResponse({ error: 'invalid_json' }, 400);
    }

    if (body?.confirm !== 'DELETE') {
      return jsonResponse({ error: 'confirmation_required' }, 400);
    }

    const service = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const token = authHeader.slice('Bearer '.length).trim();
    const { data: { user }, error: userError } = await service.auth.getUser(token);
    if (userError || !user) {
      return jsonResponse({ error: 'unauthorized' }, 401);
    }

    // Best-effort resume cleanup; ignore missing file.
    await service.storage.from('resumes').remove([`${user.id}/resume.pdf`]);

    const { error: deleteError } = await service.auth.admin.deleteUser(user.id);
    if (deleteError) {
      console.error(`[delete-my-account] deleteUser failed: ${deleteError.message}`);
      return jsonResponse({ error: 'delete_failed' }, 500);
    }

    return jsonResponse({ deleted: true }, 200);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'unexpected_error';
    console.error(`[delete-my-account] Unexpected error: ${message}`);
    return jsonResponse({ error: 'internal_error' }, 500);
  }
});
