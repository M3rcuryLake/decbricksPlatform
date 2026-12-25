// Task 1.12: send-email Edge Function (hardened)
// Sends notification emails via Resend and marks them as emailed.
// Enforces Zod input validation, AAL2 MFA, rate limits, pre-lookup staff check,
// and strict object-level project authorization (no cross-project IDOR).

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.7';
import { z } from 'https://esm.sh/zod@3.24.2';
import { authenticateRequest, clientIp, enforceRateLimits } from '../_shared/auth.ts';
import { corsPreflight, jsonResponse } from '../_shared/cors.ts';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SUPABASE_SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY');
const FROM_EMAIL = Deno.env.get('FROM_EMAIL') || 'noreply@decbricks.com';
const APP_URL = (Deno.env.get('APP_URL') || 'http://localhost:5173').replace(/\/+$/, '');

const sendEmailSchema = z
  .object({
    notification_id: z.string().uuid(),
  })
  .strict();

const uuidSchema = z.string().uuid();

const ACCOUNT_TYPES = new Set([
  'account_approved',
  'account_rejected',
  'account_submitted',
]);

const PROJECT_TYPES = new Set([
  'application_decided',
  'project_opened',
]);

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function firstName(fullName: string | null | undefined): string {
  const token = (fullName ?? '').trim().split(/\s+/)[0];
  return token ? escapeHtml(token) : 'there';
}

function emailSubject(type: string): string {
  switch (type) {
    case 'account_approved':
      return 'Your Decbricks profile has been approved';
    case 'account_rejected':
      return 'Your Decbricks profile was not approved';
    case 'account_submitted':
      return 'New profile submitted for approval';
    case 'application_decided':
      return 'Update on your Decbricks project application';
    case 'project_opened':
      return 'A new Decbricks project is open';
    default:
      return 'Decbricks notification';
  }
}

// Strictly title + link only; never include project brief text or notification payload fields.
function emailBody(type: string, recipientFirstName: string, appUrl: string): string {
  const safeUrl = escapeHtml(appUrl);
  switch (type) {
    case 'account_approved':
      return `<h2>Welcome to Decbricks, ${recipientFirstName}</h2><p><a href="${safeUrl}/dashboard">Open Decbricks</a></p>`;
    case 'account_rejected':
      return `<h2>Update on your Decbricks profile, ${recipientFirstName}</h2><p><a href="${safeUrl}/onboarding">Review your profile</a></p>`;
    case 'account_submitted':
      return `<h2>New profile submitted for approval, ${recipientFirstName}</h2><p><a href="${safeUrl}/admin/users">Review applications</a></p>`;
    case 'application_decided':
      return `<h2>Update on your project application, ${recipientFirstName}</h2><p><a href="${safeUrl}/my-projects">View my projects</a></p>`;
    case 'project_opened':
      return `<h2>A new Decbricks project is open, ${recipientFirstName}</h2><p><a href="${safeUrl}/projects">Browse projects</a></p>`;
    default:
      return `<h2>Decbricks notification</h2><p><a href="${safeUrl}">Open Decbricks</a></p>`;
  }
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return corsPreflight(req);
  }
  if (req.method !== 'POST') {
    return jsonResponse(req, { error: 'method_not_allowed' }, 405);
  }

  try {
    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const auth = await authenticateRequest(req, supabase);
    if (!auth.ok) {
      return auth.response;
    }
    const { user } = auth;

    const ip = clientIp(req);
    const rl = await enforceRateLimits(
      req,
      supabase,
      [
        { key: `send_email:user:${user.id}`, max: 30, windowSeconds: 60 },
        { key: `send_email:ip:${ip}`, max: 60, windowSeconds: 60 },
      ],
      'send-email',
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

    const parsed = sendEmailSchema.safeParse(rawBody);
    if (!parsed.success) {
      return jsonResponse(req, { error: 'invalid_notification_id' }, 400);
    }
    const notificationId = parsed.data.notification_id;

    // Authorize caller's baseline status/role BEFORE reading notifications to prevent UUID oracles.
    const { data: callerProfile } = await supabase
      .from('profiles')
      .select('global_role, status')
      .eq('id', user.id)
      .single();

    const callerActive = callerProfile?.status === 'active';
    const callerRole = callerProfile?.global_role;
    if (!callerActive) {
      return jsonResponse(req, { error: 'forbidden' }, 403);
    }

    const isAdmin = callerRole === 'admin';
    if (!isAdmin) {
      const { data: anyStaff } = await supabase
        .from('project_members')
        .select('project_id')
        .eq('user_id', user.id)
        .in('role', ['lead', 'exec_pm'])
        .limit(1);
      if (!Array.isArray(anyStaff) || anyStaff.length === 0) {
        return jsonResponse(req, { error: 'forbidden' }, 403);
      }
    }

    const { data: notification, error: notifError } = await supabase
      .from('notifications')
      .select('id, user_id, type, payload, emailed_at')
      .eq('id', notificationId)
      .single();

    if (notifError || !notification) {
      return jsonResponse(req, { error: 'notification_not_found' }, 404);
    }

    const isAccountNotification = ACCOUNT_TYPES.has(notification.type);
    const isProjectNotification = PROJECT_TYPES.has(notification.type);
    if (!isAccountNotification && !isProjectNotification) {
      return jsonResponse(req, { error: 'unsupported_notification_type' }, 400);
    }

    // Object-level authorization BEFORE checking emailed_at state.
    if (isAccountNotification) {
      if (!isAdmin) {
        return jsonResponse(req, { error: 'forbidden' }, 403);
      }
    } else if (isProjectNotification && !isAdmin) {
      const payload = notification.payload as Record<string, unknown> | null;
      const projectIdParse = uuidSchema.safeParse(payload?.project_id);
      if (!projectIdParse.success) {
        return jsonResponse(req, { error: 'forbidden' }, 403);
      }
      const { data: projectStaff, error: staffErr } = await supabase
        .from('project_members')
        .select('role')
        .eq('project_id', projectIdParse.data)
        .eq('user_id', user.id)
        .in('role', ['lead', 'exec_pm'])
        .maybeSingle();

      if (staffErr || !projectStaff) {
        return jsonResponse(req, { error: 'forbidden' }, 403);
      }
    }

    if (notification.emailed_at) {
      return jsonResponse(req, { skipped: true, reason: 'already_emailed' });
    }

    const { data: authUserData, error: authUserErr } =
      await supabase.auth.admin.getUserById(notification.user_id);
    const recipientEmail = authUserData?.user?.email;
    if (authUserErr || !recipientEmail) {
      return jsonResponse(req, { error: 'recipient_no_email' }, 422);
    }

    const { data: recipientProfile } = await supabase
      .from('profiles')
      .select('full_name')
      .eq('id', notification.user_id)
      .single();

    const recipientFirstName = firstName(recipientProfile?.full_name);

    if (!RESEND_API_KEY) {
      console.log(
        `[send-email] No RESEND_API_KEY configured. Skipping "${notification.type}" for notification ${notification.id}`,
      );
      return jsonResponse(req, { skipped: true, reason: 'no_resend_key' });
    }

    const emailRes = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: FROM_EMAIL,
        to: [recipientEmail],
        subject: emailSubject(notification.type),
        html: emailBody(notification.type, recipientFirstName, APP_URL),
      }),
    });

    if (!emailRes.ok) {
      const errorText = await emailRes.text();
      console.error(`[send-email] Resend error (${emailRes.status}): ${errorText}`);
      return jsonResponse(req, { error: 'send_failed' }, 500);
    }

    const { error: updateError } = await supabase
      .from('notifications')
      .update({ emailed_at: new Date().toISOString() })
      .eq('id', notificationId);

    if (updateError) {
      console.error(`[send-email] Failed to update emailed_at: ${updateError.message}`);
      return jsonResponse(req, { error: 'update_failed' }, 500);
    }

    return jsonResponse(req, { sent: true, notification_id: notificationId });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'unexpected_error';
    console.error(`[send-email] Unexpected error: ${message}`);
    return jsonResponse(req, { error: 'internal_error' }, 500);
  }
});
