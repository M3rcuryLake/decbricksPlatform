// Task 1.17: export-my-data Edge Function (hardened)
// Enforces AAL2 MFA & rate limits, and exports only the authenticated caller's own records as JSON.

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.7';
import { authenticateRequest, clientIp, enforceRateLimits } from '../_shared/auth.ts';
import { corsPreflight, jsonResponse } from '../_shared/cors.ts';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SUPABASE_SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

async function safeQuery<T>(fn: () => Promise<{ data: T | null; error: unknown }>): Promise<T | []> {
  try {
    const { data, error } = await fn();
    if (error || data === null) return [];
    return data;
  } catch {
    return [];
  }
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return corsPreflight(req);
  }
  if (req.method !== 'GET' && req.method !== 'POST') {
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
        { key: `export_data:user:${user.id}`, max: 5, windowSeconds: 3600 },
        { key: `export_data:ip:${ip}`, max: 10, windowSeconds: 3600 },
      ],
      'export-my-data',
    );
    if (!rl.ok) {
      return rl.response;
    }

    const [
      profileRes,
      skillsRes,
      consentsRes,
      resumeRes,
      notificationsRes,
      applications,
      projectMembers,
      reviews,
    ] = await Promise.all([
      service.from('profiles').select('*').eq('id', user.id).maybeSingle(),
      service.from('profile_skills').select('skill_id, skills(name)').eq('user_id', user.id),
      service.from('consents').select('*').eq('user_id', user.id),
      service
        .from('resumes')
        .select('user_id, storage_path, uploaded_at')
        .eq('user_id', user.id)
        .maybeSingle(),
      service.from('notifications').select('*').eq('user_id', user.id),
      safeQuery(() => service.from('applications').select('*').eq('user_id', user.id)),
      safeQuery(() => service.from('project_members').select('*').eq('user_id', user.id)),
      safeQuery(() =>
        service
          .from('reviews')
          .select('*')
          .or(`reviewer_id.eq.${user.id},reviewee_id.eq.${user.id}`)
      ),
    ]);

    return jsonResponse(req, {
      exported_at: new Date().toISOString(),
      user: {
        id: user.id,
        email: user.email ?? null,
      },
      profile: profileRes.data ?? null,
      profile_skills: skillsRes.data ?? [],
      consents: consentsRes.data ?? [],
      resume: resumeRes.data ?? null,
      notifications: notificationsRes.data ?? [],
      applications,
      project_members: projectMembers,
      reviews,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'unexpected_error';
    console.error(`[export-my-data] Unexpected error: ${message}`);
    return jsonResponse(req, { error: 'internal_error' }, 500);
  }
});
