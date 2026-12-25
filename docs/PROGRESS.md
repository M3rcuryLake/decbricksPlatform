# Decbricks Contributor Platform — Build Progress

Updated: 2026-12-25

## Completed Milestones (All In-Repo Engineering Work Done)

- **Phase 0 (Foundation & Design Base — `0.1`–`0.8`):**
  - Removed legacy Node OAuth backend, pinned Astryx `0.7.35`, added `vercel.json`.
  - Installed `zod`, `clsx`, `tailwind-merge`, `@playwright/test` + Chromium; split `AuthContext` into `src/lib/authContext.ts` (0 ESLint warnings); updated `.github/workflows/ci.yml` to run `npm run test:unit` always and `npx astryx doctor --built dist`.
  - Locked `design.md`, compiled dark-first Cobalt Signal Astryx theme (`src/theme.ts` -> `src/decbricks.css`), wired `@layer` order in `src/index.css`, preloaded fonts in `index.html`, wrapped app in `<Theme>` + `<LinkProvider>`.
  - Added `docs/THIRD_PARTY.md`, `docs/PROGRESS.md`, and appended non-negotiable security gate rules to `AGENTS.md`.

- **Milestone 1 (Access, Onboarding & Profiles — `1.11`–`1.17`):**
  - `20261225120000_m1_reconcile.sql` & `20261225120500_rate_limit_rpc.sql`: renamed `global_role` `'student'` -> `'contributor'`, added `is_finance_admin`, enabled `pg_trgm` + GIN index, raised `resumes` bucket limit to 5 MB (`5242880`), added `public.rate_limits` (`service_role` only) + `private.rate_limit_hit()` + `public.rate_limit_hit()` wrapper, extended `admin_set_status()` with optional `reason` in `audit_log.meta`.
  - Edge Functions: fixed `send-email` (`auth.admin.getUserById()` email lookup, title + link only templates), added `auth-sign-in` (handle/email + password + Postgres rate limit + optional Turnstile), `sign-resume-url` (60s signed URL + `resume.read` audit), `export-my-data`, `delete-my-account`. Enabled manual identity linking and TOTP MFA in `supabase/config.jsonc`.
  - Rebuilt all M1 routes in Astryx dark-first theme: `/login`, `/signup`, `/reset`, `/onboarding` (`%PDF-` magic-byte + 5 MB check, directory consent sync), `/status`, `/admin/users` (wrapped in `<RequireAdmin />`, controlled transitions, JSX confirm dialog + reason, View resume, best-effort `send-email`), `AppShell`/`SideNav` layout, `/me` (in-place edit + privacy toggles), `/settings` (identities, TOTP 2FA, export, delete), `/`, `/help`.
  - Added `tests/unit/safe-redirect.test.ts`, expanded `onboarding-validation.test.ts` & `admin-access.test.ts`, added `tests/rls/m1_reconcile.test.ts` & `tests/e2e/m1-onboarding.spec.ts`.

- **Milestone 2 (Contributor Directory & Profiles — `2.1`–`2.3`):**
  - `20261225130000_directory.sql`: `public.search_directory()` masking `hidden_fields` before filter/search predicates, requiring `is_active()` + `directory_visible` + latest `directory` consent `granted = true`.
  - Verified 500-profile search benchmark in **~5–7 ms** (< 1000 ms) in `tests/rls/directory.test.ts`.
  - Built `/contributors` (URL-synced filters, 24/page pagination) and `/u/:handle` (uniform 404, zero handle oracle) + `tests/e2e/m2-directory.spec.ts`.

- **Milestone 3 (Projects & Protected Briefs — `3.1`–`3.3` + automated `3.4` checks):**
  - `20261225140000_projects.sql`: `projects`, `project_briefs` (zero policies, zero client grants), `project_members` (`one_lead_one_epm`), `enforce_member_slots()` + `enforce_slots_not_below_members()` triggers, `create_project()`, audited `get_project_brief()` / `save_project_brief()`, `list_project_team()`.
  - Built `/admin/projects`, `/admin/audit`, `/projects` (CSS `columns` masonry), `/projects/:slug`, `/my-projects`, `RequireStaff`.
  - Verified `BRIEF_SECRET_MARKER_991` never appears in any network response or DOM for non-members in `tests/e2e/m3-projects.spec.ts`.

- **Milestone 4 (Applications, Staff Resume Access & Notifications — `4.1`–`4.3`):**
  - `20261225150000_applications.sql`: `applications` (`one_live_application`), extended `can_view_resume()` to active Lead/EPM for pending applicants & team (revoked immediately on reject/withdraw), atomic `decide_application()` with `FOR UPDATE` locks, `list_project_applicants()`.
  - Verified `Promise.all` concurrent accept race test leaves `member_count === member_slots` in `tests/rls/applications.test.ts`.
  - Built Apply/Withdraw + Applicant Review panel in `/projects/:slug`, `/notifications` inbox, and `tests/e2e/m4-applications.spec.ts`.

- **Milestone 5.1 (Project Reviews):**
  - `20261225160000_reviews.sql`: `reviews` table (Lead/EPM insert only on `completed` projects for members, readable only by reviewer/reviewee/admin) + `tests/rls/reviews.test.ts` + completed-project review UI in `/projects/:slug`.

- **Local Production Gate Checks:**
  - `npm run typecheck`: pass (0 errors)
  - `npm run lint`: pass (0 errors, 0 warnings)
  - `npm run test:unit`: pass (4 files, 32 tests)
  - `npm run test:rls`: pass (8 files, 76 tests)
  - `npm run build`: pass
  - `npx astryx doctor --built dist`: pass (17 pass, 0 warn, 0 fail)
  - `npm run test:e2e`: pass (4 files, 5 tests)
  - `npx -y supabase@3.6.0 db lint`: 0 errors (1 pre-existing warning on `current_role` variable name in `20261224130000_submit_approve.sql`)
  - Client bundle secret grep (`dist/`): 0 secrets (only `@supabase/supabase-js` prefix check `sb_secret_`)
  - Shortcut/debt grep (`shortcut:|ponytail:`): 0 entries
  - Added `docs/RESTORE.md` covering Postgres + separate `resumes` Storage bucket backup/restore.

## Skipped / Explicitly Blocked / Requires Human Action

- **Task 5.2 (Payouts):** Intentionally skipped — blocked until Decbricks selects a payout provider (RazorpayX / Stripe Connect / Wise) per `docs/build-plan.md` §5.
- **Milestone 6 (Post-v1):** Explicitly deferred (activity graph, in-app chat).
- **Live Edge Function runtime check (`deno check` / `supabase functions serve`):** `deno` CLI is not installed locally; TypeScript syntax was verified, live Edge Function execution should be tested against Staging.
- **External Launch Prerequisites (`docs/build-plan.md` §8–§9):**
  - Provision Staging & Production Supabase (`ap-south-1`, PITR enabled on Prod).
  - Configure Prod GitHub & Google OAuth apps, Resend SPF/DKIM/DMARC + Supabase Custom SMTP, Cloudflare Turnstile keys, Vercel `app.decbricks.com` DNS & env vars.
  - Confirm commercial web license for `FG_Futurist` font (replace `TRIAL` `.woff2` files before launch).
  - Complete legal review of Terms/Privacy/Confidentiality on `decbricks.com` and update `LEGAL.version` in `src/lib/legal.ts`.
  - Complete **human line-by-line sign-off on Milestone 3.4 Security Gate** before any real client briefs enter staging or production.
  - Execute live Staging Backup & Restore drill (Postgres + `resumes` S3 sync) and log it in `docs/RESTORE.md`.
