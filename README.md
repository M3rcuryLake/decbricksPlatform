# Decbricks Contributor Platform (`app.decbricks.com`)

A private, Postgres-first contributor workspace for **Decbricks** where vetted builders onboard, browse open builds, earn verified status, apply to project teams, access audited confidential client briefs, and receive project reviews.

Built with **Vite 8**, **React 19**, **React Router 7**, **TypeScript 5.9**, **Tailwind CSS v4**, **Astryx v0.7.35**, and **Supabase** (PostgreSQL 17, Row Level Security, Auth, Private Storage, and Deno v2 Edge Functions).

---

## Table of Contents

1. [Core Capabilities](#core-capabilities)
2. [Architecture & Tech Stack](#architecture--tech-stack)
3. [Roles, Account Lifecycle & Access Model](#roles-account-lifecycle--access-model)
4. [Directory Structure](#directory-structure)
5. [Database Schema, Migrations & RPCs](#database-schema-migrations--rpcs)
6. [Edge Functions](#edge-functions)
7. [Security Architecture](#security-architecture)
8. [Local Development Setup](#local-development-setup)
9. [Environment Variables](#environment-variables)
10. [Scripts & Verification Gates](#scripts--verification-gates)
11. [Testing](#testing)
12. [Design System & Theming](#design-system--theming)
13. [Production Deployment Checklist](#production-deployment-checklist)
14. [Documentation Index](#documentation-index)

---

## Core Capabilities

- **Authentication & Account Security:** Email/password or handle sign-in (with DB-backed multi-window rate limiting and optional Cloudflare Turnstile), GitHub and Google OAuth with manual account linking/unlinking, password recovery, and TOTP multi-factor authentication (AAL2 enforced at both Postgres RLS and Edge Functions).
- **Immediate Onboarding-to-Dashboard Flow:** Contributors complete onboarding (profile, skills, PDF resume, and 18+/legal/confidentiality consents) and immediately land on the dashboard to explore non-draft project summaries. Admin verification awards a **Verified** badge and unlocks project applications and the contributor directory.
- **Confidential Brief Vault:** Project briefs live in `public.project_briefs` with zero client grants and zero RLS policies, readable exclusively through the audited `get_project_brief()` RPC for assigned team members and active admins. Brief text is never included in emails, notifications, logs, or non-member responses.
- **Atomic Project Team Allocation:** Projects enforce `member_slots` (1–10, default 3; Leads and Executive PMs excluded) via row-level locking (`FOR UPDATE`) and trigger enforcement, preventing over-allocation under concurrent application approvals.
- **Opt-In Contributor Directory:** `search_directory()` applies consent checks and per-field `hidden_fields` masking before filtering/searching across name, handle, bio, university, year, and skills.
- **Private Audited Resumes:** PDF resumes (up to 5 MB) are stored in a private `resumes` bucket locked to `<uid>/resume.pdf`, verified server-side for `%PDF-` magic bytes, logged in `audit_log` on every view, and served via 60-second signed attachment download URLs.
- **Post-Project Reviews & Compliance:** Project Leads and Executive PMs submit 1–5 star reviews on completed projects; users can self-export their full data archive as JSON or permanently delete their account and resume while preserving anonymized `audit_log` entries.

---

## Architecture & Tech Stack

| Layer | Technology | Notes |
| --- | --- | --- |
| Frontend | Vite 8, React 19, React Router 7, TypeScript 5.9 | Lazy-loaded route chunks + vendor splitting (`react-vendor`, `supabase-vendor`, `astryx-vendor`) |
| UI & Styling | Astryx (`@astryxdesign/core` 0.7.35), Tailwind CSS v4 | Dark-first Cobalt Signal theme (`src/styles/theme.ts`), collapsible Discord-style sidebar, skeleton loaders, optimistic UI |
| Backend API | Supabase PostgREST (`rest/v1`) + 5 Deno v2 Edge Functions | Zero custom Express/Node server; all business invariants enforced in Postgres RLS/RPCs and Edge Functions |
| Auth | Supabase Auth (GoTrue) | Email/password (via `auth-sign-in`), GitHub OAuth, Google OAuth, TOTP MFA (AAL2) |
| Database | PostgreSQL 17 | RLS enabled on all 13 `public` tables, column-level `GRANT`s, zero `anon` privileges, `pg_trgm` search index |
| Storage | Supabase Storage (private `resumes` bucket) | 5 MB limit, `application/pdf`, exact `<uid>/resume.pdf` path policy, server-side `%PDF-` check |
| Email | Resend API (`send-email` Edge Function) | Title + portal link only; never includes brief text or raw notification payloads |
| Hosting | Vercel (SPA static hosting) + Supabase Cloud | Strict CSP, HSTS, `X-Frame-Options: DENY`, immutable asset caching in `vercel.json` |

---

## Roles, Account Lifecycle & Access Model

### Account Statuses (`public.account_status`)

| Status | Portal Access | Capabilities |
| --- | --- | --- |
| `onboarding` | `/onboarding`, `/status` | Fill profile, skills, upload PDF resume, grant required consents, call `submit_profile()` |
| `applied` | Dashboard (`/`, `/projects`, `/projects/:slug`, `/me`, `/settings`, `/help`) | Explore non-draft project summaries; cannot apply to projects, search directory, or read confidential briefs |
| `active` | Full portal (Verified badge) | Apply to open projects, search opt-in directory, access assigned project briefs, participate in teams |
| `rejected` | Dashboard + `/onboarding` | Can update profile and resubmit for admin approval |
| `suspended` | Blocked (`/status`) | Blocked by both UI guards and Postgres RLS / Edge Functions |

### Global & Project Roles

- **Global roles (`public.global_role`):** `contributor`, `lead`, `exec_pm`, `admin` (plus non-client-writable `is_finance_admin` flag on `profiles`).
- **Project roles (`public.project_role`):** `member`, `lead`, `exec_pm` (enforced unique index `one_lead_one_epm` per project).
- **Route guards (`src/components/guards/`):** `RequireSession`, `RequireActive`, `RequireStaff` (`admin` / `exec_pm`), `RequireAdmin` (`admin`). Frontend guards are UX only; all authorization is enforced server-side in PostgreSQL RLS, `security definer` RPCs, and Edge Functions.

---

## Directory Structure

```text
├── public/
│   ├── brand/                       # Decbricks SVG wordmarks (white / black)
│   ├── fonts/                       # FG Futurist, Google Sans, BDO Grotesk (.woff2)
│   ├── favicon*.png / favicon.ico   # Favicon suite + apple-touch-icon + android-chrome icons
│   ├── og-default.jpg               # 1200x630 Open Graph / Twitter Card banner
│   └── site.webmanifest             # Dark-themed web app manifest
├── src/
│   ├── main.tsx                     # App bootstrap (<Theme>, <LayerProvider>, <ErrorBoundary>)
│   ├── App.tsx                      # Lazy-loaded route tree, RouterLink, and access guards
│   ├── styles/
│   │   ├── index.css                # Tailwind v4 + Astryx CSS layers, @font-face, utilities
│   │   ├── theme.ts                 # Dark-first Cobalt Signal Astryx theme source
│   │   └── decbricks.*              # Compiled Astryx theme output (`npm run theme:build`)
│   ├── components/
│   │   ├── guards/                  # RequireSession, RequireActive, RequireStaff, RequireAdmin
│   │   ├── icons/                   # NavIcons (Simple Icons + UI icons), EmptyIcons
│   │   ├── layout/                  # Layout (AppShell + WorkspaceTopBar), Sidebar, PageTransition
│   │   └── ui/                      # BrandMark, ErrorBoundary, Skeletons, Turnstile, VerifiedBadge
│   ├── lib/                         # Supabase client, AuthProvider, validation, routing, sync helpers
│   └── pages/
│       ├── auth/                    # Login, Signup, Reset
│       ├── onboarding/              # Onboarding, Status
│       ├── workspace/               # Home, Projects, ProjectDetail, MyProjects
│       ├── community/               # Contributors, PublicProfile (/u/:handle), Notifications
│       ├── account/                 # Profile (/me), Settings, Help
│       └── admin/                   # AdminUsers, AdminProjects, AdminAudit
├── supabase/
│   ├── config.jsonc                 # Local Supabase stack config (OAuth, TOTP MFA, password policy)
│   ├── migrations/                  # 11 ordered SQL migrations (schema, grants, RLS, RPCs, hardening)
│   ├── functions/
│   │   ├── _shared/                 # Allowlisted CORS + security headers, AAL2 auth & rate-limit helpers
│   │   ├── auth-sign-in/            # Handle/email login with multi-window rate limit & Turnstile
│   │   ├── send-email/              # Project-scoped, audited notification emailer (Resend)
│   │   ├── sign-resume-url/         # Authorized, PDF-verified, audited 60s attachment download URLs
│   │   ├── export-my-data/          # Self-service JSON archive export
│   │   └── delete-my-account/       # Self-service account + resume deletion
│   └── seed.sql                     # Starter skills seed
├── tests/
│   ├── unit/                        # Vitest unit tests (33 tests)
│   ├── rls/                         # Vitest Postgres RLS, concurrency & security tests (80 tests, 12 personas)
│   └── e2e/                         # Playwright E2E, brief zero-leak, CLS & responsive tests (6 specs)
├── docs/                            # Build plan, design handoff, restore runbook, progress, third-party credits
├── SECURITY_AUDIT.md                # Full-stack security audit report, fixes, and owner decisions
├── PRODUCT.md                       # Product specification and operating constraints
├── vercel.json                      # Production CSP, HSTS, security headers, cache rules, SPA rewrite
├── vite.config.ts                   # Vite 8 build config, @/ alias, vendor chunk splitting
└── playwright.config.ts             # Playwright browser test config
```

---

## Database Schema, Migrations & RPCs

Migrations in `supabase/migrations/` execute in timestamp order:

| Migration | Purpose |
| --- | --- |
| `20261222120000_core_tables.sql` | Enums, `profiles`, `consents`, `notifications`, `audit_log`, auth triggers, `is_active()`, `is_admin()`, column grants, RLS |
| `20261224120000_skills_resumes.sql` | `skills`, `profile_skills`, `resumes`, private `resumes` bucket, `add_skill()`, `can_view_resume()` |
| `20261224130000_submit_approve.sql` | `submit_profile()`, `admin_set_status()`, `admin_set_role()` |
| `20261225120000_m1_reconcile.sql` | Rename `student` -> `contributor`, `is_finance_admin`, `pg_trgm`, 5 MB resume limit, `rate_limits` + `private.rate_limit_hit()`, status reasons |
| `20261225120500_rate_limit_rpc.sql` | `service_role`-only `public.rate_limit_hit()` wrapper |
| `20261225130000_directory.sql` | `search_directory()` with consent & `hidden_fields` masking before filtering |
| `20261225140000_projects.sql` | `projects`, zero-grant `project_briefs`, `project_members`, slot triggers, `create_project()`, `get_project_brief()`, `save_project_brief()`, `list_project_team()` |
| `20261225150000_applications.sql` | `applications`, extended `can_view_resume()` for project staff, atomic `decide_application()`, `list_project_applicants()` |
| `20261225160000_reviews.sql` | `reviews` table and completed-project staff RLS |
| `20261225170000_unverified_dashboard_access.sql` | `can_browse_portal()` for post-onboarding dashboard/project summary browsing |
| `20261225180000_security_hardening.sql` | `rate_limit_hit_detail()` returning `(allowed, retry_after)` + exact `<uid>/resume.pdf` storage policies |

All 22 `security definer` functions pin `set search_path = ''`, and the `anon` role has zero grants across the `public` schema.

---

## Edge Functions

All Edge Functions validate JSON payloads with strict **Zod** schemas, enforce an explicit **CORS origin allowlist** (`APP_URL` / `ALLOWED_ORIGINS`), return security headers (`X-Content-Type-Options: nosniff`, `Cache-Control: no-store`, `Referrer-Policy: no-referrer`, `Content-Security-Policy: default-src 'none'; frame-ancestors 'none'`), and enforce DB-backed rate limits returning `429` with `Retry-After`.

| Function | Method | Auth / MFA | Rate Limits | Responsibility |
| --- | --- | --- | --- | --- |
| `auth-sign-in` | `POST` | Public (+ optional Turnstile) | 20/15m IP, 5/15m IP+acct, 10/15m acct, 20/60m acct lockout | Handle/email lookup + password sign-in with uniform 401 errors |
| `send-email` | `POST` | Bearer JWT + AAL2 + Admin or project-scoped Lead/EPM | 30/60s user, 60/60s IP | Sends Resend notification email (title + link only) and marks `emailed_at` |
| `sign-resume-url` | `POST` | Bearer JWT + AAL2 + Owner or `can_view_resume()` | 30/5m user, 60/5m IP | Validates `%PDF-` magic bytes & size <= 5 MB, writes `resume.read` audit row, returns 60s attachment URL |
| `export-my-data` | `GET` / `POST` | Bearer JWT + AAL2 | 5/60m user, 10/60m IP | Exports caller's profile, skills, consents, resume metadata, notifications, applications, memberships, reviews |
| `delete-my-account` | `POST` | Bearer JWT + AAL2 + `confirm: "DELETE"` | 5/60m user, 10/60m IP | Deletes caller's resume object and Auth user while preserving `audit_log` rows (`actor_id = NULL`) |

---

## Security Architecture

See [SECURITY_AUDIT.md](SECURITY_AUDIT.md) for the complete 7-category audit matrix and remediation record. Key controls:

- **Zero secrets in client bundle:** Only `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, and `VITE_TURNSTILE_SITE_KEY` are read by Vite.
- **Database-layer isolation:** `project_briefs` has zero client grants and zero RLS policies; `profiles` column grants block client mutation of `global_role`, `status`, `is_finance_admin`, and `github_verified`; `rate_limits` is `service_role`-only.
- **MFA AAL2 parity:** Users with a verified TOTP factor must present an `aal2` JWT across both Postgres RLS (`is_active()`, `can_browse_portal()`) and all authenticated Edge Functions (`_shared/auth.ts`).
- **Host headers (`vercel.json`):** Strict `Content-Security-Policy` (including `frame-ancestors 'none'`), `Strict-Transport-Security` (`max-age=63072000; includeSubDomains; preload`), `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, and `Permissions-Policy`.
- **Zero dependency vulnerabilities:** `npm audit` reports 0 vulnerabilities across production and development dependencies.

---

## Local Development Setup

### Prerequisites

- **Node.js `>= 22.13.0`** (required by Astryx CLI and native TypeScript seed execution; e.g. `nvm use 22`)
- **Docker** (required for local Supabase Postgres, Auth, Storage, Studio, Mailpit, and Edge Runtime)

### Quick Start

```bash
# 1. Install dependencies
npm install

# 2. Start local Supabase stack (API :54321, DB :54322, Studio :54323, Mailpit :54324)
npx -y supabase@3.6.0 start

# 3. Configure local env files from template & local Supabase keys
cp .env.example .env.local
npx -y supabase@3.6.0 status -o env
# Copy API_URL -> VITE_SUPABASE_URL and PUBLISHABLE_KEY -> VITE_SUPABASE_PUBLISHABLE_KEY in .env.local
# For RLS tests & seed:dev, also save local keys in .env.test (gitignored)

# 4. Apply all migrations and starter skills seed
npx -y supabase@3.6.0 db reset

# 5. Seed the 12 local test personas (local dev only)
npm run seed:dev

# 6. Start Vite dev server at http://localhost:5173
npm run dev
```

### Seeded Local Test Personas (`npm run seed:dev`)

All seeded accounts use password `test-password-123` (local Supabase only — never used in production):

| Email | Role | Status | Notes |
| --- | --- | --- | --- |
| `admin@example.test` | `admin` | `active` | Full admin access (`/admin/users`, `/admin/projects`, `/admin/audit`) |
| `epm@example.test` | `exec_pm` | `active` | Project staff (`/admin/projects`) |
| `lead@example.test` | `lead` | `active` | Project lead |
| `active@example.test` | `contributor` | `active` | Verified contributor, listed in directory |
| `applied@example.test` | `contributor` | `applied` | Post-onboarding, awaiting verification |
| `onboarding@example.test` | `contributor` | `onboarding` | Incomplete onboarding |
| `suspended@example.test` | `contributor` | `suspended` | Blocked at `/status` and RLS |

Additional personas (`unlisted`, `applicant`, `member`, `other_epm`, `finance`) are seeded with `@example.test` for RLS and workflow testing.

---

## Environment Variables

See [.env.example](.env.example). Never commit `.env`, `.env.local`, `.env.test`, or `supabase/.env.local`.

### Client-Side (`PUBLIC` — bundled into Vite JS)

| Variable | Required | Description |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | Yes | Supabase project API URL (`http://127.0.0.1:54321` locally) |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Yes | Supabase publishable / anon key |
| `VITE_TURNSTILE_SITE_KEY` | Prod | Cloudflare Turnstile public site key (empty disables widget locally) |

### Backend-Only (NEVER prefix with `VITE_`)

| Variable | Where Used | Description |
| --- | --- | --- |
| `SUPABASE_SECRET_KEY` | RLS tests / seed | Local/server service-role secret key |
| `RESEND_API_KEY` | `send-email` | Resend API key (when unset, `send-email` logs and skips sending) |
| `FROM_EMAIL` | `send-email` | Verified sender address (e.g. `noreply@app.decbricks.com`) |
| `APP_URL` | `send-email`, `_shared/cors.ts` | Canonical portal origin (`https://app.decbricks.com` in prod) |
| `ALLOWED_ORIGINS` | `_shared/cors.ts` | Comma-separated CORS origin allowlist for Edge Functions |
| `TURNSTILE_SECRET_KEY` | `auth-sign-in` | Cloudflare Turnstile server verification secret |
| `SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID` / `_SECRET` | Supabase Auth | Google OAuth client credentials |
| `SUPABASE_AUTH_EXTERNAL_GITHUB_CLIENT_ID` / `_SECRET` | Supabase Auth | GitHub OAuth client credentials |

---

## Scripts & Verification Gates

| Command | Description |
| --- | --- |
| `npm run dev` | Start Vite dev server (`http://localhost:5173`) |
| `npm run build` | Type-check (`tsc -b`) and build production bundle to `dist/` |
| `npm run preview` | Preview built `dist/` bundle locally |
| `npm run typecheck` | Run strict TypeScript check (`tsc -b`) |
| `npm run lint` | Run ESLint across the repository |
| `npm run theme:build` | Compile `src/styles/theme.ts` into `src/styles/decbricks.*` via Astryx |
| `npm run test:unit` | Run Vitest unit test suite (`tests/unit`) |
| `npm run test:rls` | Run Postgres RLS, concurrency, and security suite (`tests/rls`; requires local Supabase) |
| `npm run test:e2e` | Run Playwright browser E2E suite (`tests/e2e`; requires `npm run build` + local Supabase) |
| `npm run seed:dev` | Seed local Supabase with the 12 development personas |
| `npm run verify` | Full UI/build gate: `typecheck` + `lint` + `test:unit` + `build` + `astryx doctor --built dist` |

---

## Testing

- **Unit tests (`tests/unit/`, 33 tests):** Onboarding validation & PDF magic-byte parser, admin state transitions, status routing, safe redirect sanitization, and notification sync.
- **Postgres RLS & security tests (`tests/rls/`, 80 tests across 10 files):** Exercises all 12 personas against live Postgres 17 covering column grant escalation blocks, `project_briefs` zero-grant isolation, directory `hidden_fields` masking + 500-profile search benchmark (~5–7 ms), concurrent `Promise.all` application acceptance under `member_slots`, `rate_limit_hit_detail()` isolation + `retry_after`, and exact `<uid>/resume.pdf` storage path enforcement.
- **Playwright E2E tests (`tests/e2e/`, 6 specs):** Onboarding flow, contributor directory filtering, project brief zero-leak network/DOM assertions, application workflow, optimistic UI feedback, skeleton states, CLS `< 0.05`, and zero horizontal overflow across `375px`, `768px`, and `1440px` viewports.

Run the complete local gate before any PR or release:

```bash
npx -y supabase@3.6.0 db reset && npm run test:rls && npm run verify && npm run test:e2e
```

---

## Design System & Theming

- Built strictly on **Astryx v0.7.35** (`@astryxdesign/core`) with Tailwind CSS v4 utilities backed by design tokens.
- Theme source lives in `src/styles/theme.ts` (dark-first **Cobalt Signal** palette, 4-step dark luminance ladder, `FG Futurist` headings, `Google Sans` body). Rebuild compiled theme assets after editing `theme.ts`:
  ```bash
  npm run theme:build
  ```
- Every production build is validated with `npm run astryx -- doctor --built dist` (must pass with `0` failures and `0` warnings).

---

## Production Deployment Checklist

1. **Supabase Cloud:**
   - Push all migrations (`supabase db push`) and deploy all 5 Edge Functions (`supabase functions deploy`).
   - Mirror production Auth settings from `supabase/config.jsonc`: `site_url = https://app.decbricks.com`, exact redirect URL allowlist, `minimum_password_length = 8`, `password_requirements = letters_digits`, `secure_password_change = true`, `max_frequency = 60s`, TOTP MFA enabled, manual linking enabled, and Cloudflare Turnstile captcha enabled.
   - Configure Edge Function secrets: `APP_URL=https://app.decbricks.com`, `ALLOWED_ORIGINS=https://app.decbricks.com`, `RESEND_API_KEY` (rotated), `FROM_EMAIL`, `TURNSTILE_SECRET_KEY`.
   - Register production OAuth callback URLs (`https://<project-ref>.supabase.co/auth/v1/callback`) in Google Cloud Console and GitHub OAuth Apps.
2. **Vercel (`app.decbricks.com`):**
   - Set only `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, and `VITE_TURNSTILE_SITE_KEY`.
   - Confirm `vercel.json` headers (`CSP`, `HSTS`, `X-Frame-Options`, `X-Content-Type-Options`) are active on live responses.
3. **Compliance & Operations:**
   - Confirm commercial web license for `FG Futurist` display font before public launch (see `docs/THIRD_PARTY.md`).
   - Review backup and restore procedures in `docs/RESTORE.md`.

---

## Documentation Index

- [SECURITY_AUDIT.md](SECURITY_AUDIT.md) — Full-stack security audit report, remediation status, and owner risk decisions
- [PRODUCT.md](PRODUCT.md) — Product scope, user roles, capabilities, and operating constraints
- [docs/build-plan.md](docs/build-plan.md) — Milestone build plan and acceptance criteria
- [docs/PROGRESS.md](docs/PROGRESS.md) — Milestone delivery log and verification evidence
- [docs/DESIGN_HANDOFF.md](docs/DESIGN_HANDOFF.md) — Visual design system and screen specifications
- [docs/RESTORE.md](docs/RESTORE.md) — Database backup and restore runbook
- [docs/THIRD_PARTY.md](docs/THIRD_PARTY.md) — Third-party assets, fonts, icons, and licenses
