# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Contributors (primary):** 18+ vetted builders (up to ~500 members) who complete onboarding, browse open Decbricks client and internal builds immediately on the dashboard, earn a **Verified** badge upon admin approval, apply to open projects, and receive project reviews.
- **Project Leads & Executive PMs (EPMs):** Manage project scopes, confidential briefs, team allocation, applicant review (with audited resume access), and post-completion reviews.
- **Admins:** Verify/approve contributor profiles, manage roles, audit sensitive reads/writes, and oversee projects.

## Product Purpose

Decbricks Contributor Platform (`app.decbricks.com`) is a private contributor workspace for onboarding builders, matching verified contributors to client and internal builds, protecting confidential client project briefs, and tracking project teams and reviews.

## Positioning

Postgres-first, audited contributor portal designed for 500 vetted builders: zero-grant confidential brief isolation (audited on every read), atomic project slot enforcement, and immediate post-onboarding dashboard exploration paired with admin-verified project applications.

## Operating Context

- Dedicated web app at `app.decbricks.com`, separate from the public marketing site (`decbricks.com`), which hosts Terms of Service and Privacy Policy.
- Community discussions live in Discord; the portal links out rather than duplicating chat.
- Resumes are private PDFs (up to 5 MB) served via short-lived, audited 60-second signed URLs.

## Capabilities and Constraints

- **Onboarding & Verification:** Contributors complete onboarding (profile, skills, PDF resume, 18+ and legal/confidentiality consents) and immediately access the dashboard and non-draft project summaries. Admin verification grants a **Verified** badge and unlocks project applications and the contributor directory. Suspended accounts are blocked immediately.
- **Brief Isolation:** Confidential project briefs are readable only by assigned project team members (`lead`, `exec_pm`, `member`) or active admins via an audited RPC; brief text never appears in emails, notifications, logs, or non-member responses.
- **Slot Concurrency:** Each project enforces `member_slots` (1–10, default 3; Lead and EPM excluded) atomically under concurrent accepts.
- **Privacy & Compliance:** Per-field `hidden_fields` masking before search/filter execution, opt-in directory visibility, self-service JSON data export, and account + resume deletion.
- **Open Decisions:** Payout provider selection (Task 5.2) is deferred until Decbricks selects a processor; commercial web license for `FG Futurist` display font must be confirmed before production launch.

## Brand Commitments

- Brand name: **Decbricks** (`app.decbricks.com`).
- Existing brand assets: wordmark SVGs in `public/brand/` (`decbricks-wordmark-white.svg`, `decbricks-wordmark-black.svg`) and brand fonts in `public/fonts/` (`FG Futurist`, `Google Sans`, `BDO Grotesk`).
- Built on Astryx (`@astryxdesign/core` v0.7.35) with dark-first Cobalt Signal theme (`design.md` / `docs/DESIGN_HANDOFF.md`).

## Evidence on Hand

- Live local codebase with 78 passing RLS tests, 32 unit tests, 5 Playwright E2E tests (including confidential brief zero-leak network/DOM check), and `docs/DESIGN_HANDOFF.md`.
- Do not fabricate contributor counts, testimonials, or project metrics.

## Product Principles

1. **Immediate welcome, earned trust:** Let contributors explore the portal right after onboarding while reserving sensitive access and project applications for verified members.
2. **Confidentiality by default:** Protect client briefs and member resumes at the database and storage layer, never relying on UI hiding alone.
3. **Calm operational clarity:** Dense workflows (tables, rosters, applications, audit logs) prioritize legibility and predictability over decorative chrome.
4. **Right-sized for 500 members:** Avoid unnecessary infrastructure, queues, or speculative features.

## Accessibility & Inclusion

- Keyboard focus visibility on all interactive controls, semantic labels/error associations (`aria-describedby` / `aria-invalid`), `alt` text on images, and `prefers-reduced-motion: reduce` support.
