import { SESSION_COOKIE, createSessionToken } from '../auth/session.js';
import { clearCookie, parseCookies, serializeCookie } from '../lib/cookies.js';
import { createPkcePair, randomToken, safeEqual } from '../lib/crypto.js';
import { redirect, safeRedirectPath, sendJson } from '../lib/http.js';
import { signPayload, verifyPayload } from '../lib/signed.js';
import { exchangeCode, providers } from './providers.js';

const STATE_TTL_MS = 10 * 60 * 1000;

export function createOAuthRoutes({ config, store, fetchImpl = fetch }) {
  const cookieBase = { path: '/', httpOnly: true, sameSite: 'Lax', secure: config.secureCookies };
  const stateCookieName = (providerId) => `oauth_${providerId}`;

  /** GET /auth/:provider - build the provider authorize URL and set the state cookie. */
  async function start(req, res, { params, url }) {
    const provider = providers[params.provider];
    if (!provider) return unknownProvider(res);

    const credentials = config.providers[provider.id];
    if (!credentials) return providerNotConfigured(res, provider);

    const pkce = provider.usePkce ? createPkcePair() : null;
    const state = randomToken(32);
    const redirectTo = safeRedirectPath(url.searchParams.get('redirect'));

    const cookieValue = signPayload(config.sessionSecret, {
      state,
      verifier: pkce?.verifier ?? null,
      redirect: redirectTo,
      exp: Date.now() + STATE_TTL_MS,
    });

    const authorizeUrl = new URL(provider.authorizationUrl);
    authorizeUrl.searchParams.set('client_id', credentials.clientId);
    authorizeUrl.searchParams.set('redirect_uri', `${config.baseUrl}/auth/${provider.id}/callback`);
    authorizeUrl.searchParams.set('response_type', 'code');
    authorizeUrl.searchParams.set('scope', provider.scope);
    authorizeUrl.searchParams.set('state', state);
    if (pkce) {
      authorizeUrl.searchParams.set('code_challenge', pkce.challenge);
      authorizeUrl.searchParams.set('code_challenge_method', 'S256');
    }
    for (const [key, value] of Object.entries(provider.authorizationParams ?? {})) {
      authorizeUrl.searchParams.set(key, value);
    }

    res.writeHead(302, {
      Location: authorizeUrl.toString(),
      'Set-Cookie': serializeCookie(stateCookieName(provider.id), cookieValue, {
        ...cookieBase,
        maxAge: STATE_TTL_MS / 1000,
      }),
      'Cache-Control': 'no-store',
    });
    res.end();
  }

  /** GET /auth/:provider/callback - verify state, exchange code, create session. */
  async function callback(req, res, { params, url }) {
    const provider = providers[params.provider];
    if (!provider) return unknownProvider(res);

    const credentials = config.providers[provider.id];
    if (!credentials) return providerNotConfigured(res, provider);

    const name = stateCookieName(provider.id);
    const saved = verifyPayload(config.sessionSecret, parseCookies(req.headers.cookie)[name]);
    const expireState = clearCookie(name, cookieBase);
    const fail = (code) => redirect(res, `/?auth_error=${encodeURIComponent(code)}`, [expireState]);

    const providerError = url.searchParams.get('error');
    if (providerError) return fail(providerError === 'access_denied' ? 'access_denied' : 'provider_error');

    const code = url.searchParams.get('code');
    const state = url.searchParams.get('state');
    if (!code || !state) return fail('invalid_callback');
    if (!saved || typeof saved.exp !== 'number' || saved.exp < Date.now()) return fail('invalid_state');
    if (!safeEqual(state, saved.state)) return fail('invalid_state');

    let accessToken;
    try {
      accessToken = await exchangeCode({
        provider,
        credentials,
        code,
        redirectUri: `${config.baseUrl}/auth/${provider.id}/callback`,
        codeVerifier: saved.verifier ?? undefined,
        fetchImpl,
      });
    } catch (error) {
      console.error(`[oauth:${provider.id}] token exchange failed: ${error.message}`);
      return fail('token_exchange_failed');
    }

    let profile;
    try {
      profile = await provider.fetchProfile(accessToken, fetchImpl);
    } catch (error) {
      console.error(`[oauth:${provider.id}] profile fetch failed: ${error.message}`);
      return fail('profile_fetch_failed');
    }

    if (!profile.providerId) return fail('profile_fetch_failed');

    const user = await store.upsertFromProfile({ provider: provider.id, ...profile });
    const session = createSessionToken(config.sessionSecret, user.id);

    redirect(res, safeRedirectPath(saved.redirect), [
      expireState,
      serializeCookie(SESSION_COOKIE, session.token, { ...cookieBase, maxAge: session.maxAge }),
    ]);
  }

  return [
    { method: 'GET', pattern: '/auth/:provider', handler: start },
    { method: 'GET', pattern: '/auth/:provider/callback', handler: callback },
  ];
}

function unknownProvider(res) {
  sendJson(res, 404, { error: { code: 'unknown_provider', message: 'Unknown login provider.' } });
}

function providerNotConfigured(res, provider) {
  sendJson(res, 503, {
    error: { code: 'provider_not_configured', message: `${provider.label} login is not configured on this server.` },
  });
}
