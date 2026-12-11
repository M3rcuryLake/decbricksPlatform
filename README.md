# OAuth Login Backend (Google + GitHub)

A small Node.js backend for "Sign in with Google" and "Sign in with GitHub".
It handles the OAuth redirects, the callback validation, session cookies and a
simple user store. There is no frontend framework and no build step. It has zero
npm dependencies, so there is nothing to install.

## Requirements

Node.js 20.12 or newer. That is all.

## Setup

```bash
cd googlegithublogin
cp .env.example .env
```

Then fill in `.env` (see below), and start the server:

```bash
npm start
```

Open <http://localhost:3000>.

For development with automatic restarts:

```bash
npm run dev
```

## Configuration

`.env` lives in the project root and is ignored by git.

| Variable | Required | Description |
| --- | --- | --- |
| `BASE_URL` | no | Public URL of the server. Default `http://localhost:<PORT>` (3000). Must match the redirect URIs registered with the providers. |
| `PORT` | no | HTTP port. Default `3000`. |
| `SESSION_SECRET` | yes in production | Long random string used to sign cookies. |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | for Google | Google OAuth credentials. |
| `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` | for GitHub | GitHub OAuth credentials. |
| `DATA_FILE` | no | User store location. Default `data/users.json`. |

You can enable one provider or both. A provider with missing credentials is
disabled and its login route returns `503`.

### SESSION_SECRET

This one is not from any service. You generate it:

```bash
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"
```

Paste the output into `.env`. If you change it later, all existing sessions
become invalid and users simply log in again.

### Google credentials

Go to <https://console.cloud.google.com> and sign in.

1. Create a project, or pick an existing one.
2. Open the OAuth consent screen (in newer consoles this is under
   Google Auth Platform). Choose External, fill in the app name and support
   email, and add your own email under Test users while the app is in testing
   mode. Login is blocked for users who are not listed.
3. Go to APIs & Services, then Credentials, then Create credentials,
   then OAuth client ID.
4. Pick Web application.
5. Authorized JavaScript origin: `http://localhost:3000`
6. Authorized redirect URI: `http://localhost:3000/auth/google/callback`
7. Create, then copy the Client ID and Client secret into `.env` as
   `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`.

You can view the client again later under Credentials. If the secret is not
shown, reset it there and update `.env`.

### GitHub credentials

Go to <https://github.com/settings/developers>.

1. OAuth Apps, then New OAuth App.
2. Homepage URL: `http://localhost:3000`
3. Authorization callback URL: `http://localhost:3000/auth/github/callback`
4. Register the application.
5. Copy the Client ID, then click Generate a new client secret. The secret is
   shown only once, so copy it immediately.
6. Put both values in `.env` as `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET`.

If you change `PORT` or `BASE_URL`, update the redirect URIs in both dashboards
to match. They must be identical to what the server sends.

## Checking that it works

Run the test suite:

```bash
npm test
```

The tests cover the crypto, session and cookie helpers, the user store, and
full Google and GitHub login flows against a mocked provider. They also check
state mismatches, open-redirect attempts and unconfigured providers.

With the server running, check the health endpoint:

```bash
curl http://localhost:3000/health
```

Once credentials are configured it reports which providers are enabled:

```json
{"status":"ok","uptimeSeconds":1,"providers":{"google":true,"github":true}}
```

## Endpoints

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/` | Minimal HTML page with login links and the current user. Placeholder for a real frontend. |
| `GET` | `/health` | Health check and provider configuration. |
| `GET` | `/auth/google` | Starts the Google login flow. |
| `GET` | `/auth/github` | Starts the GitHub login flow. |
| `GET` | `/auth/:provider/callback` | OAuth callback, called by the provider redirect. |
| `GET` | `/auth/me` | Signed-in user as JSON, or `401`. |
| `POST` | `/auth/logout` | Clears the session cookie (`204`). |

`/auth/me` returns:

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

Errors have a consistent shape:

```json
{ "error": { "code": "unauthorized", "message": "Not signed in." } }
```

## How a login works

1. `GET /auth/google` creates a random `state` and, for Google, a PKCE
   verifier. Both are stored in a signed HttpOnly cookie, and the browser is
   redirected to the provider.
2. The provider redirects back to `/auth/google/callback?code=...&state=...`.
3. The backend checks the state against the signed cookie, exchanges the code
   for an access token, fetches the profile and creates or updates the user.
4. A signed session cookie is set and the user is redirected to `/`, or to a
   validated `?redirect=/path` target.

## Data and sessions

- Users are stored in `data/users.json` and identified by
  `(provider, providerId)`. The same person signing in with Google and with
  GitHub gets two separate accounts by design. Linking accounts by email is a
  product decision, not a default.
- Session cookies are stateless HMAC-signed tokens with a 7 day expiry.
  Logging out clears the cookie, but a copied token stays valid until it
  expires. Use a server-side session store if you need instant revocation.
- Cookies get the `Secure` flag automatically when `BASE_URL` starts with
  `https://`.

## Building a frontend around it

The backend is layered so a frontend can be added without rewriting it. The
provider definitions, user store, session handling and router can each be
swapped independently.

The frontend-facing pieces are:

- `GET /auth/me` to read the current user
- `POST /auth/logout` to sign out
- Links or redirects to `/auth/google` and `/auth/github` to sign in

Where the frontend lives matters:

1. Same origin (recommended). Serve the built frontend from this server, or put
   both behind the same domain. Cookies and redirects work with no extra
   configuration.
2. Separate origin, for example a Vite dev server on `localhost:5173`. This
   needs CORS with credentials and cookies set to `SameSite=None; Secure`,
   which this backend does not do out of the box yet. Also note that the
   `?redirect=` parameter only accepts same-site paths.

The page served at `/` is intentionally minimal and is meant to be replaced by
your real frontend.

## Project layout

```
googlegithublogin/
  src/
    app.js              routes: index, health, me, logout
    config.js           environment configuration
    router.js           small method and path router
    server.js           entrypoint
    auth/session.js     signed session tokens
    lib/                crypto, cookies, HTTP helpers, signed payloads
    oauth/
      flow.js           start and callback handlers
      providers.js      Google and GitHub definitions, token exchange
      errors.js
    store/userStore.js  JSON file user store
  test/                 node:test suites
  .env.example
```

## Adding another provider

1. Add an entry to `providers` in `src/oauth/providers.js`: authorize URL,
   token URL, scope and a `fetchProfile` that returns a normalized profile.
2. Add its credentials in `readCredentials` in `src/config.js`.
3. Register the redirect URI `<BASE_URL>/auth/<id>/callback` with the provider.

The flow, session and user-store code stay unchanged.

## Production notes

- Serve over HTTPS and set `BASE_URL=https://your-domain`. Cookies then get the
  `Secure` flag.
- Set a strong, stable `SESSION_SECRET` and keep it out of version control.
- Add rate limiting in front of `/auth/*` if the server is public.
- Replace the JSON store with a database for concurrent use.
- Consider server-side sessions if logout must revoke tokens immediately.
