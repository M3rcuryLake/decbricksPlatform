// Task 1.12: send-email Edge Function
// Sends notification emails via Resend and marks them as emailed.
// Secrets: RESEND_API_KEY, FROM_EMAIL, APP_URL
// Without RESEND_API_KEY, logs and leaves emailed_at null.

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.7';
import { corsHeaders, jsonResponse } from '../_shared/cors.ts';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SUPABASE_SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY');
const FROM_EMAIL = Deno.env.get('FROM_EMAIL') || 'noreply@decbricks.com';
const APP_URL = (Deno.env.get('APP_URL') || 'http://localhost:5173').replace(/\/+$/, '');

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

    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const token = authHeader.slice('Bearer '.length).trim();
    const { data: { user }, error: userError } = await supabase.auth.getUser(token);
    if (userError || !user) {
      return jsonResponse({ error: 'unauthorized' }, 401);
    }

    let body: { notification_id?: unknown };
    try {
      body = await req.json();
    } catch {
      return jsonResponse({ error: 'invalid_json' }, 400);
    }

    const notificationId = typeof body?.notification_id === 'string'
      ? body.notification_id.trim()
      : '';
    if (!notificationId) {
      return jsonResponse({ error: 'missing_notification_id' }, 400);
    }

    const { data: notification, error: notifError } = await supabase
      .from('notifications')
      .select('id, user_id, type, emailed_at')
      .eq('id', notificationId)
      .single();

    if (notifError || !notification) {
      return jsonResponse({ error: 'notification_not_found' }, 404);
    }

    if (notification.emailed_at) {
      return jsonResponse({ skipped: true, reason: 'already_emailed' });
    }

    const isAccountNotification = ACCOUNT_TYPES.has(notification.type);
    const isProjectNotification = PROJECT_TYPES.has(notification.type);
    if (!isAccountNotification && !isProjectNotification) {
      return jsonResponse({ error: 'unsupported_notification_type' }, 400);
    }

    const { data: callerProfile } = await supabase
      .from('profiles')
      .select('global_role, status')
      .eq('id', user.id)
      .single();

    const callerActive = callerProfile?.status === 'active';
    const callerRole = callerProfile?.global_role;

    if (isAccountNotification) {
      if (!callerActive || callerRole !== 'admin') {
        return jsonResponse({ error: 'forbidden' }, 403);
      }
    } else if (isProjectNotification) {
      let allowed = callerActive && ['admin', 'exec_pm', 'lead'].includes(callerRole);
      if (!allowed && callerActive) {
        // Also allow active project staff once project_members exists.
        const { data: staffRows, error: staffErr } = await supabase
          .from('project_members')
          .select('role')
          .eq('user_id', user.id)
          .in('role', ['lead', 'exec_pm'])
          .limit(1);
        if (!staffErr && Array.isArray(staffRows) && staffRows.length > 0) {
          allowed = true;
        }
      }
      if (!allowed) {
        return jsonResponse({ error: 'forbidden' }, 403);
      }
    }

    const { data: authUserData, error: authUserErr } =
      await supabase.auth.admin.getUserById(notification.user_id);
    const recipientEmail = authUserData?.user?.email;
    if (authUserErr || !recipientEmail) {
      return jsonResponse({ error: 'recipient_no_email' }, 422);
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
      return jsonResponse({ skipped: true, reason: 'no_resend_key' });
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
      return jsonResponse({ error: 'send_failed' }, 500);
    }

    const { error: updateError } = await supabase
      .from('notifications')
      .update({ emailed_at: new Date().toISOString() })
      .eq('id', notificationId);

    if (updateError) {
      console.error(`[send-email] Failed to update emailed_at: ${updateError.message}`);
      return jsonResponse({ error: 'update_failed' }, 500);
    }

    return jsonResponse({ sent: true, notification_id: notificationId });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'unexpected_error';
    console.error(`[send-email] Unexpected error: ${message}`);
    return jsonResponse({ error: 'internal_error' }, 500);
  }
});
