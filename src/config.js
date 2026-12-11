import { randomToken } from './lib/crypto.js';

const DEFAULT_BASE_URL = 'http://localhost:3000';

export function loadConfig(env = process.env) {
  const port = env.PORT === undefined ? 3000 : Number(env.PORT);
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new Error(`PORT must be an integer between 0 and 65535 (got "${env.PORT}").`);
  }

  const baseUrl = (env.BASE_URL || (port === 3000 ? DEFAULT_BASE_URL : `http://localhost:${port}`)).replace(/\/+$/, '');
  let parsedBaseUrl;
  try {
    parsedBaseUrl = new URL(baseUrl);
  } catch {
    throw new Error(`BASE_URL must be an absolute URL (got "${baseUrl}").`);
  }

  let sessionSecret = env.SESSION_SECRET;
  if (!sessionSecret) {
    if (env.NODE_ENV === 'production') {
      throw new Error('SESSION_SECRET is required when NODE_ENV=production.');
    }
    sessionSecret = randomToken(32);
    console.warn('[config] SESSION_SECRET is not set. Using a random development secret; sessions will reset when the server restarts.');
  }

  return {
    baseUrl,
    port,
    sessionSecret,
    providers: {
      google: readCredentials(env, 'GOOGLE'),
      github: readCredentials(env, 'GITHUB'),
    },
    dataFile: env.DATA_FILE || 'data/users.json',
    secureCookies: parsedBaseUrl.protocol === 'https:',
  };
}

function readCredentials(env, prefix) {
  const clientId = env[`${prefix}_CLIENT_ID`];
  const clientSecret = env[`${prefix}_CLIENT_SECRET`];
  if (!clientId && !clientSecret) return null;
  if (!clientId || !clientSecret) {
    console.warn(`[config] ${prefix} login is disabled: set both ${prefix}_CLIENT_ID and ${prefix}_CLIENT_SECRET.`);
    return null;
  }
  return { clientId, clientSecret };
}
