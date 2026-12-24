// T1.9: send-email Edge Function
// Sends notification emails via Resend and marks them as emailed.
// Called after approve/reject (account_*) and application decisions (application_decided).
// Secrets: RESEND_API_KEY, FROM_EMAIL, APP_URL
//
// Without RESEND_API_KEY, logs and leaves emailed_at null (never undoes the decision).

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.7';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SUPABASE_SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY');
const FROM_EMAIL = Deno.env.get('FROM_EMAIL') || 'noreply@decbricks.com';
const APP_URL = Deno.env.get('APP_URL') || 'http://localhost:5173';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

function emailSubject(type: string): string {
  switch (type) {
    case 'account_approved':
      return 'Your Decbricks profile has been approved';
    case 'account_rejected':
      return 'Your Decbricks profile was not approved';
    case 'account_submitted':
      return 'New student profile submitted for approval';
    case 'application_decided':
      return 'Update on your Decbricks project application';
    default:
      return 'Decbricks notification';
  }
}

function emailBody(type: string, recipientName: string, appUrl: string): string {
  switch (type) {
    case 'account_approved':
      return `
        <h2>Welcome to Decbricks, ${recipientName}!</h2>
        <p>Your profile has been approved. You can now access the community dashboard, browse projects, and see other members.</p>
        <p><a href="${appUrl}">Go to the dashboard</a></p>
      `;
    case 'account_rejected':
      return `
        <h2>Update on your Decbricks profile</h2>
        <p>${recipientName}, your profile was not approved at this time. You can update your information and resubmit.</p>
        <p><a href="${appUrl}/onboarding">Edit my profile</a></p>
      `;
    case 'account_submitted':
      return `
        <h2>New profile submitted for approval</h2>
        <p>${recipientName} has submitted their profile for review. Please check the admin screen to approve or reject.</p>
        <p><a href="${appUrl}/admin/users">Review applications</a></p>
      `;
    case 'application_decided':
      return `
        <h2>Update on your project application</h2>
        <p>${recipientName}, a decision has been made on one of your project applications.</p>
        <p><a href="${appUrl}/my-projects">View my projects</a></p>
      `;
    default:
      return `<h2>Decbricks notification</h2><p>${recipientName}, you have a new notification.</p>`;
  }
}

serve(async (req) => {
  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'missing_authorization' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Create Supabase client with service role (bypasses RLS for the function itself)
    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY, {
      global: { headers: { Authorization: authHeader } },
    });

    // Verify the caller
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError || !user) {
      return new Response(JSON.stringify({ error: 'unauthorized' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { notification_id } = await req.json();
    if (!notification_id) {
      return new Response(JSON.stringify({ error: 'missing_notification_id' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Fetch the notification
    const { data: notification, error: notifError } = await supabase
      .from('notifications')
      .select('*')
      .eq('id', notification_id)
      .single();

    if (notifError || !notification) {
      return new Response(JSON.stringify({ error: 'notification_not_found' }), {
        status: 404,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Skip if already emailed
    if (notification.emailed_at) {
      return new Response(JSON.stringify({ skipped: true, reason: 'already_emailed' }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Permission check: only admins can send account_* notifications
    const isAccountNotification = [
      'account_approved',
      'account_rejected',
      'account_submitted',
    ].includes(notification.type);

    if (isAccountNotification) {
      const { data: callerProfile } = await supabase
        .from('profiles')
        .select('global_role, status')
        .eq('id', user.id)
        .single();

      const isAdmin =
        callerProfile?.global_role === 'admin' &&
        callerProfile?.status === 'active';

      if (!isAdmin) {
        return new Response(JSON.stringify({ error: 'forbidden' }), {
          status: 403,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
    }

    // Get recipient email from auth.users (service role can read this)
    const { data: recipientUser, error: recipientError } =
      await supabase.auth.admin.getUserById(notification.user_id);

    if (recipientError || !recipientUser) {
      return new Response(JSON.stringify({ error: 'recipient_not_found' }), {
        status: 404,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const recipientEmail = recipientUser.email;
    const recipientName = notification.payload?.full_name || recipientEmail.split('@')[0] || 'there';

    // Send via Resend (or log if no key configured)
    if (!RESEND_API_KEY) {
      console.log(
        `[send-email] No RESEND_API_KEY configured. Would send "${notification.type}" to ${recipientEmail}`,
      );
      await supabase
        .from('notifications')
        .update({ emailed_at: null })
        .eq('id', notification_id);
      return new Response(
        JSON.stringify({ skipped: true, reason: 'no_resend_key' }),
        {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        },
      );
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
        html: emailBody(notification.type, recipientName, APP_URL),
      }),
    });

    if (!emailRes.ok) {
      const errorText = await emailRes.text();
      console.error(`[send-email] Resend error: ${errorText}`);
      // Failed email never undoes the decision — leave emailed_at null
      await supabase
        .from('notifications')
        .update({ emailed_at: null })
        .eq('id', notification_id);
      return new Response(
        JSON.stringify({ error: 'send_failed', detail: errorText }),
        {
          status: 500,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        },
      );
    }

    // Mark as emailed
    const { error: updateError } = await supabase
      .from('notifications')
      .update({ emailed_at: new Date().toISOString() })
      .eq('id', notification_id);

    if (updateError) {
      console.error(`[send-email] Failed to update emailed_at: ${updateError.message}`);
      return new Response(
        JSON.stringify({ error: 'update_failed', detail: updateError.message }),
        {
          status: 500,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        },
      );
    }

    return new Response(
      JSON.stringify({ sent: true, notification_id }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      },
    );
  } catch (err) {
    console.error(`[send-email] Unexpected error: ${err.message}`);
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
