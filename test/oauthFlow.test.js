import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { loadConfig } from '../src/config.js';
import { createApp } from '../src/app.js';
import { UserStore } from '../src/store/userStore.js';

const SECRET = 'integration-test-secret';

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

function createMockFetch() {
  const calls = [];
  const fetchImpl = async (url, init = {}) => {
    calls.push({ url: String(url), init });
    switch (String(url)) {
      case 'https://oauth2.googleapis.com/token':
        return json({ access_token: 'google-access-token', token_type: 'Bearer' });
      case 'https://openidconnect.googleapis.com/v1/userinfo':
        return json({
          sub: 'google-1',
          email: 'alice@example.com',
          email_verified: true,
          name: 'Alice',
          picture: 'https://example.com/alice.png',
        });
      case 'https://github.com/login/oauth/access_token':
        return json({ access_token: 'github-access-token', token_type: 'bearer' });
      case 'https://api.github.com/user':
        return json({ id: 42, login: 'alice', name: null, email: null, avatar_url: 'https://example.com/gh.png' });
      case 'https://api.github.com/user/emails':
        return json([{ email: 'alice@example.com', primary: true, verified: true }]);
      default:
        throw new Error(`Unexpected fetch call: ${url}`);
    }
  };
  return { fetchImpl, calls };
}

class CookieJar {
  constructor() {
    this.cookies = new Map();
  }

  update(response) {
    for (const header of response.headers.getSetCookie()) {
      const [pair, ...attributes] = header.split(';');
      const index = pair.indexOf('=');
      const name = pair.slice(0, index).trim();
      const value = pair.slice(index + 1).trim();
      const maxAge = attributes.map((a) => a.trim()).find((a) => a.toLowerCase().startsWith('max-age='));
      if (maxAge && Number(maxAge.split('=')[1]) <= 0) this.cookies.delete(name);
      else this.cookies.set(name, value);
    }
  }

  header() {
    return [...this.cookies].map(([name, value]) => `${name}=${value}`).join('; ');
  }
}

async function startServer(t, env = {}) {
  const config = loadConfig({
    BASE_URL: 'http://127.0.0.1:3000',
    SESSION_SECRET: SECRET,
    GOOGLE_CLIENT_ID: 'google-client-id',
    GOOGLE_CLIENT_SECRET: 'google-client-secret',
    GITHUB_CLIENT_ID: 'github-client-id',
    GITHUB_CLIENT_SECRET: 'github-client-secret',
    ...env,
  });
  const store = UserStore.inMemory();
  const { fetchImpl, calls } = createMockFetch();
  const server = createServer(createApp({ config, store, fetchImpl }));

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  config.baseUrl = `http://127.0.0.1:${port}`;

  t.after(() => new Promise((resolve) => {
    server.close(resolve);
    server.closeAllConnections();
  }));

  return { base: `http://127.0.0.1:${port}`, store, calls, config };
}

async function request(base, path, jar, options = {}) {
  const headers = { ...(options.headers ?? {}) };
  if (jar.header()) headers.cookie = jar.header();
  const response = await fetch(`${base}${path}`, { ...options, headers, redirect: 'manual' });
  jar.update(response);
  return response;
}

test('Google login: start -> callback -> session -> me -> logout', async (t) => {
  const { base, store, calls } = await startServer(t);
  const jar = new CookieJar();

  const start = await request(base, '/auth/google', jar);
  assert.equal(start.status, 302);

  const authorizeUrl = new URL(start.headers.get('location'));
  assert.equal(`${authorizeUrl.origin}${authorizeUrl.pathname}`, 'https://accounts.google.com/o/oauth2/v2/auth');
  assert.equal(authorizeUrl.searchParams.get('client_id'), 'google-client-id');
  assert.equal(authorizeUrl.searchParams.get('redirect_uri'), `${base}/auth/google/callback`);
  assert.equal(authorizeUrl.searchParams.get('code_challenge_method'), 'S256');
  assert.ok(authorizeUrl.searchParams.get('code_challenge'));
  const state = authorizeUrl.searchParams.get('state');
  assert.ok(state);
  assert.ok(jar.cookies.has('oauth_google'));

  const callback = await request(base, `/auth/google/callback?code=test-code&state=${encodeURIComponent(state)}`, jar);
  assert.equal(callback.status, 302);
  assert.equal(callback.headers.get('location'), '/');
  assert.ok(jar.cookies.has('session'));
  assert.equal(jar.cookies.has('oauth_google'), false);

  const tokenCall = calls.find((call) => call.url === 'https://oauth2.googleapis.com/token');
  assert.ok(tokenCall);
  const tokenBody = new URLSearchParams(tokenCall.init.body);
  assert.equal(tokenBody.get('code'), 'test-code');
  assert.ok(tokenBody.get('code_verifier'));

  const me = await request(base, '/auth/me', jar);
  assert.equal(me.status, 200);
  const meBody = await me.json();
  assert.equal(meBody.user.email, 'alice@example.com');
  assert.equal(meBody.user.provider, 'google');
  assert.equal(store.users.length, 1);

  const logout = await request(base, '/auth/logout', jar, { method: 'POST' });
  assert.equal(logout.status, 204);

  const afterLogout = await request(base, '/auth/me', jar);
  assert.equal(afterLogout.status, 401);
});

test('GitHub login falls back to the emails API when the profile email is hidden', async (t) => {
  const { base, store, calls } = await startServer(t);
  const jar = new CookieJar();

  const start = await request(base, '/auth/github', jar);
  assert.equal(start.status, 302);

  const authorizeUrl = new URL(start.headers.get('location'));
  assert.equal(`${authorizeUrl.origin}${authorizeUrl.pathname}`, 'https://github.com/login/oauth/authorize');
  assert.equal(authorizeUrl.searchParams.get('code_challenge'), null);
  const state = authorizeUrl.searchParams.get('state');

  const callback = await request(base, `/auth/github/callback?code=gh-code&state=${encodeURIComponent(state)}`, jar);
  assert.equal(callback.status, 302);
  assert.equal(callback.headers.get('location'), '/');

  const me = await (await request(base, '/auth/me', jar)).json();
  assert.equal(me.user.email, 'alice@example.com');
  assert.equal(me.user.provider, 'github');
  assert.equal(store.users[0].name, 'alice');

  const userCall = calls.find((call) => call.url === 'https://api.github.com/user');
  assert.ok(userCall.init.headers['User-Agent']);
  assert.ok(calls.some((call) => call.url === 'https://api.github.com/user/emails'));
});

test('callback rejects a state that does not match the signed cookie', async (t) => {
  const { base } = await startServer(t);
  const jar = new CookieJar();

  await request(base, '/auth/google', jar);
  const response = await request(base, '/auth/google/callback?code=x&state=forged', jar);

  assert.equal(response.status, 302);
  assert.equal(response.headers.get('location'), '/?auth_error=invalid_state');
  assert.equal(jar.cookies.has('session'), false);
});

test('callback without a state cookie is rejected', async (t) => {
  const { base } = await startServer(t);
  const jar = new CookieJar();

  const response = await request(base, '/auth/google/callback?code=x&state=y', jar);
  assert.equal(response.status, 302);
  assert.equal(response.headers.get('location'), '/?auth_error=invalid_state');
});

test('unconfigured providers return 503', async (t) => {
  const { base } = await startServer(t, { GOOGLE_CLIENT_ID: '', GOOGLE_CLIENT_SECRET: '' });
  const jar = new CookieJar();

  const response = await request(base, '/auth/google', jar);
  assert.equal(response.status, 503);
  const body = await response.json();
  assert.equal(body.error.code, 'provider_not_configured');
});

test('unknown providers return 404', async (t) => {
  const { base } = await startServer(t);
  const response = await request(base, '/auth/facebook', new CookieJar());
  assert.equal(response.status, 404);
});

test('post-login redirects are restricted to same-site paths', async (t) => {
  const { base } = await startServer(t);
  const jar = new CookieJar();

  const start = await request(base, '/auth/google?redirect=https://evil.example', jar);
  const state = new URL(start.headers.get('location')).searchParams.get('state');
  const callback = await request(base, `/auth/google/callback?code=test-code&state=${encodeURIComponent(state)}`, jar);

  assert.equal(callback.headers.get('location'), '/');
});

test('a relative redirect target is honored after login', async (t) => {
  const { base } = await startServer(t);
  const jar = new CookieJar();

  const start = await request(base, '/auth/google?redirect=%2Fdashboard', jar);
  const state = new URL(start.headers.get('location')).searchParams.get('state');
  const callback = await request(base, `/auth/google/callback?code=test-code&state=${encodeURIComponent(state)}`, jar);

  assert.equal(callback.headers.get('location'), '/dashboard');
});

test('health endpoint reports provider configuration', async (t) => {
  const { base } = await startServer(t);
  const response = await request(base, '/health', new CookieJar());
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.status, 'ok');
  assert.equal(body.providers.google, true);
  assert.equal(body.providers.github, true);
});
