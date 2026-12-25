# Decbricks Contributor Platform (`app.decbricks.com`) — Master Build Plan

**Status Baseline:** 25 December 2026 · **Source of Truth** reconciling [DecbricksContributorPlatformBuild.md](./DecbricksContributorPlatformBuild.md), [DESIGN_HANDOFF.md](./DESIGN_HANDOFF.md), and the live repository.

---

## 1. Current Progress Dashboard

This project is **already underway** on **Vite 8 + React 19 + React Router 7 + Supabase + Tailwind v4 + Astryx**. Do not restart from a greenfield scaffold.

| Phase / Milestone | Status | Done | Key Completed Work | Remaining / Blockers |
| --- | --- | --- | --- | --- |
| **Phase 0: Foundation & Design Base** | In Progress | **~65%** | Vite/React/TS/Tailwind v4 app, local Supabase, GitHub Actions CI, 11-persona RLS harness (`tests/rls/setup.ts`), Astryx + agent skills installed, 4 brand fonts + 2 SVG wordmarks copied into `public/` | Remove legacy Node OAuth backend; fix CI to always run unit tests; install `zod`, `clsx`, `tailwind-merge`, `@playwright/test`; pin exact Astryx versions; wire Astryx CSS layers + dark-first `src/theme.ts` + `design.md` |
| **Milestone 1: Access, Onboarding & Profiles** | In Progress | **~65%** | 3 SQL migrations (`profiles`, `consents`, `notifications`, `audit_log`, `skills`, `profile_skills`, `resumes`, `submit_profile`, `admin_set_status`, `admin_set_role`), 49 RLS tests, 16 unit tests, `/login`, `/signup`, `/reset`, `/onboarding`, `/status`, `/`, `/me`, `/help`, `/admin/users`, `send-email` Edge Function scaffold | Fix 7 confirmed bugs in existing M1 code (see §1.2); schema reconciliation (`contributor` role rename, `is_finance_admin`, `pg_trgm`, 5 MB resume limit, `rate_limits`); handle/username sign-in; `/settings` (identity linking, TOTP 2FA, JSON export, account deletion); restyle all screens in Astryx + dark-first design system; M1 Playwright E2E |
| **Milestone 2: Contributor Directory** | Not Started | **0%** | — | `search_directory()` RPC + negative-leak & 500-profile <1s perf tests; `/contributors` directory; `/u/:handle` profile |
| **Milestone 3: Projects & Protected Briefs** | Not Started | **0%** | Enums `project_role`, `project_status` created in M1 migration | `projects`, `project_briefs`, `project_members` + `enforce_member_slots` trigger + `get_project_brief()` audit RPC; `/admin/projects`, `/admin/audit`, `/projects` masonry, `/projects/:slug`, `/my-projects`; **mandatory security gate sign-off** |
| **Milestone 4: Applications & Notifications** | Early Scaffold | **~10%** | `application_status` enum, `notifications` table, `send-email` scaffold | `applications` table + `decide_application()` atomic RPC + concurrency test; extend `can_view_resume()` to Lead/EPM + `sign-resume-url` Edge Function; `/notifications` inbox + email dispatch |
| **Milestone 5: Reviews & Payouts** | Not Started / Blocked | **0%** | — | `reviews` table + UI; **Payouts blocked on business provider choice** |
| **Milestone 6: Post-v1** | Deferred | **0%** | — | Activity graph; in-app chat (only if Discord stops being enough) |
| **Production Launch Gate** | Not Started | **0%** | — | Staging/Prod Supabase (`ap-south-1`), OAuth prod creds, Resend SPF/DKIM + custom SMTP, Vercel + `app.decbricks.com` DNS, legal review, font web license verification, `docs/RESTORE.md` restore drill, `/ponytail-debt` |

```mermaid
flowchart LR
    P0["Phase 0B: Cleanup & Astryx Theme<br/>(0.5–0.8)"] --> M1["Milestone 1: Fix Bugs & Complete<br/>(1.11–1.17)"]
    M1 --> M2["Milestone 2: Directory<br/>(2.1–2.3)"]
    M2 --> M3["Milestone 3: Projects & Briefs<br/>(3.1–3.4 Security Gate)"]
    M3 --> M4["Milestone 4: Applications & Notifs<br/>(4.1–4.3)"]
    M4 --> M5["Milestone 5: Reviews & Payouts<br/>(5.1–5.2)"]
    M5 --> LG["Launch Gate & Production<br/>(§10)"]
```

### 1.1 Verified Existing Deliverables

- **Database migrations (`supabase/migrations/`):**
  - `20261222120000_core_tables.sql` — 5 enums, `profiles`, `consents`, `notifications`, `audit_log`, `handle_new_user()`, `handle_profile_update()` (locks handle once `applied`/`active`/`suspended`, un-verifies GitHub URL on edit), `is_active()` (includes MFA `aal2` enforcement), `is_admin()`, RLS policies, column-level `GRANT`s.
  - `20261224120000_skills_resumes.sql` — `skills`, `profile_skills`, `resumes`, private `resumes` storage bucket, `add_skill()`, `can_view_resume()` (admin-only stub), storage & table RLS.
  - `20261224130000_submit_approve.sql` — `submit_profile()` (verifies GitHub from `auth.identities`, checks required fields/skills/resume/consents, transitions `onboarding`/`rejected` → `applied`, notifies active admins), `admin_set_status()`, `admin_set_role()`.
  - `supabase/seed.sql` — 15 starter skills.
- **Edge Functions (`supabase/functions/`):**
  - `send-email/index.ts` — Resend notification dispatcher scaffold (contains bug #1 below).
- **Frontend (`src/`):**
  - Core libs: `src/lib/supabase.ts`, `auth.tsx`, `authErrors.ts`, `statusRouting.ts`, `onboardingValidation.ts`, `legal.ts`.
  - Components: `src/components/guards.tsx`, `RequireAdmin.tsx`, `Turnstile.tsx`, `Layout.tsx`, `Sidebar.tsx`.
  - Routes (`src/App.tsx`): `/login`, `/signup`, `/reset`, `/onboarding`, `/status`, `/`, `/me`, `/help`, `/admin/users`.
- **Tests & CI:**
  - 16 passing unit tests (`tests/unit/onboarding-validation.test.ts`, `admin-access.test.ts`, `status-routing.test.ts`).
  - 49 RLS test cases (`tests/rls/core_tables.test.ts`, `skills_resumes.test.ts`, `submit_approve.test.ts`) + 11-persona harness (`tests/rls/setup.ts`, `seed.ts`).
  - `.github/workflows/ci.yml` — runs typecheck, lint, build, and conditional local Supabase RLS tests.
- **Brand assets & agent tooling:**
  - Fonts persisted in `public/fonts/`: `FG_FuturistTRIAL-Medium.woff2`, `FG_FuturistTRIAL-Regular.woff2`, `GoogleSans-Latin.woff2`, `BDOGrotesk-VF.woff2`.
  - Wordmarks persisted in `public/brand/`: `decbricks-wordmark-white.svg` (dark UI), `decbricks-wordmark-black.svg` (light UI / emails).
  - Skills installed in `.agents/skills/`: `astryx-project`, `hallmark`, `unslop`, `ponytail*`, `caveman*`, `react-bits`, `hairline*`.

### 1.2 Confirmed Bugs & Gaps in Existing Code (Fix Before Milestone 2)

1. **`send-email` sends to a UUID instead of an email (`supabase/functions/send-email/index.ts:183`):** passes `to: [notification.user_id]` placeholder; must resolve email via `supabase.auth.admin.getUserById(notification.user_id)`. Also, `AdminUsers.tsx` never invokes `send-email` with the `notification_id` returned by `admin_set_status()`.
2. **`AdminUsers.tsx` route & modal bugs (`src/routes/AdminUsers.tsx`, `src/App.tsx`):**
   - `/admin/users` is not wrapped in `<RequireAdmin />` in `App.tsx`; component calls `navigate('/status')` during render.
   - Confirmation modal interpolates literal `<strong>...</strong>` tags as plain text.
   - Status `<select>` uses uncontrolled `defaultValue` and lists invalid transitions (`onboarding`, `applied`) that fail `BAD_TRANSITION` without resetting the control.
   - No button to view an applicant's resume during approval review.
3. **`Layout.tsx` + `Sidebar.tsx` overlap bug:** `Sidebar` is `fixed inset-y-0 left-0 w-[260px]` while `<main>` in `Layout.tsx` has no left offset (`pl-[260px]`), overlapping content; no mobile drawer.
4. **`Profile.tsx` broken edit flow:** "Edit profile" links to `/onboarding`, which immediately redirects `active` users back to `/`. Active users cannot edit their profile, skills, resume, `hidden_fields`, or `directory_visible`.
5. **`Onboarding.tsx` validation & consent gaps:**
   - Resume check inspects client MIME `file.type` only; must also read and verify the `%PDF-` magic header bytes and allow up to **5 MB** (currently 1.5 MB).
   - Optional `directory` consent checkbox does not sync `profiles.directory_visible`.
   - `src/lib/legal.ts` leaves `termsUrl` and `privacyUrl` blank instead of pointing to `https://decbricks.com/terms` and `https://decbricks.com/privacy`.
6. **CI & lint gaps:**
   - `.github/workflows/ci.yml` skips `npm test` unless `supabase/` or `tests/` changed — unit tests (`tests/unit/`) must run on **every** push/PR.
   - ESLint warns on `src/lib/auth.tsx:101` (`react-refresh/only-export-components`).
7. **Design system & Astryx not wired:**
   - `src/index.css` and `src/main.tsx` do not import Astryx layers or `<Theme>`; existing screens use raw `<div>` and temporary light `src/styles/tokens.css`.
   - Astryx packages use `^0.7.35` instead of exact pinned `0.7.35`; `zod`, `clsx`, `tailwind-merge`, `@playwright/test` are not installed.

---

## 2. Global Constraints & Reconciled Decisions

### 2.1 Non-Negotiable Constraints

Every task inherits these rules:

- **Separate deployment:** Dedicated Vercel project at `app.decbricks.com`. The public Astro marketing site (`decbricks.com`) is never modified here; legal pages link out to `https://decbricks.com/terms` and `https://decbricks.com/privacy`.
- **Gated access:** Sign-up creates an `onboarding` applicant. Only an active `admin` can transition an account to `active`.
- **Scale target:** Design for 500 members. No queues, caches, search services, or microservices.
- **Age & consent:** 18+ only. Required consents (`terms_privacy`, `age_18`, `confidentiality`) plus optional `directory` consent recorded with version and timestamp.
- **Handles:** Unique, `^[a-z0-9_]{3,30}$`, locked once submitted (`applied`/`active`/`suspended`). Profile URL: `/u/<handle>`.
- **Auth:** GitHub (primary), Google, Email + Password, and Username/Handle + Password. Email verification mandatory for password sign-ups. Account linking by verified email only. Optional TOTP 2FA (enforced via `aal2` in `is_active()`). Rate limiting + Cloudflare Turnstile on login/signup.
- **Resumes:** PDF only (verified `%PDF-` header + MIME), **5 MB** max (`5242880` bytes), private bucket `resumes`, short-lived 60-second signed URLs audited in `audit_log`.
- **Postgres-first security:** RLS enabled on every table with zero default-allow policies and `revoke all ... from anon, authenticated` followed by minimal explicit `GRANT`s.
- **Brief isolation:** `project_briefs` has zero client grants; readable only via `get_project_brief()` by accepted project team (`lead`, `exec_pm`, `member`) or active `admin`, with every read written to `audit_log`. Brief text never appears in emails, notifications, logs, error messages, or non-member network responses.
- **Performance & concurrency:** Directory search returns in **< 1 second** at 500 profiles. A project never exceeds `member_slots` (default 3, range 1–10), even under simultaneous accepts.
- **Audit trail:** Approvals, rejections, suspensions, role changes, brief reads, and staff resume views write to `audit_log`.
- **Out of scope for v1:** Realtime chat, bounties/Q&A, mobile apps, public search-indexed profiles, AI matching.

### 2.2 Reconciled Decisions (Binding Overrides)

Where `DecbricksContributorPlatformBuild.md`, `DESIGN_HANDOFF.md`, and current migrations differed, these decisions govern:

| # | Conflict / Gap | Binding Decision |
| --- | --- | --- |
| 1 | Next.js 16 + pnpm vs existing Vite 8 + React Router 7 + npm | **Stay on Vite 8 + React 19 + React Router 7 + npm + Supabase Edge Functions.** Server-only logic runs in Edge Functions instead of Next.js Server Actions. |
| 2 | Light Burgundy theme vs Dark Cobalt Signal (`DESIGN_HANDOFF.md`) | **Dark-first Cobalt Signal** (`#0f0f0f`, `#141416`, `#3b82f6`, `#ebebeb`, `FG Futurist` + `Google Sans`) implemented via custom Astryx theme (`src/theme.ts`). |
| 3 | `account_status`: `draft` vs `onboarding` | **Keep `'onboarding'`** in `public.account_status` (already migrated and tested). |
| 4 | `global_role`: `student` vs `contributor` | **Rename `'student'` → `'contributor'`** via `ALTER TYPE public.global_role RENAME VALUE 'student' TO 'contributor'`. Use "Contributor" and `/contributors` across UI. |
| 5 | Resume limit: 1.5 MB vs 5 MB | **Raise to 5 MB** (`5242880` bytes) in `storage.buckets`, client validation, and tests; add `%PDF-` header check. |
| 6 | Legacy Node OAuth backend (`src/server.js`, `test/*.test.js`) | **Delete completely** in Phase 0B (`0.5`); Supabase Auth is the sole auth provider. |
| 7 | `approved` vs `active` status | Approval transitions `applied` → `active` directly. Rejected applicants can edit and resubmit. |
| 8 | Do Lead / EPM count toward `member_slots`? | **No.** `member_slots` counts `role = 'member'` rows only. Unique partial index enforces max 1 `lead` and 1 `exec_pm` per project. |
| 9 | Finance admins | Separate `is_finance_admin boolean not null default false` column on `profiles`. |
| 10 | Hidden profile fields & search leaks | `hidden_fields text[]` masked inside `search_directory()` **before** search/filter predicates execute. `handle`, `full_name`, `avatar_url` always shown for listed active members. |
| 11 | Directory opt-in | Both `profiles.directory_visible = true` AND latest `consents` row (`kind = 'directory'`) `granted = true` (kept in sync by UI/RPC) required to appear in `/contributors` and `/u/:handle`. |
| 12 | Who creates projects? | Active `admin` and global `exec_pm` via `create_project()`. |
| 13 | Who sees allocated project team? | All active members see team names/handles on project cards and detail pages. |
| 14 | Resume access for Lead / EPM | Active Lead or EPM of project P can read resumes for **pending applicants** and **current members** of P only. Access ends immediately on rejection or withdrawal. |
| 15 | Who reads reviews? | Reviewer, reviewee, and active admins only. |
| 16 | Helpdesk & Discussions | `/help` is a static contact/FAQ page; Discussions links out to Discord. |
| 17 | Notifications realtime | No Supabase Realtime in v1; unread count refreshes on route navigation and actions. |

---

## 3. Target Architecture, Server Boundaries & Repo Map

### 3.1 Stack

| Layer | Technology | Notes |
| --- | --- | --- |
| Frontend | Vite 8, React 19, React Router 7, TypeScript strict (`~5.9`) | SPA deployed to Vercel (`app.decbricks.com`) with SPA rewrite to `/index.html` and `Cache-Control: no-store` on API calls |
| UI & Styling | Astryx (`0.7.35` pinned) + Tailwind v4 + custom `src/theme.ts` | Dark-first tokens from `DESIGN_HANDOFF.md`; 21st.dev / React Bits only where Astryx lacks a primitive |
| Database & Auth | Supabase Postgres 17, Auth (GitHub, Google, Email/Password, TOTP MFA), Storage (`resumes` private bucket) | Publishable (`sb_publishable_`) key in browser; Secret (`sb_secret_` / `SUPABASE_SERVICE_ROLE_KEY`) **only** inside Edge Functions |
| Server-Only Endpoints | Supabase Edge Functions (Deno 2) + `zod` validation | Replaces Next.js Server Actions for privileged/rate-limited/email/storage operations |
| Email | Resend (via `send-email` Edge Function AND Supabase Auth custom SMTP) | Built-in Supabase SMTP is dev-only; custom SMTP required before staging/prod |
| Testing | Vitest (unit + Postgres RLS matrix) + Playwright (E2E) | Local Supabase Docker stack for RLS and E2E |
| Package Manager | `npm` (`package-lock.json`) | Standardize on `npm` everywhere (CI and local) |

### 3.2 Postgres RPC vs Supabase Edge Function Boundary

Because the frontend is a Vite SPA, **never expose `SUPABASE_SECRET_KEY` to Vite**. Every privileged operation lives in one of two places:

| Operation | Where It Lives | Security Mechanism |
| --- | --- | --- |
| `add_skill`, `submit_profile`, `admin_set_status`, `admin_set_role`, `search_directory`, `create_project`, `get_project_brief`, `save_project_brief`, `decide_application`, `can_view_resume` | **Postgres RPC (`security definer`, `set search_path = ''`)** | Caller identity via `(select auth.uid())` + `is_active()` / `is_admin()` / `project_role(p)`; `revoke execute ... from public, anon`; `grant execute ... to authenticated` |
| `auth-sign-in` (username/handle or email + password) | **Edge Function** (`supabase/functions/auth-sign-in/`) | Service role looks up email by handle, enforces Postgres `rate_limit_hit(key, 5, 900)`, verifies Turnstile token if configured, returns single generic `invalid_credentials` or `rate_limited` |
| `send-email` (approval, rejection, decision, project opened) | **Edge Function** (`supabase/functions/send-email/`) | Verifies caller JWT + role, looks up recipient email via `auth.admin.getUserById()`, sends via Resend with title + link only (never brief text), marks `notifications.emailed_at` |
| `sign-resume-url` (staff/admin viewing a contributor's PDF) | **Edge Function** (`supabase/functions/sign-resume-url/`) | Verifies caller JWT, executes `can_view_resume(owner_id)` as caller, writes `audit_log` (`resume.read`), signs 60-second URL |
| `export-my-data` (GDPR/DPDP JSON export) | **Edge Function** (`supabase/functions/export-my-data/`) | Verifies caller JWT, exports **only** caller's own `profiles`, `profile_skills`, `consents`, `applications`, `project_members`, `reviews` (as reviewee/reviewer), `notifications`, and resume metadata |
| `delete-my-account` (self-service account deletion) | **Edge Function** (`supabase/functions/delete-my-account/`) | Verifies caller JWT (+ explicit confirmation), deletes `{userId}/resume.pdf` from `resumes` bucket, calls `auth.admin.deleteUser(user.id)` (cascading profile rows while `audit_log.actor_id` sets `NULL` and preserves audit rows) |

### 3.3 Target Repository Map

```text
AGENTS.md  design.md  components.json  astryx.config.mjs  vercel.json
.agents/                 mcp_config.json, skills/
docs/                    build-plan.md, DESIGN_HANDOFF.md, PROGRESS.md, THIRD_PARTY.md, RESTORE.md
public/
  fonts/                 FG_FuturistTRIAL-{Medium,Regular}.woff2, GoogleSans-Latin.woff2, BDOGrotesk-VF.woff2
  brand/                 decbricks-wordmark-{white,black}.svg
supabase/
  config.jsonc
  migrations/            ordered SQL migrations (tables + grants + RLS + functions)
  functions/             _shared/, send-email/, auth-sign-in/, sign-resume-url/, export-my-data/, delete-my-account/
  seed.sql
src/
  theme.ts               Astryx brand theme (dark-first Cobalt Signal)
  index.css              Tailwind v4 + Astryx @layer imports + @font-face declarations
  main.tsx               Astryx <Theme> + React root
  App.tsx                React Router 7 route tree & guards
  components/            AppShell/Layout, guards, RequireAdmin, RequireStaff, Turnstile, BrandMark, Empty/Error states
  lib/                   supabase.ts, auth.tsx, authContext.ts, validation.ts, statusRouting.ts, legal.ts, utils.ts
  routes/
    Login.tsx, Signup.tsx, Reset.tsx, AuthCallback.tsx
    Onboarding.tsx, Status.tsx
    Home.tsx, Contributors.tsx, PublicProfile.tsx (/u/:handle)
    Projects.tsx, ProjectDetail.tsx (/projects/:slug), MyProjects.tsx
    Notifications.tsx, Profile.tsx (/me), Settings.tsx (/settings), Help.tsx (/help)
    admin/               AdminUsers.tsx, AdminProjects.tsx, AdminAudit.tsx
tests/
  unit/                  Vitest unit tests (always run in CI)
  rls/                   Vitest Postgres RLS & concurrency tests (local Supabase)
  e2e/                   Playwright end-to-end tests (one spec per milestone)
```

### 3.4 Environment Variables

| Variable | Location | Purpose |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | `.env` / Vercel | Supabase API URL |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | `.env` / Vercel | Client publishable key (`sb_publishable_...`) |
| `VITE_TURNSTILE_SITE_KEY` | `.env` / Vercel | Cloudflare Turnstile widget key (optional in local dev) |
| `SUPABASE_SECRET_KEY` | `.env.test` (local only) / Supabase Secrets | Admin/service key — **never prefixed with `VITE_`** |
| `RESEND_API_KEY` | Supabase Edge Function Secrets | Resend API key for `send-email` |
| `FROM_EMAIL` | Supabase Edge Function Secrets | Verified sender (e.g. `noreply@app.decbricks.com`) |
| `APP_URL` | Supabase Edge Function Secrets | `https://app.decbricks.com` (prod) / staging URL |
| `TURNSTILE_SECRET_KEY` | Supabase Edge Function Secrets | Server verification for `auth-sign-in` |
| `SUPABASE_AUTH_EXTERNAL_{GITHUB,GOOGLE}_{CLIENT_ID,SECRET}` | Shell / Supabase Auth Dashboard | OAuth provider credentials |

---

## 4. Locked Design System & Astryx Integration

Full visual specification lives in [DESIGN_HANDOFF.md](./DESIGN_HANDOFF.md). In Task `0.7`, lock these rules into `design.md` at the repo root:

- **Mode & Palette (Dark-first):**
  - Canvas `#0f0f0f`, surface `#141416`, raised `#1a1a1d`, active `#222227`, recessed input `#121214`, auth plate gradient `160deg, #1b1b1d → #141416`.
  - Primary ink `#f4f4f5`, secondary `#b4b6be`, muted `#828590`, hairline `rgba(255,255,255,0.08)`, strong hairline `rgba(255,255,255,0.16)`.
  - Primary CTA: monochrome inverse `#ebebeb` fill with `#171717` ink.
  - Accent (Cobalt Signal): `#3b82f6` (`#60a5fa` hover) for `:focus-visible` rings, active markers, and subtle links only — never glowing blobs or decorative gradients.
  - Destructive: `#f87171`.
- **Typography:**
  - `FG Futurist` (`public/fonts/FG_FuturistTRIAL-Medium.woff2` / `Regular.woff2`) for `h1`/`h2`/auth display with metric-adjusted fallback.
  - `Google Sans` (`public/fonts/GoogleSans-Latin.woff2`) for UI, body, labels, buttons, tables.
  - `ui-monospace` with `tabular-nums` for IDs, handles, timestamps, slot counts, keycaps.
  - Preload `FG_FuturistTRIAL-Medium.woff2` and `GoogleSans-Latin.woff2` in `index.html`.
- **Logos:** Always use `public/brand/decbricks-wordmark-white.svg` on dark surfaces and `public/brand/decbricks-wordmark-black.svg` on light surfaces — never retype the brand wordmark.
- **Astryx CSS Layer Order (`src/index.css` — `@layer` must stay line 1):**
  ```css
  @layer reset, theme, base, astryx-base, astryx-theme, components, utilities;

  @import 'tailwindcss/theme.css' layer(theme);
  @import 'tailwindcss/preflight.css' layer(base);
  @import '@astryxdesign/core/reset.css';
  @import '@astryxdesign/core/astryx.css';
  @import './theme.css';
  @import '@astryxdesign/core/tailwind-theme.css';
  @import 'tailwindcss/utilities.css' layer(utilities);
  ```
- **Astryx Rules:** Start every new/rebuilt screen from `npx astryx build "<idea>"` and `npx astryx component <Name>`. No raw `<div>`/`<span>` layout wrappers, no `style={{…}}`, no hardcoded hex/px classes (`bg-[#...]`). Run `npx astryx doctor --built dist` before completing any UI task.
- **Screen Quality Loop:** `astryx build` → implement → `astryx doctor` → `/hallmark audit <file>` → fix → `/unslop` → re-run tests.
- **Banned:** Gradient text/buttons, glowing blobs, emoji icons, uppercase tracked micro-labels, invented placeholder stats.

---

## 5. Ordered Build Route (Tasks to Production)

Every task follows the same loop: **write failing test → implement minimal fix/feature → pass full gate (`npm run typecheck && npm run lint && npm test && npm run build`) → `/ponytail-review` → commit.**

### Phase 0: Foundation (Completed + Remaining Cleanup)

- [x] **0.1** Vite + React 19 + TypeScript + Tailwind v4 + local Supabase + GitHub Actions CI.
- [x] **0.2** Local 11-persona RLS test harness (`tests/rls/setup.ts`, `tests/rls/seed.ts`) + starter skills seed.
- [x] **0.3** Agent tooling installed: Astryx packages, `AGENTS.md`, `astryx.config.mjs`, `components.json`, `.agents/skills/*`.
- [x] **0.4** Brand assets copied into `public/fonts/` (4 `.woff2`) and `public/brand/` (black + white wordmark SVGs).
- [ ] **0.5 Remove legacy Node OAuth backend & clean project metadata.**
  - Delete: `src/server.js`, `src/app.js`, `src/config.js`, `src/router.js`, `src/auth/`, `src/oauth/`, `src/store/`, `src/lib/{cookies,crypto,http,signed}.js`, `data/`, `test/`.
  - Update `package.json`: rename `"name"` to `"decbricks-contributor-platform"`, drop `start`, `dev:backend`, `test:backend`, pin exact Astryx versions (`0.7.35`), add `test:unit`, `test:rls`, `test:e2e`.
  - Rewrite `README.md` and `.env.example` for the Vite + Supabase Contributor Platform only.
  - Add `vercel.json` with SPA fallback rewrite (`/(.*) -> /index.html`).
- [ ] **0.6 Fix CI, lint warning, and missing dependencies.**
  - Install `zod`, `clsx`, `tailwind-merge`, and dev dependency `@playwright/test` (`npx playwright install chromium`); add `src/lib/utils.ts` (`cn()`).
  - Split `AuthContext` into `src/lib/authContext.ts` to clear the ESLint `react-refresh/only-export-components` warning in `src/lib/auth.tsx` (0 errors, 0 warnings).
  - Update `.github/workflows/ci.yml`: run `npm run test:unit` on **every** push/PR; run local Supabase + `npm run test:rls` whenever `supabase/`, `tests/`, or `src/lib/` changes; add `npx astryx doctor --built dist` check.
- [ ] **0.7 Lock `design.md` and wire Astryx dark-first brand theme.**
  - Create root `design.md` capturing §4 (`DESIGN_HANDOFF.md` dark-first Cobalt Signal tokens, typography, layout, banned list).
  - Read `npx astryx docs theme` and `npx astryx docs tokens`; author `src/theme.ts` implementing the dark-first `#0f0f0f` / `#141416` / `#3b82f6` / `#ebebeb` palette; compile via `npx astryx theme build src/theme.ts`.
  - Update `index.html` (preload `FG_FuturistTRIAL-Medium.woff2` & `GoogleSans-Latin.woff2`, `<html class="dark" data-theme="dark">`, page title `Decbricks Contributors`).
  - Update `src/index.css` with exact Astryx + Tailwind v4 `@layer` order and `@font-face` rules; delete temporary `src/styles/tokens.css`.
  - Wrap `src/main.tsx` in Astryx `<Theme>` and `<LinkProvider>` (wired to React Router).
  - Done when `npm run build && npx astryx doctor --built dist` passes cleanly.
- [ ] **0.8 Project state docs & `AGENTS.md` sync.**
  - Create `docs/PROGRESS.md` (live session tracker) and `docs/THIRD_PARTY.md` (credit Unslop CC BY 4.0 Damir Sokolovsky `@heydamir`, plus any 21st.dev/React Bits MIT components added later).
  - Append the non-negotiable security gate rules to `AGENTS.md` (outside the `ASTRYX:START..END` block).

---

### Milestone 1: Access, Onboarding & Profiles (Finish + Fix All M1 Bugs)

- [x] **1.1–1.2** Core tables (`profiles`, `consents`, `notifications`, `audit_log`), RLS, column grants, 25 RLS tests.
- [x] **1.3–1.4** Auth context, route guards, OAuth buttons, email signup/login/reset, 16 unit tests.
- [x] **1.5–1.6** `skills`, `profile_skills`, `resumes` + private bucket, `add_skill()`, `submit_profile()`, `admin_set_status()`, `admin_set_role()`, 24 RLS tests.
- [x] **1.7–1.10** Initial functional screens (`Onboarding`, `AdminUsers`, `Layout`/`Sidebar`, `Profile`, `Status`, `Home`, `Help`) + `send-email` scaffold.

**Remaining M1 Tasks:**

- [ ] **1.11 Schema reconciliation migration (`supabase/migrations/20261225120000_m1_reconcile.sql`).**
  - `alter type public.global_role rename value 'student' to 'contributor';`
  - Add `is_finance_admin boolean not null default false` to `public.profiles` (excluded from client `UPDATE` column grant).
  - `create extension if not exists pg_trgm with schema extensions;` + GIN trigram index on `public.profiles (full_name extensions.gin_trgm_ops)`.
  - Update `storage.buckets` (`id = 'resumes'`) `file_size_limit = 5242880` (5 MB).
  - Add `public.rate_limits (key text primary key, count int not null default 0, reset_at timestamptz not null)` with RLS enabled, **zero** client grants (`service_role` only), and `private.rate_limit_hit(p_key text, p_max int, p_window_seconds int) returns boolean`.
  - Extend `admin_set_status(target_user uuid, new_status public.account_status, reason text default null)` so rejection/suspension reasons are stored in `audit_log.meta`.
  - Update `tests/rls/setup.ts` (rename `student` → `contributor`, add `finance` persona) and RLS tests for 5 MB limit, `is_finance_admin` tamper protection, and `rate_limits` isolation.
- [ ] **1.12 Fix `send-email` Edge Function & wire admin notifications.**
  - In `supabase/functions/send-email/index.ts`, replace `to: [notification.user_id]` with `supabase.auth.admin.getUserById(notification.user_id)` email lookup; reject cleanly if user has no email.
  - Add templates for `account_approved`, `account_rejected`, `account_submitted`, `application_decided`, and `project_opened` — strictly title + link only (never brief text or PII beyond first name).
  - Verify authorization for both admin account notifications and project-staff `application_decided` notifications.
  - Wire `AdminUsers.tsx` to invoke `supabase.functions.invoke('send-email', { body: { notification_id } })` when `admin_set_status` returns a `notification_id` (best-effort: email failure never rolls back status change).
  - Add unit/integration tests for `send-email` payload & auth checks.
- [ ] **1.13 Username/handle sign-in + rebuilt Auth screens (`/login`, `/signup`, `/reset`, `/auth/callback`).**
  - Create `supabase/functions/auth-sign-in/index.ts`: accepts `{ identifier, password, captchaToken }`; validates with `zod`; checks `rate_limit_hit('signin:' + ip + ':' + identifier.toLowerCase(), 5, 900)`; resolves handle → email via `profiles` + `auth.admin.getUserById` when identifier has no `@`; verifies password via Supabase Auth sign-in; returns `{ session }` or uniform `{ error: 'invalid_credentials' }` or `429 { error: 'rate_limited' }`.
  - Add `src/lib/safeRedirect.ts` (`sanitizeNextPath(next)` accepting only single-slash relative paths, rejecting `//`, protocol URLs, backslashes) + unit tests.
  - Rebuild `Login.tsx`, `Signup.tsx`, `Reset.tsx` using Astryx + `DESIGN_HANDOFF.md` split/centered `28px` dark auth plate (`#1b1b1d → #141416`), `#121214` recessed inputs, `#ebebeb` primary CTA, GitHub & Google secondary OAuth buttons, Decbricks white wordmark, and footer links to `https://decbricks.com/terms` and `https://decbricks.com/privacy` (`src/lib/legal.ts` updated).
  - Tests: unknown handle and wrong password return identical error; 6th attempt within 15 min returns `rate_limited`; unverified email cannot sign in; `?next=https://evil.com` is rejected.
- [ ] **1.14 Fix & restyle Onboarding (`/onboarding`) and Status (`/status`).**
  - Verify PDF magic bytes (`%PDF-`, first 5 bytes via `File.slice(0, 5).arrayBuffer()`) before upload; raise client cap to **5 MB** (`5 * 1024 * 1024`); add unit test for renamed `.txt`/`.png` and oversize PDFs.
  - Sync `profiles.directory_visible` with the optional `directory` consent checkbox on save and submit.
  - Rebuild `Onboarding.tsx` and `Status.tsx` with Astryx form/card components in the locked dark theme; run `astryx doctor`, `/hallmark audit`, `/unslop`.
- [ ] **1.15 Fix & restyle Admin Users (`/admin/users`) + `sign-resume-url` Edge Function.**
  - Create `supabase/functions/sign-resume-url/index.ts`: verifies caller JWT, calls `can_view_resume(owner_id)` under caller's JWT (or checks owner/admin), writes `audit_log` (`action: 'resume.read'`), returns 60-second signed URL for `{owner_id}/resume.pdf`.
  - Wrap `/admin/*` routes in `<RequireAdmin />` inside `src/App.tsx`; remove render-time `navigate()` from `AdminUsers.tsx`.
  - Fix confirmation modal JSX (proper React elements instead of literal `<strong>`), controlled `<select>` with only valid transitions for each row's current status, optional reason input for reject/suspend, and "View resume" button calling `sign-resume-url`.
  - Rebuild table with Astryx `Table` + status/role indicators; run `astryx doctor`, `/hallmark audit`, `/unslop`.
- [ ] **1.16 Rebuild App Shell (`Layout` / `Sidebar`) and Active Profile View + Edit (`/me`).**
  - Replace fixed-overlap `Layout.tsx` + `Sidebar.tsx` with Astryx `AppShell` + `SideNav` (responsive mobile drawer, groups: `Workspace`, `Community`, `Your Space`, plus `Admin` for admins). Update nav item to `Contributors` (`/contributors`).
  - Rebuild `Profile.tsx` (`/me`) with Astryx components: profile header, role badge, member-since date, skills, links, Share button (copies `/u/<handle>`), AND working in-place **Edit profile** mode for active users (bio, university, course, year, grad year, LinkedIn/GitHub URLs, achievements, skills add/remove, resume replace with `%PDF-`/5 MB check, `hidden_fields` per-field privacy toggles, and `directory_visible` toggle that appends a `consents` row). Handle remains read-only/locked.
  - Update `Home.tsx` (clean contributor dashboard shell) and `Help.tsx` (helpdesk contact info + FAQ).
- [ ] **1.17 Account Settings (`/settings`), Data Export, Account Deletion & M1 E2E Test.**
  - Enable `enable_manual_linking: true` and `mfa.totp.enroll_enabled: true` / `verify_enabled: true` in `supabase/config.jsonc` (and staging/prod Supabase Auth settings).
  - Build `/settings` with Astryx:
    - **Connected identities:** link/unlink GitHub & Google via `supabase.auth.linkIdentity()` (never auto-merge unverified email).
    - **Two-factor auth (TOTP):** enroll QR/secret, verify challenge (`aal2`), unenroll. Test that an MFA-enrolled user at `aal1` gets `is_active() = false` until verified.
    - **Export my data:** `supabase/functions/export-my-data/index.ts` returns downloadable JSON of caller's own records only.
    - **Delete account:** `supabase/functions/delete-my-account/index.ts` removes `{userId}/resume.pdf` from storage and deletes `auth.users` row while `audit_log` rows remain intact (`actor_id` set to `NULL`).
  - Write Playwright E2E test `tests/e2e/m1-onboarding.spec.ts`: sign up → verify email (Mailpit) → complete onboarding + PDF upload → admin approves → contributor lands on dashboard and edits profile.

---

### Milestone 2: Contributor Directory & Member Profiles

- [ ] **2.1 Directory search RPC (`supabase/migrations/..._directory.sql`).**
  - Implement `public.search_directory(p_q text default null, p_skills text[] default null, p_university text default null, p_year int default null, p_handle text default null, p_limit int default 24, p_offset int default 0)` (`security definer`, `set search_path = ''`, granted to `authenticated` only).
  - Enforce: caller satisfies `public.is_active()`; target has `status = 'active'` AND `directory_visible = true` AND latest `consents` (`kind = 'directory'`) `granted = true`.
  - Mask `hidden_fields` in CTE **before** applying `p_q`, `p_skills`, `p_university`, `p_year` filters so hidden attributes cannot be inferred from search hits or counts.
  - RLS & performance tests (`tests/rls/directory.test.ts`):
    - Hidden skill or university never matches filters or `p_q`.
    - User without directory consent is absent.
    - Suspended user (both as caller with live JWT and as target) gets/returns zero rows.
    - Non-active (`onboarding`, `applied`, `rejected`, `anon`) callers get zero rows.
    - Benchmark with 500 seeded profiles completes in **< 1000 ms**.
- [ ] **2.2 Contributors directory page (`/contributors`).**
  - Search input (`p_q`), skill multi-select, university filter, year filter — all synced to URL query params (`useSearchParams`), 24 results per page with pagination.
  - Built with Astryx components; explicit loading, empty, error, and forbidden states; `/hallmark audit` + `/unslop`.
- [ ] **2.3 Member profile page (`/u/:handle`).**
  - Calls `search_directory(p_handle => handle)` only (never queries `profiles` directly).
  - Unknown handle, inactive/suspended user, and unlisted (`directory_visible = false`) user render the **exact same 404 state** (no handle-existence oracle).
  - Add Playwright E2E test `tests/e2e/m2-directory.spec.ts`.

---

### Milestone 3: Projects & Protected Briefs

- [ ] **3.1 Projects schema, brief vault & slot trigger (`supabase/migrations/..._projects.sql`).**
  - Create `public.projects` (`id, title, slug unique, status, summary, tech_stack text[], member_slots int default 3 check (1..10), created_by, created_at, updated_at`), `public.project_briefs` (`project_id pk, brief text`), `public.project_members` (`project_id, user_id, role, joined_at`, pk `(project_id, user_id)`).
  - Unique partial index `one_lead_one_epm` on `project_members (project_id, role) where role in ('lead', 'exec_pm')`.
  - Helper `private.project_role(p uuid) returns public.project_role` (requires `public.is_active()`).
  - Trigger `private.enforce_member_slots()` on `project_members` (`BEFORE INSERT OR UPDATE`) locking `projects` row `FOR UPDATE` and raising `'project_full'` when `role = 'member'` count >= `member_slots`. Also prevent lowering `projects.member_slots` below current `member` count.
  - `project_briefs`: RLS enabled, **zero policies**, **zero client grants** (`revoke all from anon, authenticated`).
  - RPCs (`security definer`, `set search_path = ''`, `authenticated` only):
    - `create_project(...)` — active `admin` or global `exec_pm` only; inserts `projects` + `project_briefs` + initial `exec_pm`/`lead` rows + `audit_log`.
    - `get_project_brief(p_project uuid) returns text` — requires `is_admin()` or `private.project_role(p_project) is not null`; writes `audit_log` (`action = 'brief.read'`); returns brief text.
    - `save_project_brief(p_project uuid, p_brief text)` — requires `is_admin()` or `private.project_role(p_project) in ('lead', 'exec_pm')`; updates `project_briefs`; writes `audit_log` (`action = 'brief.updated'`).
  - RLS tests (`tests/rls/projects.test.ts`): direct `select` on `project_briefs` fails for every persona including admin; `get_project_brief` refuses `anon`, gated users, active non-members, and another project's Lead/EPM; each valid read appends one `brief.read` audit row; lowering slots below current count fails.
- [ ] **3.2 Admin & EPM management screens (`/admin/projects`, `/admin/audit`).**
  - Create/edit projects, update status (`draft → open → in_progress → paused → completed`), set `member_slots` (enforcing >= current members), assign/change Lead and EPM, edit confidential brief via `save_project_brief()`.
  - `/admin/audit` (admin-only `<RequireAdmin />`): filterable `audit_log` table (approvals, role changes, `brief.read`, `resume.read`).
- [ ] **3.3 Projects masonry (`/projects`), project detail (`/projects/:slug`) & My Projects (`/my-projects`).**
  - `/projects`: CSS `columns` masonry with `break-inside: avoid` (no masonry library). Cards show title, status, tech stack, open slots (`member_slots - member_count`), EPM, and allocated member names/handles. Filters: status, tech stack, open-for-applications toggle.
  - `/projects/:slug`: shows public-to-members summary and team; conditionally fetches confidential brief via `get_project_brief()` **only** when caller is on the team or admin.
  - `/my-projects`: lists caller's active/past projects and pending applications.
  - **Brief-leak Playwright test (`tests/e2e/m3-projects.spec.ts`):** seed a unique marker string (`BRIEF_SECRET_MARKER_991`) in a project brief, browse `/projects` and `/projects/:slug` as an active non-member, intercept all network responses and assert the marker appears in **zero** responses and zero DOM text.
- [ ] **3.4 MANDATORY SECURITY GATE (Blocks Milestone 4 & Any Real Client Briefs).**
  - Human line-by-line review of every SQL migration, `GRANT`, RLS policy, `security definer` function, and Edge Function.
  - Run `/ponytail-audit` and Supabase Security Advisor (`supabase db lint` / Studio Advisors).
  - **Rule:** Zero real client briefs enter staging or production before written sign-off on this gate.

---

### Milestone 4: Applications, Staff Resume Access & Notifications

- [ ] **4.1 Applications schema & staff resume access (`supabase/migrations/..._applications.sql`).**
  - Create `public.applications (id, project_id, user_id, note check (<=1000), status, decided_by, decided_at, created_at)` + unique partial index `one_live_application` on `(project_id, user_id) where status in ('pending', 'accepted')`.
  - RLS: active user inserts own application only when project `status = 'open'`; reads own applications; updates own `pending` → `withdrawn` only. Project Lead/EPM and admin read applications for their projects.
  - Update `public.can_view_resume(owner uuid)` to return `true` for `owner = auth.uid()`, `public.is_admin()`, OR an active Lead/EPM of any project where `owner` is a current `project_members` row OR has a `pending` row in `applications`.
  - RLS tests (`tests/rls/applications.test.ts`): closed projects refuse apply; duplicate pending/accepted application fails; Lead/EPM of P reads applicant's resume while pending and loses access immediately after rejection or withdrawal; Lead of Q is refused.
- [ ] **4.2 Atomic `decide_application()` RPC + applicant review UI.**
  - Implement `public.decide_application(p_application uuid, p_accept boolean)` (`security definer`, `set search_path = ''`): locks `applications` row `FOR UPDATE`, checks `is_admin()` or `private.project_role(project_id) in ('lead', 'exec_pm')`, checks `status = 'pending'` and applicant `status = 'active'`, inserts into `project_members` (firing `enforce_member_slots` lock), updates application status + `decided_by`/`decided_at`, inserts `notifications` row (`application_decided`) returning `notification_id`.
  - **Concurrency test (`tests/rls/applications.test.ts`):** fire `Promise.all([lead.rpc('decide_application', app1), epm.rpc('decide_application', app2)])` against a project with **1 open slot** → assert exactly 1 succeeds and 1 fails with `project_full`, leaving `member_count === member_slots`.
  - Add Apply / Withdraw controls on `/projects/:slug` and Applicant Review panel (with "View resume" via `sign-resume-url` + Accept/Reject actions) for Lead, EPM, and Admin.
- [ ] **4.3 Notifications inbox (`/notifications`) & email dispatch.**
  - Build `/notifications` page (Astryx list/rows, mark-as-read `read_at`, deep links to `/projects/:slug` or `/my-projects`).
  - Add unread notification badge in sidebar loaded on navigation (no Realtime).
  - Trigger `send-email` on approval, rejection, application decision, and when a project transitions to `open` (for active contributors opted into notifications or relevant recipients — title + link only, never brief text).
  - Add Playwright E2E test `tests/e2e/m4-applications.spec.ts`.

---

### Milestone 5: Reviews & Payouts

- [ ] **5.1 Project reviews (`supabase/migrations/..._reviews.sql`).**
  - Create `public.reviews (id, project_id, reviewer_id, reviewee_id, rating smallint check (1..5), comment text check (<=1000), created_at)` with unique `(project_id, reviewer_id, reviewee_id)` and `check (reviewer_id <> reviewee_id)`.
  - RLS: insert allowed only by Lead/EPM of `project_id` when `projects.status = 'completed'` and `reviewee_id` is a member of `project_id`. Select allowed for `reviewer_id`, `reviewee_id`, and `is_admin()`.
  - UI on completed `/projects/:slug` and `/me` (received reviews) + RLS tests (`tests/rls/reviews.test.ts`).
- [ ] **5.2 Payouts — BLOCKED on Business Decision.**
  - **Do not write code until Decbricks selects a payout provider** (e.g., RazorpayX / Stripe Connect / Wise).
  - Default architecture: **provider-hosted onboarding** so no bank/UPI/PAN identifier is stored in Postgres.
  - If an identifier must be stored: encrypt server-side inside an Edge Function using a key outside Postgres, accessible only to owner and `is_finance_admin = true` users, with audit logging on every read.

---

### Milestone 6: Post-v1 Backlog (Explicitly Deferred)

- [ ] Activity graph (`activity_events` table or cached GitHub API contribution summary).
- [ ] In-app project chat (only if Discord channels stop being sufficient).

---

## 6. Full Access & RLS Test Matrix

Every cell must be verified in `tests/rls/` using that persona's own Supabase client — including direct table API calls the UI never makes.
**"Gated"** = `onboarding`, `applied`, `rejected`, or `suspended`. **P** = target project.

| Resource | Anon | Gated | Active (not on P) | Member of P | Lead / EPM of P | Admin |
| --- | --- | --- | --- | --- | --- | --- |
| Own `profiles` row | none | read; edit unless `suspended` (never role/status) | read, edit allowed cols | read, edit allowed cols | read, edit allowed cols | read, edit allowed cols |
| Others via `search_directory()` | none | none | visible fields (listed active only) | visible fields | visible fields | visible fields |
| Others' `profiles` rows direct | none | none | none | none | none | read |
| `projects` summary (non-draft) | none | none | read | read | read, edit | read, edit |
| `projects` draft | none | none | none | read (if assigned) | read, edit | read, edit |
| `project_briefs` direct table | none | none | none | none | none | none |
| Brief via `get_project_brief(P)` | none | none | none | read (audited) | read, edit (audited) | read, edit (audited) |
| Others' `applications` to P | none | none | none | none | read, decide | read, decide |
| Others' resumes (`resumes` + storage) | none | none | none | none | pending applicants & team of P (audited) | read (audited) |
| `reviews` | none | none | own only | own only | own + insert after `completed` | read |
| `notifications` | none | own read + `read_at` | own read + `read_at` | own read + `read_at` | own read + `read_at` | own only |
| `audit_log` | none | none | none | none | none | read only |
| `rate_limits` | none | none | none | none | none | none (`service_role` only) |

---

## 7. Review Focus (Top 5 Failure Modes)

Check these five invariants at every milestone review:

1. **Hidden fields leak** through `search_directory()` text search, filters, result counts, or `/u/:handle` 404 differences → pinned by Task `2.1` & `2.3`.
2. **Race condition over-fills `member_slots`** when two leads/EPMs accept simultaneously → pinned by Task `4.2` concurrency test.
3. **Suspended user retains access** with a non-expired JWT → pinned by `is_active()` DB lookup + Task `1.11`/`2.1` live-session tests.
4. **Duplicate accounts across Google and GitHub** when emails differ → handled via Settings identity linking (`1.17`); never auto-merge on unverified email.
5. **Confidential brief escapes** via SSR/JSON payloads, caching, error messages, logs, or Resend emails → pinned by `3.1` zero-grant vault + `3.3` network-interception E2E test + `1.12`/`4.3` title-only email templates.

---

## 8. Human Prerequisites & External Accounts

Complete these outside the repo (items marked **Launch Blocker** do not block local development):

- [ ] **Supabase projects:** Provision separate **Staging** and **Production** projects in Mumbai (`ap-south-1`, unless legal specifies otherwise). Production must be on a plan with **automated daily backups / PITR**.
- [ ] **OAuth apps:** Create Google OAuth Web client and GitHub OAuth App with callback URLs for local, staging, and production (`https://<project-ref>.supabase.co/auth/v1/callback`).
- [ ] **Resend:** Verify sending domain (`SPF`, `DKIM`, `DMARC`), generate API key, and configure Resend as **Supabase Auth Custom SMTP** on staging and production.
- [ ] **Cloudflare Turnstile:** Create site key + secret key for staging and production (`app.decbricks.com`) and enable captcha in Supabase Auth.
- [ ] **Vercel & DNS:** Create dedicated Vercel project linked to this repo, configure `app.decbricks.com` custom domain + SSL, and set staging/prod `VITE_*` env vars.
- [ ] **Font web licensing (Launch Blocker):** Confirm commercial web license for `FG_FuturistTRIAL-{Medium,Regular}.woff2` (trial filenames!) before production launch, or swap to licensed production `.woff2` files.
- [ ] **Legal policies (Launch Blocker):** Update Terms of Service, Privacy Policy, and Project Confidentiality Terms on `decbricks.com` covering contributor accounts, resumes, directory opt-in, data processors + regions, and future payouts; update `LEGAL.version` in `src/lib/legal.ts`.
- [ ] **First Admin bootstrap (Staging & Prod):** After the first admin signs up, run once in Supabase SQL Editor:
  ```sql
  update public.profiles
     set global_role = 'admin', status = 'active'
   where id = '<first-admin-auth-user-uuid>';
  ```
- [ ] **Payout provider decision (Blocks Task `5.2` only):** Choose payout processor before Milestone 5.2 starts.

---

## 9. Production Launch Gate

Do not invite real contributors or upload real client briefs until **every** box is checked:

- [ ] Updated Terms, Privacy Policy, and Confidentiality Terms live on `decbricks.com`, legally reviewed, and version-pinned in `src/lib/legal.ts`.
- [ ] Every sub-processor and region documented (Supabase `ap-south-1`, Vercel, Resend, Cloudflare Turnstile, Discord).
- [ ] 18+ confirmation and directory opt-in enforced and recorded in `consents`.
- [ ] Data export (`export-my-data`) and full account + resume deletion (`delete-my-account`) verified end-to-end; rights requests answerable within 7 days.
- [ ] Commercial web font license verified (no `TRIAL` font shipped un-licensed).
- [ ] **Full RLS matrix (§6) passes against Staging Supabase**; Supabase Security Advisor reports zero high/critical findings.
- [ ] Milestone 3.4 Security Gate signed off by a human reviewer.
- [ ] All Playwright E2E suites (`m1`–`m4`) pass against Staging.
- [ ] Secrets strictly in Vercel / Supabase secret stores; Staging and Production completely isolated; `SUPABASE_SECRET_KEY` absent from client bundle (`dist/` grep verified).
- [ ] **Backup & Restore drill completed and documented in `docs/RESTORE.md`**, covering both Postgres PITR/dump restore AND separate `resumes` Storage bucket backup/restore (Storage objects are not included in Postgres dumps).
- [ ] `/ponytail-audit` and `/ponytail-debt` reviewed with zero unresolved security or data-loss shortcuts.

---

## 10. Session Execution Protocol

Run **one milestone per fresh session** and update `docs/PROGRESS.md` at the end of every session.

### Local Verification Gate (Every Task)

```bash
npm run typecheck && npm run lint && npm run test:unit && npm run build && npx astryx doctor --built dist
```

Plus whenever `supabase/` or `tests/rls/` changes (with local Supabase running):

```bash
npx supabase db reset && npm run test:rls
```

### Kickoff Prompt Template for Next Sessions

Send `/ponytail full` and `/ultracave`, then:

```text
Run <Phase 0B / Milestone N> from docs/build-plan.md.

Read first:
1. AGENTS.md
2. docs/build-plan.md (sections 1, 2, 3, 4, 6, 7, and the tasks for this milestone only)
3. docs/PROGRESS.md (if present)
4. docs/DESIGN_HANDOFF.md (for UI tasks)

Rules:
- Execute one task at a time: failing test -> minimal implementation -> full gate -> /ponytail-review -> commit.
- Never weaken an RLS policy, GRANT, or test to make something pass.
- For UI screens: use Astryx components first, run `npx astryx doctor --built dist`, `/hallmark audit`, fix, `/unslop`, re-run tests.
- Stop at the end of the milestone and update docs/PROGRESS.md with what is done, what was skipped, and what could not be verified.
```
