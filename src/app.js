import { SESSION_COOKIE, verifySessionToken } from './auth/session.js';
import { clearCookie, parseCookies } from './lib/cookies.js';
import { sendHtml, sendJson } from './lib/http.js';
import { createOAuthRoutes } from './oauth/flow.js';
import { providers } from './oauth/providers.js';
import { createRouter } from './router.js';

export function createApp({ config, store, fetchImpl = fetch }) {
  const cookieBase = { path: '/', httpOnly: true, sameSite: 'Lax', secure: config.secureCookies };

  function currentUser(req) {
    const token = parseCookies(req.headers.cookie)[SESSION_COOKIE];
    const session = verifySessionToken(config.sessionSecret, token);
    return session ? store.getById(session.uid) : null;
  }

  function handleIndex(req, res, { url }) {
    const user = currentUser(req);
    const authError = url.searchParams.get('auth_error');

    const providerLinks = Object.values(providers)
      .map((provider) => (config.providers[provider.id]
        ? `<a href="/auth/${provider.id}">Sign in with ${escapeHtml(provider.label)}</a>`
        : `<span>${escapeHtml(provider.label)} (not configured)</span>`))
      .join(' &middot; ');

    const sessionBlock = user
      ? `<p>Signed in as <strong>${escapeHtml(user.name ?? user.email ?? user.id)}</strong> via ${escapeHtml(user.provider)}.</p>
         <form method="post" action="/auth/logout"><button type="submit">Sign out</button></form>`
      : '<p>Not signed in.</p>';

    const errorBlock = authError ? `<p role="alert">Login failed: ${escapeHtml(authError)}</p>` : '';

    sendHtml(res, 200, `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>OAuth backend</title></head>
<body>
  <h1>OAuth backend</h1>
  <p>${providerLinks}</p>
  ${sessionBlock}
  ${errorBlock}
</body>
</html>
`);
  }

  function handleHealth(req, res) {
    sendJson(res, 200, {
      status: 'ok',
      uptimeSeconds: Math.round(process.uptime()),
      providers: Object.fromEntries(
        Object.entries(config.providers).map(([id, credentials]) => [id, Boolean(credentials)]),
      ),
    });
  }

  function handleMe(req, res) {
    const user = currentUser(req);
    if (!user) {
      return sendJson(res, 401, { error: { code: 'unauthorized', message: 'Not signed in.' } });
    }
    sendJson(res, 200, {
      user: {
        id: user.id,
        provider: user.provider,
        email: user.email,
        emailVerified: user.emailVerified,
        name: user.name,
        avatarUrl: user.avatarUrl,
      },
    });
  }

  function handleLogout(req, res) {
    res.writeHead(204, { 'Set-Cookie': clearCookie(SESSION_COOKIE, cookieBase), 'Cache-Control': 'no-store' });
    res.end();
  }

  const routes = [
    { method: 'GET', pattern: '/', handler: handleIndex },
    { method: 'GET', pattern: '/health', handler: handleHealth },
    { method: 'GET', pattern: '/auth/me', handler: handleMe },
    { method: 'POST', pattern: '/auth/logout', handler: handleLogout },
    ...createOAuthRoutes({ config, store, fetchImpl }),
  ];

  const route = createRouter(routes);

  return async function handler(req, res) {
    try {
      await route(req, res);
    } catch (error) {
      console.error('[server] unhandled error:', error);
      if (!res.headersSent) {
        sendJson(res, 500, { error: { code: 'internal_error', message: 'Something went wrong.' } });
      } else {
        res.destroy();
      }
    }
  };
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[char]));
}
