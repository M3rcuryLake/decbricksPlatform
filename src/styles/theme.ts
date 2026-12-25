import { defineTheme } from '@astryxdesign/core/theme'

export const decbricksTheme = defineTheme({
  name: 'decbricks',
  tokens: {
    '--color-background-body': ['#f8f9fb', '#0f0f11'],
    '--color-background-surface': ['#ffffff', '#141518'],
    '--color-background-card': ['#ffffff', '#15161a'],
    '--color-background-popover': ['#ffffff', '#1e2026'],
    '--color-background-muted': ['#f2f4f8', '#1c1d22'],
    '--color-background-inverted': ['#111318', '#ebebeb'],
    '--color-text-primary': ['#111318', '#f4f4f5'],
    '--color-text-secondary': ['#434956', '#a4a7b2'],
    '--color-text-disabled': ['#666e7d', '#70737f'],
    '--color-text-accent': ['#1d4ed8', '#60a5fa'],
    '--color-accent': ['#1d4ed8', '#3b82f6'],
    '--color-accent-muted': ['rgba(29, 78, 216, 0.08)', 'rgba(59, 130, 246, 0.14)'],
    '--color-on-accent': ['#ffffff', '#ffffff'],
    '--color-error': ['#dc2626', '#f87171'],
    '--color-text-error': ['#dc2626', '#f87171'],
    '--color-border-error': ['#dc2626', '#f87171'],
    '--color-overlay-hover': ['rgba(15, 23, 42, 0.05)', 'rgba(255, 255, 255, 0.055)'],
    '--color-overlay-pressed': ['rgba(15, 23, 42, 0.1)', 'rgba(255, 255, 255, 0.1)'],
    '--font-family-heading': "'FG Futurist', 'FG Futurist Fallback', -apple-system, BlinkMacSystemFont, sans-serif",
    '--font-family-body': "'Google Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
    '--font-family-code': 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
    '--font-size-xs': '0.75rem',
    '--font-size-sm': '0.875rem',
    '--font-size-base': '0.96875rem',
    '--font-size-lg': '1.15rem',
    '--font-size-xl': '1.45rem',
    '--font-size-2xl': '2.125rem',
    '--font-size-3xl': '2.5rem',
    '--size-element-sm': '34px',
    '--size-element-md': '40px',
    '--size-element-lg': '46px',
    '--radius-element': '10px',
    '--radius-container': '16px',
    '--radius-page': '28px',
    '--ease-standard': 'cubic-bezier(0.22, 1, 0.36, 1)',
    '--ease-entrance': 'cubic-bezier(0.22, 1, 0.36, 1)',
    '--ease-move': 'cubic-bezier(0.22, 1, 0.36, 1)',
  },
  components: {
    button: {
      base: {
        borderRadius: '10px',
        fontWeight: '500',
      },
      'variant:primary': {
        backgroundColor: 'light-dark(#242424, #ebebeb)',
        color: 'light-dark(#ffffff, #141416)',
      },
      'variant:secondary': {
        backgroundColor: 'light-dark(#ffffff, rgba(255, 255, 255, 0.045))',
        borderWidth: '1px',
        borderStyle: 'solid',
        borderColor: 'light-dark(rgba(15, 23, 42, 0.14), rgba(255, 255, 255, 0.12))',
      },
    },
    badge: {
      base: {
        fontWeight: '500',
        borderWidth: '1px',
        borderStyle: 'solid',
        borderColor: 'light-dark(rgba(15, 23, 42, 0.1), rgba(255, 255, 255, 0.12))',
      },
      'variant:success': {
        backgroundColor: 'light-dark(rgba(22, 163, 74, 0.1), rgba(34, 197, 94, 0.12))',
        borderColor: 'light-dark(rgba(22, 163, 74, 0.28), rgba(34, 197, 94, 0.28))',
        color: 'light-dark(#15803d, #86efac)',
      },
      'variant:info': {
        backgroundColor: 'light-dark(rgba(29, 78, 216, 0.1), rgba(59, 130, 246, 0.12))',
        borderColor: 'light-dark(rgba(29, 78, 216, 0.28), rgba(59, 130, 246, 0.28))',
        color: 'light-dark(#1d4ed8, #93c5fd)',
      },
      'variant:warning': {
        backgroundColor: 'light-dark(rgba(217, 119, 6, 0.1), rgba(245, 158, 11, 0.12))',
        borderColor: 'light-dark(rgba(217, 119, 6, 0.28), rgba(245, 158, 11, 0.28))',
        color: 'light-dark(#b45309, #fcd34d)',
      },
      'variant:error': {
        backgroundColor: 'light-dark(rgba(220, 38, 38, 0.1), rgba(248, 113, 113, 0.12))',
        borderColor: 'light-dark(rgba(220, 38, 38, 0.28), rgba(248, 113, 113, 0.28))',
        color: 'light-dark(#b91c1c, #fca5a5)',
      },
      'variant:neutral': {
        backgroundColor: 'light-dark(rgba(15, 23, 42, 0.05), rgba(255, 255, 255, 0.05))',
        borderColor: 'light-dark(rgba(15, 23, 42, 0.12), rgba(255, 255, 255, 0.11))',
        color: 'light-dark(#434956, #b4b6be)',
      },
      'variant:purple': {
        backgroundColor: 'light-dark(rgba(124, 58, 237, 0.1), rgba(168, 85, 247, 0.12))',
        borderColor: 'light-dark(rgba(124, 58, 237, 0.28), rgba(168, 85, 247, 0.28))',
        color: 'light-dark(#6d28d9, #d8b4fe)',
      },
    },
    card: {
      'variant:default': {
        backgroundColor: 'light-dark(#ffffff, #15161a)',
        borderWidth: '1px',
        borderStyle: 'solid',
        borderColor: 'light-dark(rgba(15, 23, 42, 0.08), rgba(255, 255, 255, 0.08))',
        boxShadow: 'light-dark(0 1px 2px rgba(15, 23, 42, 0.04), inset 0 1px 0 rgba(255, 255, 255, 0.045))',
      },
    },
    'text-input': {
      base: {
        backgroundColor: 'light-dark(#eff1f5, #101114)',
        borderColor: 'light-dark(rgba(15, 23, 42, 0.12), rgba(255, 255, 255, 0.1))',
      },
    },
    'side-nav': {
      base: {
        backgroundColor: 'light-dark(#f8f9fb, #111215)',
        borderRightWidth: '1px',
        borderRightStyle: 'solid',
        borderRightColor: 'light-dark(rgba(15, 23, 42, 0.08), rgba(255, 255, 255, 0.07))',
      },
    },
    'side-nav-item': {
      base: {
        borderRadius: '10px',
        fontWeight: '500',
        color: 'light-dark(#434956, #8f939f)',
      },
      selected: {
        backgroundColor: 'light-dark(rgba(29, 78, 216, 0.1), #22242a)',
        boxShadow: 'inset 0 1px 0 rgba(255, 255, 255, 0.05)',
        color: 'light-dark(#111318, #f4f4f5)',
      },
    },
    'side-nav-section': {
      base: {
        marginTop: '6px',
      },
    },
    'table-header-cell': {
      base: {
        backgroundColor: 'light-dark(#f2f4f8, #191a1f)',
      },
    },
  },
})

export default decbricksTheme
