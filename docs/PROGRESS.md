# Decbricks Contributor Platform — Build Progress

Updated: 2026-12-25

## Completed

- **Phase 0 (Foundation & Design Base):**
  - `0.1`–`0.4` Core Vite/React/TS/Tailwind/Supabase/CI, 11-persona RLS harness, Astryx + skills, brand fonts & wordmarks.
  - `0.5` Removed legacy Node OAuth backend, pinned Astryx `0.7.35`, added `vercel.json`.
  - `0.6` Installed `zod`, `clsx`, `tailwind-merge`, `@playwright/test` + Chromium; split `AuthContext` into `src/lib/authContext.ts` (0 ESLint warnings); updated CI to run `test:unit` always and `astryx doctor --built dist`.
  - `0.7` Locked `design.md`, built dark-first Cobalt Signal Astryx theme (`src/theme.ts` -> `src/decbricks.css`), wired `@layer` order in `src/index.css`, preloaded fonts in `index.html`, wrapped app in `<Theme>` + `<LinkProvider>`.
  - `0.8` Created `docs/PROGRESS.md`, `docs/THIRD_PARTY.md`, appended non-negotiable security gate rules to `AGENTS.md`.

## In Progress

- **Milestone 1 (1.11–1.17):** Schema reconciliation, `send-email` fix, handle sign-in + auth UI, Onboarding/Status fixes, AdminUsers + `sign-resume-url`, App Shell + `/me` edit, `/settings` + export/delete + M1 E2E.

## Upcoming

- **Milestone 2 (2.1–2.3):** `search_directory()` RPC + 500-profile perf test, `/contributors`, `/u/:handle` + M2 E2E.
- **Milestone 3 (3.1–3.4):** Projects, confidential brief vault, `/admin/projects`, `/admin/audit`, `/projects`, `/projects/:slug`, `/my-projects`, brief-leak E2E, Security Gate.
- **Milestone 4 (4.1–4.3):** Applications, atomic `decide_application()` + concurrency test, staff resume access, `/notifications` + email dispatch + M4 E2E.
- **Milestone 5 (5.1):** Project reviews schema, RLS, UI. (`5.2` Payouts blocked on business provider decision.)
- **Production Launch Gate:** Local verification, secret grep, `docs/RESTORE.md`, `/ponytail-audit`, `/ponytail-debt`.

## Blocked / Requires Human Action

- **Task 5.2 (Payouts):** Blocked until Decbricks selects a payout provider (RazorpayX / Stripe Connect / Wise).
- **External Launch Prerequisites (`docs/build-plan.md` §8–§9):** Staging/Prod Supabase projects, prod OAuth apps, Resend domain DNS + custom SMTP, Cloudflare Turnstile prod keys, Vercel domain DNS, commercial license for `FG_Futurist` font, legal policy review, human sign-off on Milestone 3.4 Security Gate.
