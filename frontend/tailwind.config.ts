import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      screens: {
        'xs': '420px',
      },
      colors: {
        background: '#06080F',
        foreground: '#F8FAFC',
        primary: {
          DEFAULT: '#0B101D',
          foreground: '#FFFFFF',
        },
        secondary: {
          DEFAULT: '#141D30',
          hover: '#1B2742',
          foreground: '#F8FAFC',
        },
        accent: {
          DEFAULT: '#00F0FF',
          hover: '#00D0DF',
          light: '#38E1FF',
          dark: '#0284C7',
          foreground: '#030712',
        },
        card: {
          DEFAULT: '#0D1424',
          foreground: '#F8FAFC',
        },
        muted: {
          DEFAULT: '#141D30',
          foreground: '#8B9BB4',
        },
        border: '#1E2B45',
        ring: '#00F0FF',
        status: {
          profit: '#10B981',
          expense: '#F43F5E',
          warning: '#F59E0B',
          info: '#00F0FF',
        },
      },
      fontFamily: {
        sans: ['Fira Sans', 'Vazirmatn', 'system-ui', 'sans-serif'],
        mono: ['Fira Code', 'monospace'],
        heading: ['Fira Code', 'Fira Sans', 'Vazirmatn', 'sans-serif'],
      },
      boxShadow: {
        'sm': 'var(--shadow-sm)',
        'md': 'var(--shadow-md)',
        'lg': 'var(--shadow-lg)',
        'xl': 'var(--shadow-xl)',
        'glow': '0 0 25px rgba(0, 240, 255, 0.4)',
        'glow-sm': '0 0 12px rgba(0, 240, 255, 0.25)',
      },
      spacing: {
        'xs': 'var(--space-xs)',
        'sm': 'var(--space-sm)',
        'md': 'var(--space-md)',
        'lg': 'var(--space-lg)',
        'xl': 'var(--space-xl)',
        '2xl': 'var(--space-2xl)',
        '3xl': 'var(--space-3xl)',
      },
    },
  },
  plugins: [],
};

export default config;
