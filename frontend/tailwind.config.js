const token = (name) => `rgb(var(--color-${name}-rgb) / <alpha-value>)`
const ink = token('foreground')
const paper = token('background')
const sand = token('sand')

/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    // Square corners everywhere; only rounded-full stays round.
    borderRadius: {
      none: '0',
      sm: '0',
      DEFAULT: '0',
      md: '0',
      lg: '0',
      xl: '0',
      '2xl': '0',
      '3xl': '0',
      full: '9999px',
    },
    extend: {
      // rgb(var(--x-rgb) / <alpha-value>) keeps opacity modifiers working.
      colors: {
        primary: { DEFAULT: ink, foreground: paper },
        secondary: { DEFAULT: sand, foreground: ink },
        accent: { DEFAULT: ink, foreground: paper },
        background: paper,
        foreground: ink,
        card: { DEFAULT: token('card'), foreground: ink },
        muted: { DEFAULT: sand, foreground: token('muted-foreground') },
        border: token('border'),
        stone: token('stone'),
        sand,
        destructive: { DEFAULT: token('destructive'), foreground: token('on-destructive') },
        ring: ink,
        // Black in light mode, cream in dark: footer and ticket.
        panel: { DEFAULT: ink, foreground: paper },
        'brand-navy': '#0c0c0b',
      },
      fontFamily: {
        sans: ['var(--font-sans)'],
        serif: ['var(--font-serif)'],
        mono: ['ui-monospace', 'monospace'],
      },
      boxShadow: {
        DEFAULT: 'none',
        sm: 'none',
        md: 'none',
        lg: 'none',
        xl: 'none',
        '2xl': 'none',
      },
      spacing: {
        xs: 'var(--space-xs)',
        sm: 'var(--space-sm)',
        md: 'var(--space-md)',
        lg: 'var(--space-lg)',
        xl: 'var(--space-xl)',
        '2xl': 'var(--space-2xl)',
        '3xl': 'var(--space-3xl)',
      },
    },
  },
  plugins: [],
}
