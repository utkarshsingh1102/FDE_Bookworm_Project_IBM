/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: { sans: ['"IBM Plex Sans"', 'system-ui', 'sans-serif'] },
      colors: {
        bg: 'rgb(var(--c-bg) / <alpha-value>)',
        nav: 'rgb(var(--c-nav) / <alpha-value>)',
        surface: 'rgb(var(--c-surface) / <alpha-value>)',
        field: 'rgb(var(--c-field) / <alpha-value>)',
        line: 'rgb(var(--c-line) / <alpha-value>)',
        fg: 'rgb(var(--c-fg) / <alpha-value>)',
        muted: 'rgb(var(--c-muted) / <alpha-value>)',
        link: 'rgb(var(--c-link) / <alpha-value>)',
        primary: { DEFAULT: '#0f62fe', hover: '#0353e9' },
        badge: '#fa4d56',
        ok: '#24a148',
      },
    },
  },
  plugins: [],
};
