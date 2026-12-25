# DecBricks UI Design Handoff — `app.decbricks.com` (Contributor Platform)

> **Purpose:** Portable visual design system and UI specification for **`app.decbricks.com`** (the separate contributor sign-in and portal project), derived directly from the live `decbricks.com` (`decbricksMigration`) codebase so both properties share one cohesive identity.
> **Scope:** Visual design, tokens, typography, layout/grid, core UI primitives (auth plates, inputs, buttons, navigation, cards, modals, badges), motion, accessibility, and brand assets. Framework/stack decisions are intentionally left open.
> **Out of Scope (Not Required):** Public marketing and legal pages—such as the Landing page (`/`), Terms of Service (`/terms`), Privacy Policy (`/privacy`), About, Guides, Journal, and Services pages—are **not required** in `app.decbricks.com`. Those live on `decbricks.com`; link out to `https://decbricks.com/terms` and `https://decbricks.com/privacy` from auth footers where needed.

---

## 1. Visual Direction & Theme Model

DecBricks uses a **dark-first, architectural editorial** UI language:

- **Canvas:** Deep charcoal (`#0f0f0f`), never pure `#000000`, paired with `#f2f2f2` / `#f4f4f5` primary ink.
- **Depth via hairlines & subtle plates:** Dark mode relies on `1px` low-opacity white hairlines (`rgba(255, 255, 255, 0.08)`) and subtle surface steps (`#141416` → `#1a1a1d` → `#222227`) rather than heavy drop shadows. Form cards use a soft dark gradient plate (`160deg, #1b1b1d → #141416`) with inset/recessed inputs (`#121214`).
- **Single interactive accent (Cobalt Signal):** `#3b82f6` in dark mode (`#1d4ed8` in light mode), reserved for focus rings, active highlights, and subtle interactive accents—never decorative gradients or glowing blobs.
- **Primary action contrast:** High-contrast monochrome inverse buttons (`#ebebeb` / `#f4f4f5` fill with `#171717` / `#111113` ink in dark mode).
- **Light-mode parity:** Full light-mode tokens are defined (`#f8f9fb` / `#ffffff` canvas, `#111318` / `#242424` ink) if `app.decbricks.com` supports a theme toggle.

---

## 2. Design Tokens (Copy-Paste CSS Variables)

### 2.1 Core System Tokens (`--svc-*`)
Source of truth: `src/styles/services-tokens.css`

```css
:root {
  /* Light mode surfaces */
  --svc-bg: #f8f9fb;
  --svc-surface: #ffffff;
  --svc-surface-raised: #f2f4f8;
  --svc-surface-active: #e9edf5;
  --svc-surface-inverse: #111318;

  /* Light mode ink (3-tier hierarchy) */
  --svc-ink: #111318;
  --svc-ink-secondary: #434956;
  --svc-ink-muted: #666e7d;
  --svc-ink-inverse: #f5f6f8;

  /* Hairlines */
  --svc-line: rgba(15, 23, 42, 0.1);
  --svc-line-strong: rgba(15, 23, 42, 0.2);

  /* Cobalt Signal accent */
  --svc-accent: #1d4ed8;
  --svc-accent-hover: #1e40af;
  --svc-accent-soft: rgba(29, 78, 216, 0.08);
  --svc-accent-line: rgba(29, 78, 216, 0.34);
  --svc-accent-ink: #ffffff;

  /* Overlays */
  --svc-scrim: rgba(15, 23, 42, 0.44);
  --svc-shadow-dialog: 0 24px 64px rgba(15, 23, 42, 0.18);

  /* Spacing (4px grid) */
  --svc-s-1: 4px;
  --svc-s-2: 8px;
  --svc-s-3: 12px;
  --svc-s-4: 16px;
  --svc-s-5: 20px;
  --svc-s-6: 24px;
  --svc-s-8: 32px;
  --svc-s-10: 40px;
  --svc-s-12: 48px;
  --svc-s-16: 64px;
  --svc-s-20: 80px;
  --svc-s-24: 96px;

  /* Container & nested radii */
  --svc-max: 1320px;
  --svc-margin: 24px;
  --svc-r-panel: 22px;
  --svc-r-card: 16px;
  --svc-r-control: 12px;
  --svc-r-keycap: 7px;

  /* Motion */
  --svc-ease: cubic-bezier(0.22, 1, 0.36, 1);
  --svc-dur-fast: 160ms;
  --svc-dur-base: 260ms;
}

html.dark {
  /* Dark mode surfaces (default) */
  --svc-bg: #0f0f0f;
  --svc-surface: #141416;
  --svc-surface-raised: #1a1a1d;
  --svc-surface-active: #222227;
  --svc-surface-inverse: #f4f4f5;

  /* Dark mode ink */
  --svc-ink: #f4f4f5;
  --svc-ink-secondary: #b4b6be;
  --svc-ink-muted: #828590;
  --svc-ink-inverse: #111113;

  /* Hairlines */
  --svc-line: rgba(255, 255, 255, 0.08);
  --svc-line-strong: rgba(255, 255, 255, 0.16);

  /* Cobalt Signal accent */
  --svc-accent: #3b82f6;
  --svc-accent-hover: #60a5fa;
  --svc-accent-soft: rgba(59, 130, 246, 0.12);
  --svc-accent-line: rgba(59, 130, 246, 0.44);
  --svc-accent-ink: #ffffff;

  /* Overlays */
  --svc-scrim: rgba(0, 0, 0, 0.68);
  --svc-shadow-dialog: 0 24px 64px rgba(0, 0, 0, 0.52);
}
```

### 2.2 Semantic Form, Validation & Navigation Tokens
Sources: `src/styles/contact.css`, `src/styles/nav.css`, `src/styles/search-window.css`

| Token | Light Mode | Dark Mode (Default) | Usage |
| :--- | :--- | :--- | :--- |
| `--primary` | `#242424` | `#ebebeb` | Primary CTA fill |
| `--primary-foreground` | `#ffffff` | `#171717` | Primary CTA text |
| `--popover` | `#ffffff` | `#1c1c1c` | Dropdowns, menus, popovers |
| `--input` | `#dee1e6` | `rgba(255, 255, 255, 0.15)` | Control borders |
| `--ring` | `rgba(15, 35, 75, 0.28)` | `rgba(242, 242, 242, 0.28)` | Soft focus ring |
| `--destructive` | `#dc2626` | `#f87171` | Validation errors, invalid field border |
| `--nav-glass` | `rgba(244, 244, 244, 0.72)` | `rgba(23, 23, 23, 0.72)` | Sticky frosted top bar |
| `--pb-bg` | — | `#27272a` | Command palette / quick-switcher shell |
| `--pb-menu` | — | `#323236` | Command palette elevated menu |

---

## 3. Typography

### 3.1 Font Families
Source: `src/styles/global.css`

1. **Display (`FG Futurist`):** Used for `h1`, `h2`, `h4`, and hero/auth page titles.
   - Weights: `400` (`FG_FuturistTRIAL-Regular.woff2`), `500` (`FG_FuturistTRIAL-Medium.woff2`).
   - Metric-adjusted fallback (`FG Futurist Fallback`): `Arial / Liberation Sans / DejaVu Sans / Helvetica Neue / Roboto` with `size-adjust: 115%; ascent-override: 85.22%; descent-override: 22.09%; line-gap-override: 0%;`.
2. **UI & Body (`Google Sans`):** Used for all body copy, labels, buttons, navigation, and forms (`GoogleSans-Latin.woff2`, variable `400–700`).
3. **Optional Variable Accent (`BDO Grotesk`):** Available (`BDOGrotesk-VF.woff2`, `300–900`).
4. **Monospace:** `ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace` with `font-variant-numeric: tabular-nums` for codes, OTPs, timestamps, commit hashes, and status counters.

### 3.2 Type Scale & Rules

| Role | Font Family | Size | Weight | Line Height | Tracking | Notes |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Page / Auth Display (`h1`)** | `FG Futurist` | `clamp(2.25rem, 4vw, 3.5rem)` (or `72px` hero) | `500` (`700` on large hero) | `1.02–1.08` | `-0.02em` | `text-wrap: balance` |
| **Section Heading (`h2`)** | `FG Futurist` | `clamp(1.625rem, 2.6vw, 2.375rem)` | `500` | `1.12` | `-0.02em` | — |
| **Card / Panel Title (`h3`)** | `Google Sans` | `1.125rem` (`18px`) | `500` | `1.3` | `0` | — |
| **Lead Copy** | `Google Sans` | `clamp(1.125rem, 1.55vw, 1.375rem)` | `400–500` | `1.45–1.5` | `0` | Color: `--svc-ink-secondary` or `rgba(242, 242, 242, 0.78)` |
| **Body** | `Google Sans` | `1rem` (`16px`) | `400` | `1.55` | `0` | Color: `--svc-ink-secondary` |
| **Form Label / Button / Input** | `Google Sans` | `0.875rem` (`14px`) | `500` (labels/btns), `400` (inputs) | `1.15–1.5` | `0` | — |
| **Meta / Helper / Error** | `Google Sans` | `0.75rem–0.875rem` (`12–14px`) | `400–500` | `1.2–1.4` | `0` | Errors use `--destructive` |
| **Mono / IDs / Keycaps** | `ui-monospace` | `0.8125rem` (`13px`) | `500–600` | `1.4` | `0` | `font-variant-numeric: tabular-nums` |

---

## 4. Layout, Grid & Breakpoints

### 4.1 Page Measure
- **Max container width:** `1320px` (`--svc-max` / `--page-max`)
- **Horizontal page margin:** `24px` desktop (`>= 810px`), `8px` mobile (`< 810px`)
- **Inner gutter:** `14px`
- **Formula:** `width: calc(100% - 2 * var(--page-margin)); max-width: 1320px; margin-inline: auto;`

### 4.2 Responsive Breakpoints
Consistent breakpoints across `decbricks.com`:
- `639px` / `640px` (`sm`): Small mobile → large mobile / compact tablet
- `768px` (`md`): Tablet portrait (nav margin switches from `8px` to `24px`)
- `809px` / `810px`: Major mobile ↔ tablet/desktop layout switch (margins, stacked → multi-column)
- `1024px` (`lg`): Split grids (`1fr 520px` or `repeat(2, minmax(0, 1fr))` with `4rem` gap)
- `1200px` / `1280px` (`xl`): Full desktop multi-column grids

### 4.3 Recommended Layouts for `app.decbricks.com`
1. **Sign-In / Auth Screen (`/login`, `/verify`, `/invite`):**
   - **Option A (Split Editorial — matches `Contact.astro`):** 2-column grid on `>= 1024px` (`minmax(0, 1fr) minmax(0, 520px)`, `gap: 4rem`), left column holds `FG Futurist` title + contributor program summary + avatar stack/trust badge; right column holds the `28px`-radius dark plate sign-in card. Collapses to 1 column on `< 1024px`.
   - **Option B (Focused Centered Plate):** Full-height `100svh` `#0f0f0f` canvas with centered `max-width: 440px` auth plate (`border-radius: 28px`, `padding: 2.25rem`), DecBricks logo mark above, and minimal footer links below.
2. **Contributor App Shell (Post Sign-In):**
   - Sticky `64px` frosted top bar (`border-radius: 16px`, `top: 8px`) with DecBricks logo, workspace/portal switcher, command palette trigger (`⌘K`), and contributor avatar menu.
   - Main content inside `1320px` measure using `.svc-frame` (`border-radius: 22px`, `1px solid var(--svc-line)`, `#141416` surface) for panels and `16px`-radius nested cards.

---

## 5. Core UI Primitives

### 5.1 Top Navigation Bar (`nav.css`)
- **Geometry:** Sticky (`top: 8px`), `height: 64px`, `border-radius: 16px`, `padding-inline: 14px`, `gap: 16px`.
- **Surface (Dark):** `rgba(23, 23, 23, 0.72)` with `backdrop-filter: blur(12px)` and `box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.06)`.
- **Constraint:** Do not place `backdrop-filter` over continuously redrawing WebGL/animated `<canvas>` elements.

### 5.2 Auth / Form Plate (`contact.css`)
- **Outer card (`.contact-form-surface`):**
  - `border-radius: 28px`
  - `padding: 2.25rem` (`36px`, reduce to `1.5rem` on `< 640px`)
  - Dark mode: `border: 1px solid rgba(255, 255, 255, 0.06); background: linear-gradient(160deg, #1b1b1d, #141416); box-shadow: 0 20px 44px -16px rgba(0, 0, 0, 0.78);`
  - Light mode: `border: 1px solid rgba(15, 35, 75, 0.04); background: linear-gradient(145deg, #f5f6f9, #e9ecf1); box-shadow: 12px 12px 28px rgba(15, 35, 75, 0.1), -10px -10px 24px rgba(255, 255, 255, 0.85);`

### 5.3 Form Inputs & Validation (`contact.css`)
- **Field spacing:** `gap: 0.5rem` (`8px`) between label and control, `margin-bottom: 1rem` (`16px`) between fields.
- **Label:** `14px`, `font-weight: 500`, color `--svc-ink`. Required asterisk uses `--destructive` (`#f87171` dark).
- **Input wrapper (`.contact-control`):**
  - `border-radius: 12px` (`0.75rem`)
  - Dark mode: `background: #121214; border: 1px solid rgba(255, 255, 255, 0.04); box-shadow: inset 0 2px 6px rgba(0, 0, 0, 0.65);`
  - Light mode: `background: #eff1f5; box-shadow: inset 4px 4px 8px rgba(15, 35, 75, 0.09), inset -4px -4px 8px rgba(255, 255, 255, 0.85);`
- **Input element:** `height: 34px` (`2.125rem`) for compact forms or `40–44px` for standalone auth inputs; `padding-inline: 12px`; `font-size: 14px`; placeholder at `72%` of `--svc-ink-muted`.
- **Invalid state:** Border switches to `color-mix(in oklab, var(--destructive) 55%, transparent)`; helper text appears below in `12px` `--destructive` (`#f87171`).

### 5.4 Buttons (`contact.css`, `about-hero.css`, `services.css`)
Use two heights consistently: `36px` (compact nav/inline/form) and `44px` (primary hero/auth CTA). `border-radius: 12px`, `font-size: 14px–15px`, `font-weight: 500`, `gap: 6px–8px`.

| Variant | Dark Fill | Dark Text | Dark Border | Hover / Active |
| :--- | :--- | :--- | :--- | :--- |
| **Primary** | `#ebebeb` (`--primary`) | `#171717` | `#ebebeb` | `90%` opacity on hover; `scale(0.985)` press |
| **Secondary / Outline** | `rgba(255, 255, 255, 0.06)` or `#141416` | `#f4f4f5` | `rgba(255, 255, 255, 0.16)` | Background `#1a1a1d`, border `--svc-accent-line` |
| **Ghost / Tactile** | `linear-gradient(160deg, #1e1e21, #161618)` | `#f4f4f5` | `rgba(255, 255, 255, 0.06)` | `0 4px 12px rgba(0,0,0,0.55)` |
| **Accent (Optional)** | `#3b82f6` (`--svc-accent`) | `#ffffff` | `transparent` | `#60a5fa` (`--svc-accent-hover`) |

- **Focus-visible (all interactive elements):** `outline: 2px solid var(--svc-accent); outline-offset: 2px;`

### 5.5 Badges, Keycaps & Cards
- **Status / Program Badge (`.about-hero-badge`):** `min-height: 32px`, `padding: 4px 12px`, `border-radius: 6px`, `border: 1px solid rgba(255, 255, 255, 0.16)`, `background: rgba(255, 255, 255, 0.06)`, `14px` weight `500`.
- **Keycap (`.svc-kbd`):** `min-width: 22px`, `height: 22px`, `padding-inline: 5px`, `border-radius: 7px`, `border: 1px solid var(--svc-line-strong)`, `background: var(--svc-surface-raised)`, monospace `13px`.
- **App Panel / Card (`.svc-frame`):** `border: 1px solid var(--svc-line)`, `border-radius: 22px` (panel) or `16px` (nested card), `background: var(--svc-surface)` (`#141416`).

---

## 6. Motion, Accessibility & Performance Rules

- **Easing curves:**
  - Standard / reveal: `cubic-bezier(0.22, 1, 0.36, 1)` (`--svc-ease`, `160ms` fast, `260ms` base)
  - Micro-press / menus: `cubic-bezier(0.23, 1, 0.32, 1)` (`--pb-ease-out`)
- **Micro-interactions:** Subtle `scale(0.985)` on button press; `150ms–160ms` color/border transitions on hover.
- **Reduced motion:** Every animated component must respect `@media (prefers-reduced-motion: reduce)` by disabling transforms/transitions and showing content immediately.
- **Accessibility minimums:**
  - All `<img>` require `alt` (`alt=""` if decorative).
  - Icon-only buttons (e.g., password visibility toggle, close modal, OAuth icon button) require `aria-label`.
  - Form errors must be linked via `aria-describedby` and `aria-invalid="true"`.
  - Visible `2px` focus rings on all keyboard-focusable controls.

---

## 7. Brand Assets to Copy from `decbricksMigration`

Copy these exact files into the `app.decbricks.com` project:

| Asset | Source Path in This Repo | Usage in `app.decbricks.com` |
| :--- | :--- | :--- |
| **Display Font (Medium)** | `src/assets/Fonts/FG_FuturistTRIAL-Medium.woff2` | Headings (`h1`, `h2`) — preload in `<head>` |
| **Display Font (Regular)** | `src/assets/Fonts/FG_FuturistTRIAL-Regular.woff2` | Secondary display headings |
| **UI Font** | `src/assets/Fonts/GoogleSans-Latin.woff2` | Body, forms, buttons, nav — preload in `<head>` |
| **Variable Font (Optional)** | `src/assets/Fonts/BDOGrotesk-VF.woff2` | Accent / editorial display |
| **Favicon / Logo Mark** | `src/assets/nav/logo.webp` | Browser favicon + top-left nav mark |
| **Wordmark SVG** | `src/assets/footer/logo-wordmark.svg` | Auth header / footer brand lockup |
| **Contributor Visuals (Optional)** | `src/assets/contributers/spotlight-health-chart-glow.webp`, `spotlight-health-scores-glow.webp`, `spotlight-theme-switch.webm` | Split-screen auth showcase / onboarding preview |

---

## 8. Sign-In Flow Checklist for `app.decbricks.com`

- [ ] Dark-first `#0f0f0f` canvas with `FG Futurist` heading + `Google Sans` UI copy.
- [ ] `28px`-radius gradient auth plate (`#1b1b1d → #141416`) with `12px`-radius recessed `#121214` inputs.
- [ ] High-contrast `#ebebeb` primary submit button (`36px` or `44px` height, `12px` radius) + `#141416` / `rgba(255,255,255,0.16)` secondary OAuth buttons (GitHub / Google).
- [ ] Inline field validation (`#f87171` border + `12px` error message linked with `aria-describedby`).
- [ ] `2px solid #3b82f6` `:focus-visible` ring on every input, link, and button.
- [ ] `prefers-reduced-motion: reduce` support and preloaded `.woff2` fonts (`font-display: swap`).
