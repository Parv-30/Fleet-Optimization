/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        // rgb(var(--x-rgb) / <alpha-value>) -- not var(--color-x) directly --
        // so Tailwind's opacity modifiers (bg-primary/95, text-accent/10,
        // etc.) can actually composite an alpha channel. A bare hex custom
        // property has no way to carry <alpha-value>, so those modifiers
        // silently resolved to fully transparent before this change (see
        // index.css for the RGB-triplet variables and the bug they fix).
        primary: {
          DEFAULT: 'rgb(var(--color-primary-rgb) / <alpha-value>)',
          foreground: 'rgb(var(--color-on-primary-rgb) / <alpha-value>)',
        },
        secondary: {
          DEFAULT: 'rgb(var(--color-secondary-rgb) / <alpha-value>)',
          foreground: 'rgb(var(--color-on-secondary-rgb) / <alpha-value>)',
        },
        accent: {
          DEFAULT: 'rgb(var(--color-accent-rgb) / <alpha-value>)',
          foreground: 'rgb(var(--color-on-accent-rgb) / <alpha-value>)',
        },
        background: 'rgb(var(--color-background-rgb) / <alpha-value>)',
        foreground: 'rgb(var(--color-foreground-rgb) / <alpha-value>)',
        card: {
          DEFAULT: 'rgb(var(--color-card-rgb) / <alpha-value>)',
          foreground: 'rgb(var(--color-card-foreground-rgb) / <alpha-value>)',
        },
        muted: {
          DEFAULT: 'rgb(var(--color-muted-rgb) / <alpha-value>)',
          foreground: 'rgb(var(--color-muted-foreground-rgb) / <alpha-value>)',
        },
        border: 'rgb(var(--color-border-rgb) / <alpha-value>)',
        destructive: {
          DEFAULT: 'rgb(var(--color-destructive-rgb) / <alpha-value>)',
          foreground: 'rgb(var(--color-on-destructive-rgb) / <alpha-value>)',
        },
        ring: 'rgb(var(--color-ring-rgb) / <alpha-value>)',
        // Theme-invariant brand navy for full-bleed bands (hero scrim, stat
        // bar, CTA band) that must stay dark navy in both light and dark
        // mode -- see index.css for why --color-primary is wrong for this.
        'brand-navy': 'rgb(var(--color-brand-navy-rgb) / <alpha-value>)',
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
        mono: ['"Fira Code"', 'ui-monospace', 'monospace'],
      },
      boxShadow: {
        sm: 'var(--shadow-sm)',
        md: 'var(--shadow-md)',
        lg: 'var(--shadow-lg)',
        xl: 'var(--shadow-xl)',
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
