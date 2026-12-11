# Google + GitHub Login Backend

A small, dependency-free Node.js backend that handles "Sign in with Google" and
"Sign in with GitHub" end to end: OAuth redirects, callback validation, session
cookies and a simple user store. No frontend framework, no build step, no
`npm install` required.

## Features

- Google OAuth 2.0 with PKCE (S256) and OpenID Connect userinfo
- GitHub OAuth 2.0 with automatic fallback to the `/user/emails` API
- Signed, HttpOnly session cookies (stateless, 7-day expiry)
- CSRF protection with signed, single-use `state` cookies (10-minute TTL)
- Safe post-login redirects (no open redirects)
- Access tokens are used once and never stored
- JSON-file user store with atomic writes, easy to swap for a database
- Tests with the built-in `node:test` runner

## Requirements

Node.js 20.12 or newer (uses built-in `fetch` and `process.loadEnvFile`).
Nothing else - there are zero npm dependencies.

## Quick start

```bash
cd googlegithublogin
cp .env.example .env
# edit .env with your OAuth credentials
npm start
```

Then open <http://localhost:3000>.

## Creating the OAuth apps

### Google

1. Go to <https://console.cloud.google.com/apis/credentials>.
2. Configure the OAuth consent screen (External), adding test users while it
   is still in testing mode.
3. Create credentials -> OAuth client ID -> Web application.
4. Add an authorized redirect URI:
   `http://localhost:3000/auth/google/callback`
5. Copy the client ID and client secret into `.env`.

### GitHub

1. Go to <https://github.com/settings/developers> -> OAuth Apps -> New OAuth App.
2. Homepage URL: `http://localhost:3000`
3. Authorization callback URL:
   `http://localhost:3000/auth/github/callback`
4. Generate a client secret and copy both values into `.env`.

## Configuration

| Variable | Required | Description |
| --- | --- | --- |
| `BASE_URL` | no | Public URL of the server. Default `http://localhost:<PORT>` (3000). Must match the registered redirect URIs. |
| `PORT` | no | HTTP port. Default `3000`. |
| `SESSION_SECRET` | yes in production | Long random string used to sign cookies. Generate with `node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"`. |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | for Google | Google OAuth credentials. |
| `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` | for GitHub | GitHub OAuth credentials. |
| `DATA_FILE` | no | User store location. Default `data/users.json`. |

You can enable one provider or both. A provider with missing credentials is
disabled and its login route returns `503`.

## Endpoints

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/` | Minimal HTML page with login links and current user. |
| `GET` | `/health` | Health check plus which providers are configured. |
| `GET` | `/auth/google` | Starts the Google login flow. |
| `GET` | `/auth/github` | Starts the GitHub login flow. |
| `GET` | `/auth/:provider/callback` | OAuth callback (handled by the provider redirect). |
| `GET` | `/auth/me` | Returns the signed-in user as JSON, or `401`. |
| `POST` | `/auth/logout` | Clears the session cookie (`204`). |

`/auth/me` example response:

```json
{
  "user": {
    "id": "0f6c...",
    "provider": "google",
    "email": "you@example.com",
    "emailVerified": true,
    "name": "Your Name",
    "avatarUrl": "https://..."
  }
}
```

Errors use a consistent shape:

```json
{ "error": { "code": "unauthorized", "message": "Not signed in." } }
```

## How a login works

1. `GET /auth/google` creates a random `state` (and a PKCE verifier for Google),
   stores them in a signed, HttpOnly cookie, and redirects to the provider.
2. The provider redirects back to `/auth/google/callback?code=...&state=...`.
3. The backend verifies the state against the signed cookie, exchanges the code
   for an access token, fetches the user profile, and upserts the user.
4. A signed session cookie is set and the user is redirected to `/` (or a
   validated `?redirect=/path` target).

## Data and sessions

- Users are stored in `data/users.json`, keyed by `(provider, providerId)`.
  The same person signing in with Google and GitHub gets two accounts by
  design - linking by email is a product decision, not a default.
- Session cookies are stateless HMAC-signed tokens. Logging out clears the
  cookie, but a copied token stays valid until it expires. For production,
  use a server-side session store if you need instant revocation.
- Cookies get the `Secure` flag automatically when `BASE_URL` starts with
  `https://`.

## Tests

```bash
npm test
```

The suite covers the crypto/session/cookie helpers, the user store, and full
Google/GitHub login flows against a mocked provider (including state mismatch,
open-redirect attempts and unconfigured providers).

## Project layout

```
googlegithublogin/
  src/
    app.js              # routes: index, health, me, logout
    config.js           # environment configuration
    router.js           # tiny method + path router
    server.js           # entrypoint
    auth/session.js     # signed session tokens
    lib/                # crypto, cookies, HTTP helpers, signed payloads
    oauth/
      flow.js           # start + callback handlers
      providers.js      # Google/GitHub definitions + token exchange
      errors.js
    store/userStore.js  # JSON-file user store
  test/                 # node:test suites
  .env.example
```

## Production checklist

- Serve over HTTPS and set `BASE_URL=https://your-domain` (cookies become `Secure`).
- Set a strong, stable `SESSION_SECRET` and keep it out of version control.
- Add rate limiting in front of `/auth/*` if the server is public.
- Replace the JSON store with a real database for concurrent use.
- Consider server-side sessions if you need logout to revoke tokens immediately.

## Adding another provider

1. Add an entry to `providers` in `src/oauth/providers.js` (authorize URL, token
   URL, scope, and a `fetchProfile` that returns a normalized profile).
2. Add its credentials to `readCredentials` in `src/config.js`.
3. Register the redirect URI `<BASE_URL>/auth/<id>/callback` with the provider.

The flow, session and user-store code work unchanged.
