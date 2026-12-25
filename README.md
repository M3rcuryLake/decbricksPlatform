# Decbricks Contributor Platform (`app.decbricks.com`)

Vetted contributor workspace for Decbricks built with **Vite 8**, **React 19**, **React Router 7**, **TypeScript**, **Tailwind CSS v4**, **Astryx**, and **Supabase** (Postgres 17 + RLS + Auth + Storage + Edge Functions).

## Directory Structure

```text
├── public/
│   ├── brand/                 # Decbricks SVG wordmarks (white / black)
│   └── fonts/                 # FG Futurist, Google Sans, BDO Grotesk (.woff2)
├── src/
│   ├── main.tsx               # App bootstrap (<Theme>, <LayerProvider>, <ErrorBoundary>)
│   ├── App.tsx                # Lazy-loaded route tree & access guards
│   ├── styles/
│   │   ├── index.css          # Tailwind v4 + Astryx CSS layers, @font-face, utilities
│   │   ├── theme.ts           # Dark-first Cobalt Signal Astryx theme source
│   │   └── decbricks.*        # Compiled theme artifacts (`npm run theme:build`)
│   ├── components/
│   │   ├── guards/            # RequireSession, RequireActive, RequireStaff, RequireAdmin
│   │   ├── icons/             # NavIcons (incl. Simple Icons), EmptyIcons
│   │   ├── layout/            # Layout (AppShell + top bar), Sidebar, PageTransition
│   │   └── ui/                # BrandMark, ErrorBoundary, Skeletons, Turnstile, VerifiedBadge
│   ├── lib/                   # Supabase client, AuthProvider, validation, routing, sync helpers
│   └── pages/
│       ├── auth/              # Login, Signup, Reset
│       ├── onboarding/        # Onboarding, Status
│       ├── workspace/         # Home, Projects, ProjectDetail, MyProjects
│       ├── community/         # Contributors, PublicProfile (/u/:handle), Notifications
│       ├── account/           # Profile (/me), Settings, Help
│       └── admin/             # AdminUsers, AdminProjects, AdminAudit
├── supabase/
│   ├── config.jsonc           # Local Supabase config (OAuth, TOTP MFA, manual linking)
│   ├── migrations/            # Ordered SQL migrations (tables, grants, RLS, RPCs)
│   ├── functions/             # Edge Functions (auth-sign-in, send-email, sign-resume-url, export-my-data, delete-my-account)
│   └── seed.sql               # Starter skills
├── tests/
│   ├── unit/                  # Vitest unit tests
│   ├── rls/                   # Vitest Postgres RLS & concurrency tests (12 personas)
│   └── e2e/                   # Playwright E2E, brief-leak, CLS & responsive tests
├── docs/                      # Build plan, design handoff, restore runbook, progress, credits
├── vercel.json                # Production security headers, immutable asset cache, SPA rewrite
└── playwright.config.ts
```

## Requirements

- **Node.js `>= 22.13.0`** (`nvm use 22`)
- **Docker** (for local Supabase Postgres / Auth / Storage)

## Local Development

```bash
cp .env.example .env.local
npm install
npx -y supabase@3.6.0 start
npx -y supabase@3.6.0 db reset
npm run seed:dev
npm run dev
```

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start Vite dev server |
| `npm run theme:build` | Compile `src/styles/theme.ts` via Astryx |
| `npm run typecheck` | Strict TypeScript check (`tsc -b`) |
| `npm run lint` | ESLint check (0 warnings allowed) |
| `npm run test:unit` | Run unit tests |
| `npm run test:rls` | Run Postgres RLS & concurrency suite (requires local Supabase) |
| `npm run test:e2e` | Run Playwright E2E suite (requires `npm run build`) |
| `npm run verify` | Full local verification gate (`typecheck`, `lint`, `test:unit`, `build`, `astryx doctor`) |
