import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      screens: {
        'xs': '480px',
      },
      colors: {
        background: '#030712',
        foreground: '#F8FAFC',
        primary: {
          DEFAULT: '#0B0F19',
          foreground: '#FFFFFF',
        },
        secondary: {
          DEFAULT: '#1E293B',
          foreground: '#FFFFFF',
        },
        accent: {
          DEFAULT: '#6366F1',
          hover: '#4F46E5',
          light: '#818CF8',
          foreground: '#FFFFFF',
        },
        card: {
          DEFAULT: '#0F172A',
          foreground: '#F8FAFC',
        },
        muted: {
          DEFAULT: '#1E293B',
          foreground: '#94A3B8',
        },
        border: '#334155',
        ring: '#6366F1',
        status: {
          profit: '#10B981',
          expense: '#F43F5E',
          warning: '#F59E0B',
          info: '#06B6D4',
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
        'glow': '0 0 20px rgba(99, 102, 241, 0.35)',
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
