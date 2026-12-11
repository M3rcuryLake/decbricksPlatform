import { OAuthError } from './errors.js';

const USER_AGENT = 'oauth-backend/1.0';

async function readJson(response, label) {
  const text = await response.text();
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    throw new OAuthError('invalid_provider_response', `${label} returned invalid JSON.`);
  }
}

/**
 * Provider definitions. Each provider knows where to send the user, where to
 * exchange the code, and how to turn an access token into a normalized profile.
 */
export const providers = {
  google: {
    id: 'google',
    label: 'Google',
    usePkce: true,
    scope: 'openid email profile',
    authorizationUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
    tokenUrl: 'https://oauth2.googleapis.com/token',
    authorizationParams: { prompt: 'select_account' },

    async fetchProfile(accessToken, fetchImpl) {
      const response = await fetchImpl('https://openidconnect.googleapis.com/v1/userinfo', {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      const data = await readJson(response, 'Google userinfo');
      if (!response.ok) {
        throw new OAuthError('profile_fetch_failed', `Google userinfo request failed with status ${response.status}.`);
      }
      if (!data.sub) {
        throw new OAuthError('profile_fetch_failed', 'Google userinfo did not include a subject id.');
      }

      return {
        providerId: String(data.sub),
        email: typeof data.email === 'string' ? data.email : null,
        emailVerified: data.email_verified === true,
        name: typeof data.name === 'string' ? data.name : null,
        avatarUrl: typeof data.picture === 'string' ? data.picture : null,
      };
    },
  },

  github: {
    id: 'github',
    label: 'GitHub',
    usePkce: false,
    scope: 'read:user user:email',
    authorizationUrl: 'https://github.com/login/oauth/authorize',
    tokenUrl: 'https://github.com/login/oauth/access_token',

    async fetchProfile(accessToken, fetchImpl) {
      const headers = {
        Authorization: `Bearer ${accessToken}`,
        Accept: 'application/vnd.github+json',
        'User-Agent': USER_AGENT,
        'X-GitHub-Api-Version': '2022-11-28',
      };

      const response = await fetchImpl('https://api.github.com/user', { headers });
      const user = await readJson(response, 'GitHub user');
      if (!response.ok) {
        throw new OAuthError('profile_fetch_failed', `GitHub user request failed with status ${response.status}.`);
      }
      if (user.id === undefined || user.id === null) {
        throw new OAuthError('profile_fetch_failed', 'GitHub user response did not include an id.');
      }

      let email = typeof user.email === 'string' && user.email ? user.email : null;
      let emailVerified = email !== null;

      // Users can hide their email on the public profile; ask the emails API.
      if (!email) {
        const emailsResponse = await fetchImpl('https://api.github.com/user/emails', { headers });
        if (emailsResponse.ok) {
          const emails = await readJson(emailsResponse, 'GitHub emails');
          if (Array.isArray(emails)) {
            const preferred = emails.find((entry) => entry.primary && entry.verified)
              ?? emails.find((entry) => entry.verified);
            if (preferred && typeof preferred.email === 'string') {
              email = preferred.email;
              emailVerified = true;
            }
          }
        }
      }

      return {
        providerId: String(user.id),
        email,
        emailVerified,
        name: typeof user.name === 'string' && user.name
          ? user.name
          : (typeof user.login === 'string' ? user.login : null),
        avatarUrl: typeof user.avatar_url === 'string' ? user.avatar_url : null,
      };
    },
  },
};

/** Exchange an authorization code for an access token. */
export async function exchangeCode({ provider, credentials, code, redirectUri, codeVerifier, fetchImpl = fetch }) {
  const body = new URLSearchParams({
    client_id: credentials.clientId,
    client_secret: credentials.clientSecret,
    code,
    redirect_uri: redirectUri,
    grant_type: 'authorization_code',
  });
  if (codeVerifier) body.set('code_verifier', codeVerifier);

  const response = await fetchImpl(provider.tokenUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Accept: 'application/json',
      'User-Agent': USER_AGENT,
    },
    body,
  });

  const text = await response.text();
  let data = {};
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      // GitHub can answer form-encoded even when JSON is requested.
      data = Object.fromEntries(new URLSearchParams(text));
    }
  }

  if (!response.ok || data.error) {
    const detail = typeof data.error === 'string' ? ` (${data.error})` : '';
    throw new OAuthError('token_exchange_failed', `Token exchange failed${detail}.`);
  }
  if (typeof data.access_token !== 'string' || data.access_token.length === 0) {
    throw new OAuthError('token_exchange_failed', 'Token response did not include an access token.');
  }
  return data.access_token;
}
