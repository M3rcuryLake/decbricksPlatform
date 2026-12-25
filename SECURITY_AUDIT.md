# Security Audit — Decbricks Contributor Platform

Date: 2026-12-25  
Scope: Full-stack security audit (Vite + React + React Router + TypeScript frontend; Supabase backend API, Auth, Storage, PostgreSQL RLS/RPCs, Deno Edge Functions, Vercel host config).

---

## Detected Stack

| Layer | Detected Implementation | Evidence |
| --- | --- | --- |
| Frontend | Vite 8 + React 19 + React Router 7 + TypeScript 5.9 (static SPA) | `package.json:25-54`, `vite.config.ts:1-26` |
| Backend API | Supabase PostgREST Data API (`rest/v1`) + 5 Deno v2 Supabase Edge Functions (`auth-sign-in`, `send-email`, `sign-resume-url`, `export-my-data`, `delete-my-account`) | `supabase/config.jsonc:11-28,452-463`, `supabase/functions/*/index.ts` |
| ORM / Query Builder | `@supabase/supabase-js` v2.120.1 (PostgREST builder + typed PL/pgSQL `security definer` RPCs; no Prisma/Drizzle) | `src/lib/supabase.ts:1-12`, `supabase/migrations/*.sql` |
| Auth Method | Supabase Auth (GoTrue): Email/Password (proxied via `auth-sign-in`), GitHub OAuth, Google OAuth, TOTP MFA (AAL2) | `supabase/config.jsonc:199-410`, `src/pages/auth/Login.tsx:82-145` |
| Session / Token Storage | Browser `window.localStorage` (`sb-<host>-auth-token`) storing JWT `access_token` (1h) + rotating `refresh_token` (`reuse_interval: 10s`), sent via `Authorization: Bearer <jwt>`; OAuth/recovery defaults to `implicit` flow | `src/lib/supabase.ts:12`, `supabase/config.jsonc:220-226` |
| Database | PostgreSQL 17 with RLS enabled on all 13 `public` tables, column-level `GRANT`s, zero `anon` privileges, private Storage bucket (`resumes`) | `supabase/migrations/*.sql`, `supabase/config.jsonc:44-45` |
| Host | Vercel static SPA hosting (`app.decbricks.com`, `vercel.json`) + Supabase Cloud backend | `vercel.json:1-35`, `index.html:18` |

---

## Audit Findings

| Item | Status | Evidence file:line | Severity |
| --- | --- | --- | --- |
| 1.1 `VITE_*` & frontend bundle secret leak check | PASS | `src/lib/supabase.ts:3-4`, `src/components/ui/Turnstile.tsx:20`, `dist/` (only `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_TURNSTILE_SITE_KEY`) | Info |
| 1.2 `.env.example` public/backend labeling | FIXED | `.env.example:1-16` (`VITE_*` vars marked `PUBLIC`; backend-only vars including `ALLOWED_ORIGINS` and `SUPABASE_AUTH_EXTERNAL_*` documented) | Low |
| 1.3 Live `RESEND_API_KEY` exposed in chat transcript (gitignored locally) | FAIL (Ask to rotate) | `supabase/.env.local:1`, `mcp_config.json`, `opencode.json` (gitignored, not in `dist/`, but value `re_2pm5igxf_...` shared in chat logs — must be rotated) | **High** |
| 2.1 Password hashing uses bcrypt (cost 10) via GoTrue instead of Argon2id | FAIL (Ask before auth migration) | `supabase/config.jsonc:199-290` (Supabase Auth GoTrue uses bcrypt with unique salt & constant-time compare; Argon2id requires replacing GoTrue password auth) | **High** |
| 2.2 Weak backend password policy & unauthenticated password change | FIXED | `supabase/config.jsonc:229-232,263-268` (hardened to `minimum_password_length: 8`, `password_requirements: "letters_digits"`, `secure_password_change: true`, `max_frequency: "60s"`) | **High** |
| 2.3 Password reset token hashing, single-use, expiry | PASS | `supabase/config.jsonc:272` (`otp_expiry: 3600`, GoTrue hashed single-use recovery tokens), `src/pages/auth/Reset.tsx:72-80` | Info |
| 3.1 IDOR / cross-project authz bypass in `send-email` | FIXED | `supabase/functions/send-email/index.ts:173-194` (enforces `isAdmin` or `lead`/`exec_pm` membership on `notification.payload.project_id`) | **High** |
| 3.2 Pre-authorization notification existence/state oracle in `send-email` | FIXED | `supabase/functions/send-email/index.ts:137-198` (verifies caller active status + baseline role before reading `notifications`, and enforces authz before checking `emailed_at`) | **High** |
| 3.3 MFA AAL2 enforcement bypass on Edge Functions | FIXED | `supabase/functions/_shared/auth.ts:39-77` (shared `authenticateRequest` rejects `aal1` JWTs with `403 mfa_required` whenever user has a verified MFA factor across all 4 authenticated Edge Functions) | **High** |
| 3.4 PostgreSQL RLS & column-level grants across all 13 `public` tables | PASS | `supabase/migrations/20261222120000_core_tables.sql:165-235` through `20261225170000_unverified_dashboard_access.sql:1-83` (0 `anon` grants; `project_briefs` zero client grants; 78/78 RLS tests pass) | Info |
| 3.5 `resumes` table RLS allows suspended users to mutate metadata rows | WARN | `supabase/migrations/20261224120000_skills_resumes.sql:155-169` (missing `status <> 'suspended'` check unlike `storage.objects`) | Medium |
| 3.6 `storage.objects` allows arbitrary filenames under `<uid>/...` | FIXED | `supabase/migrations/20261225180000_security_hardening.sql:65-110` (tightened to exact `<uid>/resume.pdf`; verified in `tests/rls/security_hardening.test.ts`) | Medium |
| 4.1 Raw/interpolated SQL injection check | PASS | `supabase/migrations/*.sql` (zero `EXECUTE` dynamic SQL; all 22 `security definer` functions pin `set search_path = ''`; PostgREST SDK parameterized) | Info |
| 4.2 Unescaped `ILIKE` wildcards in `search_directory()` | WARN | `supabase/migrations/20261225130000_directory.sql:109,125-134` (`%`/`_` in `p_q` and `p_university` unescaped) | Medium |
| 4.3 DB role least-privilege | PASS | Postgres roles (`authenticator` -> `anon`/`authenticated`; neither superuser nor `BYPASSRLS`; `anon` has 0 grants) | Info |
| 5.1 `auth-sign-in` missing per-IP limit, per-account lockout/backoff, `Retry-After`, and trusts spoofable `X-Forwarded-For` | FIXED | `supabase/functions/_shared/auth.ts:7-23,83-116`, `supabase/functions/auth-sign-in/index.ts:59-72`, `supabase/migrations/20261225180000_security_hardening.sql:5-63`, `src/pages/auth/Login.tsx:130` (trusted proxy IP order, 4 windows incl. 1h account lockout, `429` + `Retry-After`, dev-only fallback) | **High** |
| 5.2 Missing backend rate limits on `send-email`, `sign-resume-url`, `export-my-data`, `delete-my-account` | FIXED | `supabase/functions/{send-email,sign-resume-url,export-my-data,delete-my-account}/index.ts` (per-user + per-IP DB rate limits returning `429` + `Retry-After`) | **High** |
| 5.3 GoTrue email send frequency too permissive (`1s`) | FIXED | `supabase/config.jsonc:268` (`auth.email.max_frequency` raised to `"60s"`) | Medium |
| 6.1 Session tokens stored in `localStorage` instead of `HttpOnly`/`Secure`/`SameSite` cookies | FAIL (Ask before session model change) | `src/lib/supabase.ts:12` (`@supabase/supabase-js` default `localStorage` persistence; moving to `HttpOnly` cookies requires a BFF/auth proxy + CSRF tokens) | **High** |
| 6.2 OAuth / password recovery defaults to `implicit` flow instead of PKCE | FAIL (Ask before auth model change) | `src/lib/supabase.ts:12` (`flowType` omitted, defaults to `'implicit'` in `@supabase/auth-js`) | **High** |
| 6.3 Wildcard CORS `Access-Control-Allow-Origin: *` on all Edge Functions | FIXED | `supabase/functions/_shared/cors.ts:1-86` (explicit allowlist from `APP_URL`/`ALLOWED_ORIGINS`, `403` on disallowed preflight, `Vary: Origin`) | **High** |
| 6.4 Refresh token rotation & logout/password-reset session invalidation | PASS | `supabase/config.jsonc:220-226`, `src/lib/auth.tsx:51-53`, `src/pages/auth/Reset.tsx:80` | Info |
| 7.1 Missing `Content-Security-Policy` (`frame-ancestors 'none'`) & HSTS headers | FIXED | `vercel.json:11-15`, `supabase/functions/_shared/cors.ts:44-49` (added HSTS + strict CSP with `frame-ancestors 'none'` on Vercel and API security headers on Edge Functions) | **High** |
| 7.2 Missing Zod runtime input validation on Edge Function APIs | FIXED | `supabase/functions/{auth-sign-in,send-email,sign-resume-url,delete-my-account}/index.ts` (strict Zod `.strict()` schemas on all JSON bodies) | **High** |
| 7.3 Missing server-side PDF magic-byte validation & download attachment header | FIXED | `supabase/functions/sign-resume-url/index.ts:95-128`, `supabase/migrations/20261225180000_security_hardening.sql:65-110` (canonical path, server `%PDF-` magic-byte + 5 MB check, `{ download: 'resume.pdf' }` attachment disposition) | **High** |
| 7.4 XSS / `dangerouslySetInnerHTML` & URL injection | PASS | `src/` (0 `dangerouslySetInnerHTML`/`innerHTML`/`eval`; DB regex enforces `https://*.linkedin.com/` and `https://*.github.com/`) | Info |
| 7.5 Open redirects | PASS | `src/lib/safeRedirect.ts:1-13`, `src/pages/auth/Login.tsx:73,86`, `tests/unit/safe-redirect.test.ts` | Info |
| 7.6 Dependency CVEs (`npm audit`) | FIXED | `package.json:55-57`, `package-lock.json` (`overrides.domutils: "^4.1.2"` -> `npm audit` reports `0` vulnerabilities across both prod and dev dependencies) | **High** (Dev) |

---

## Exposed Secrets Requiring Rotation (Action Required — Stopped to Ask)

- **`RESEND_API_KEY`** (`re_2pm5igxf_...`): Not committed to git and not present in `dist/`, but was pasted in plaintext in prior chat messages and stored in local gitignored files (`supabase/.env.local`, `mcp_config.json`, `opencode.json`, `~/.gemini/config/mcp_config.json`). Rotate in the Resend dashboard and update local configs + Supabase Edge Function secrets.

## Changes Requiring User Approval Before Proceeding (Stopped to Ask)

1. **Key rotation:** Rotating `RESEND_API_KEY` (and verifying Google/GitHub OAuth secrets in production).
2. **Password hashing migration (Item 2.1):** Supabase Auth (GoTrue) uses bcrypt (cost 10). Moving to Argon2id requires replacing Supabase GoTrue password auth with a custom backend/auth service and migrating existing password hashes on login.
3. **Auth & session storage model change (Items 6.1 & 6.2):** Moving JWT/refresh tokens out of `localStorage` into `HttpOnly; Secure; SameSite=Lax` cookies (plus CSRF protection) requires adding a same-origin BFF/server proxy in front of Supabase, and switching `createClient` to `flowType: 'pkce'` changes OAuth/recovery callback handling.

---

## High-Severity Remediation Plan (Applied Immediately)

All non-breaking Critical/High fixes that do not rotate keys, migrate password hashes, or alter the auth/session model:
1. **Item 2.2:** Harden `supabase/config.jsonc` (`minimum_password_length: 8`, `password_requirements: "letters_digits"`, `secure_password_change: true`, `max_frequency: "60s"`).
2. **Items 3.1, 3.2, 3.3:** Add shared `_shared/auth.ts` with verified MFA AAL2 enforcement; fix `send-email` pre-authz oracle and enforce project-scoped staff authorization on `notification.payload.project_id`.
3. **Items 5.1, 5.2:** Add `private.rate_limit_hit_detail()` + `public.rate_limit_hit_detail()` returning `(allowed, retry_after)`; harden client IP extraction against `X-Forwarded-For` spoofing; enforce per-IP + per-account + progressive lockout limits with `429` + `Retry-After` on `auth-sign-in` and per-user/IP limits on all other Edge Functions; gate `Login.tsx` direct fallback to `import.meta.env.DEV`.
4. **Item 6.3:** Replace wildcard CORS `*` in `_shared/cors.ts` with an explicit origin allowlist (`ALLOWED_ORIGINS` / `APP_URL`) + `Vary: Origin` and API security headers.
5. **Item 7.1:** Add strict `Content-Security-Policy` (including `frame-ancestors 'none'`) and `Strict-Transport-Security` (HSTS) to `vercel.json`.
6. **Item 7.2:** Add Zod runtime input schemas to all Edge Functions.
7. **Item 7.3:** Tighten `storage.objects` `resumes` policies to exact `<uid>/resume.pdf`, validate `%PDF-` magic bytes + 5 MB size server-side in `sign-resume-url`, and force `Content-Disposition: attachment` via `{ download: 'resume.pdf' }`.
8. **Item 7.6 & 1.2:** Resolve dev-only `domutils` CVEs via `package.json` `overrides` (`domutils: "^4.1.2"`), and update `.env.example` marking all `VITE_*` variables `PUBLIC`.
