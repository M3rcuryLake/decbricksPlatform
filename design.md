# Decbricks Contributor Platform — Design System (`design.md`)

Locked visual contract for `app.decbricks.com` (derived from `docs/DESIGN_HANDOFF.md` and `docs/build-plan.md` §4).

## Mode & Palette (Dark-First Cobalt Signal)

- **Canvas (`--color-background-body`):** `#0f0f0f` (light: `#f8f9fb`)
- **Surface / Card (`--color-background-surface`, `--color-background-card`):** `#141416` (light: `#ffffff`)
- **Raised / Popover (`--color-background-popover`):** `#1c1c1c` (light: `#ffffff`)
- **Primary Ink (`--color-text-primary`):** `#f4f4f5` (light: `#111318`)
- **Secondary Ink (`--color-text-secondary`):** `#b4b6be` (light: `#434956`)
- **Muted / Disabled Ink (`--color-text-disabled`):** `#828590` (light: `#666e7d`)
- **Hairline Border (`--color-border-primary`):** `rgba(255, 255, 255, 0.08)` (light: `rgba(15, 23, 42, 0.1)`)
- **Strong Border:** `rgba(255, 255, 255, 0.16)` (light: `rgba(15, 23, 42, 0.2)`)
- **Primary CTA (Monochrome Inverse):** `#ebebeb` fill with `#171717` ink (light: `#242424` / `#ffffff`)
- **Accent (Cobalt Signal):** `#3b82f6` (`#60a5fa` hover, light `#1d4ed8`) — focus rings, active nav markers, subtle links only.
- **Destructive:** `#f87171` (light: `#dc2626`)

## Typography

- **Display (`h1`, `h2`, auth headings):** `'FG Futurist', 'FG Futurist Fallback', sans-serif` (`public/fonts/FG_FuturistTRIAL-Medium.woff2` / `Regular.woff2`)
- **UI & Body:** `'Google Sans', -apple-system, BlinkMacSystemFont, sans-serif` (`public/fonts/GoogleSans-Latin.woff2`)
- **Monospace:** `ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace` with `tabular-nums` for handles, IDs, timestamps, slot counts.

## Brand Assets

- Dark surfaces: `/brand/decbricks-wordmark-white.svg`
- Light surfaces / emails: `/brand/decbricks-wordmark-black.svg`
- Never retype the brand wordmark as plain text.

## Astryx & Layout Rules

- Use Astryx components (`@astryxdesign/core`) for all layout, navigation, forms, tables, modals, and status indicators.
- No raw `<div>`/`<span>` layout wrappers, no inline `style={{...}}`, no hardcoded hex/px Tailwind arbitrary classes.
- Every UI change must pass `npx astryx doctor --built dist`, `/hallmark audit`, and `/unslop`.

## Banned Patterns

- Gradient text or gradient CTA buttons
- Glowing blobs or ambient neon shadows
- Emoji icons
- Uppercase tracked micro-labels
- Invented placeholder stats or fake metrics
