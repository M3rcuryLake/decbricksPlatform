import { defineTheme } from '@astryxdesign/core/theme'

export const decbricksTheme = defineTheme({
  name: 'decbricks',
  tokens: {
    '--color-background-body': ['#f8f9fb', '#0f0f0f'],
    '--color-background-surface': ['#ffffff', '#141416'],
    '--color-background-card': ['#ffffff', '#141416'],
    '--color-background-popover': ['#ffffff', '#1c1c1c'],
    '--color-background-muted': ['#f2f4f8', '#1a1a1d'],
    '--color-background-inverted': ['#111318', '#ebebeb'],
    '--color-text-primary': ['#111318', '#f4f4f5'],
    '--color-text-secondary': ['#434956', '#b4b6be'],
    '--color-text-disabled': ['#666e7d', '#828590'],
    '--color-text-accent': ['#1d4ed8', '#60a5fa'],
    '--color-accent': ['#1d4ed8', '#3b82f6'],
    '--color-accent-muted': ['rgba(29, 78, 216, 0.08)', 'rgba(59, 130, 246, 0.14)'],
    '--color-on-accent': ['#ffffff', '#ffffff'],
    '--color-error': ['#dc2626', '#f87171'],
    '--color-text-error': ['#dc2626', '#f87171'],
    '--color-border-error': ['#dc2626', '#f87171'],
    '--color-overlay-hover': ['rgba(15, 23, 42, 0.05)', 'rgba(255, 255, 255, 0.06)'],
    '--color-overlay-pressed': ['rgba(15, 23, 42, 0.1)', 'rgba(255, 255, 255, 0.12)'],
    '--font-family-heading': "'FG Futurist', 'FG Futurist Fallback', -apple-system, BlinkMacSystemFont, sans-serif",
    '--font-family-body': "'Google Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
    '--font-family-code': 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
    '--radius-element': '12px',
    '--radius-container': '16px',
    '--radius-page': '28px',
  },
})

export default decbricksTheme
