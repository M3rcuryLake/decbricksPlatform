# Decbricks Contributor Platform (`app.decbricks.com`)

Vite 8 + React 19 + React Router 7 + Supabase + Tailwind v4 + Astryx contributor portal.

## Setup

```bash
npm ci
cp .env.example .env
npx -y supabase@3.6.0 start
npx -y supabase@3.6.0 status -o env \
  | sed -e 's/^API_URL=/VITE_SUPABASE_URL=/' \
        -e 's/^PUBLISHABLE_KEY=/VITE_SUPABASE_PUBLISHABLE_KEY=/' \
        -e 's/^SECRET_KEY=/SUPABASE_SECRET_KEY=/' > .env.test
npm run dev
```

## Scripts

- `npm run dev` — Vite dev server
- `npm run typecheck` — TypeScript strict check
- `npm run lint` — ESLint
- `npm run test:unit` — Unit tests (`tests/unit/`)
- `npm run test:rls` — Postgres RLS & concurrency tests (`tests/rls/`, requires local Supabase)
- `npm run test:e2e` — Playwright E2E tests (`tests/e2e/`)
- `npm run build` — Production build (`dist/`)
- `npx astryx doctor --built dist` — Astryx UI audit

## Docs

- [Build Plan](./docs/build-plan.md)
- [Design Handoff](./docs/DESIGN_HANDOFF.md)
- [Progress](./docs/PROGRESS.md)
