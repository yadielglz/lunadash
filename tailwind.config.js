// `bg-[var(--x)]/10` compiles to nothing in Tailwind 3, so anything that needs a
// tint must go through one of these named colors: `bg-accent/10`.
const token = (name) => `color-mix(in srgb, var(${name}) calc(<alpha-value> * 100%), transparent)`

/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Red Hat Text Variable"', 'system-ui', '-apple-system', '"Segoe UI"', 'sans-serif'],
        display: ['"Red Hat Display Variable"', '"Red Hat Text Variable"', 'system-ui', 'sans-serif'],
        mono: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'Consolas', 'monospace'],
      },
      fontSize: {
        '2xs': ['0.75rem', { lineHeight: '1rem' }],
        xs: ['0.8125rem', { lineHeight: '1.15rem' }],
        sm: ['0.9rem', { lineHeight: '1.3rem' }],
      },
      colors: {
        accent: token('--accent'),
        surface: {
          DEFAULT: token('--surface'),
          2: token('--surface-2'),
          3: token('--surface-3'),
          solid: token('--surface-solid'),
        },
        border: token('--border'),
        danger: token('--status-danger'),
      },
      borderRadius: {
        sm: '4px',
        DEFAULT: '6px',
        md: '6px',
        lg: '8px',
        xl: '10px',
        '2xl': '14px',
        '3xl': '20px',
      },
      boxShadow: {
        card: 'var(--shadow-card, 0 1px 3px rgba(0,0,0,0.08), 0 8px 24px -4px rgba(0,0,0,0.06))',
        float: 'var(--shadow-float, 0 16px 40px -8px rgba(0,0,0,0.18), 0 2px 8px rgba(0,0,0,0.08))',
        modal: 'var(--shadow-modal, 0 25px 60px -15px rgba(0,0,0,0.35))',
      },
    },
  },
  plugins: [],
}
