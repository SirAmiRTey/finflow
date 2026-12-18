import type { Config } from 'tailwindcss';

const token =
  (cssVar: string) =>
  ({ opacityValue }: { opacityValue?: string }) => {
    if (opacityValue === undefined) return `var(${cssVar})`;
    const num = Number(opacityValue);
    if (!Number.isNaN(num)) {
      return num >= 1
        ? `var(${cssVar})`
        : `color-mix(in oklab, var(${cssVar}) ${Math.round(num * 1000) / 10}%, transparent)`;
    }
    return `var(${cssVar})`;
  };

const config: Config = {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      screens: {
        xs: '420px',
      },
      colors: {
        // Tier-2 Semantic Tokens
        canvas: token('--color-bg-canvas'),
        surface: token('--color-bg-surface'),
        elevated: token('--color-bg-elevated'),
        sunken: token('--color-bg-sunken'),
        hover: token('--color-bg-hover'),

        subtle: token('--color-border-subtle'),
        strong: token('--color-border-strong'),
        separator: token('--color-separator'),

        accent: {
          DEFAULT: token('--color-accent-text'),
          solid: token('--color-accent-solid'),
          'solid-hover': token('--color-accent-solid-hover'),
          subtle: token('--color-accent-subtle'),
          border: token('--color-accent-border'),
          text: token('--color-accent-text'),
          // Backward-compatible aliases
          hover: token('--color-accent-solid-hover'),
          light: token('--color-accent-text'),
          dark: token('--color-accent-solid'),
          foreground: token('--color-text-on-accent'),
        },

        income: {
          DEFAULT: token('--color-income-text'),
          subtle: token('--color-income-subtle'),
          border: token('--color-income-border'),
          solid: token('--color-income-solid'),
          text: token('--color-income-text'),
        },

        expense: {
          DEFAULT: token('--color-expense-text'),
          subtle: token('--color-expense-subtle'),
          border: token('--color-expense-border'),
          solid: token('--color-expense-solid'),
          text: token('--color-expense-text'),
        },

        warning: {
          DEFAULT: token('--color-warning-text'),
          subtle: token('--color-warning-subtle'),
          border: token('--color-warning-border'),
          solid: token('--color-warning-solid'),
          text: token('--color-warning-text'),
        },

        // Backward-compatible aliases pointing to Calm Wealth Slate CSS variables
        background: token('--color-bg-canvas'),
        foreground: token('--color-text-primary'),
        card: {
          DEFAULT: token('--color-bg-surface'),
          foreground: token('--color-text-primary'),
        },
        border: token('--color-border-default'),
        ring: token('--color-ring'),
        destructive: {
          DEFAULT: token('--color-expense-text'),
          foreground: token('--color-text-on-accent'),
        },
        status: {
          profit: token('--color-income-text'),
          expense: token('--color-expense-text'),
          warning: token('--color-warning-text'),
          info: token('--color-accent-text'),
        },
      },
      backgroundColor: {
        canvas: token('--color-bg-canvas'),
        surface: token('--color-bg-surface'),
        elevated: token('--color-bg-elevated'),
        sunken: token('--color-bg-sunken'),
        hover: token('--color-bg-hover'),
        background: token('--color-bg-canvas'),
        card: token('--color-bg-surface'),
        secondary: {
          DEFAULT: token('--color-bg-elevated'),
          hover: token('--color-bg-hover'),
        },
        muted: token('--color-bg-elevated'),
      },
      textColor: {
        primary: token('--color-text-primary'),
        secondary: token('--color-text-secondary'),
        muted: {
          DEFAULT: token('--color-text-muted'),
          foreground: token('--color-text-muted'),
        },
        disabled: token('--color-text-disabled'),
        'on-accent': token('--color-text-on-accent'),
        foreground: token('--color-text-primary'),
      },
      borderColor: {
        DEFAULT: token('--color-border-default'),
        subtle: token('--color-border-subtle'),
        default: token('--color-border-default'),
        strong: token('--color-border-strong'),
        separator: token('--color-separator'),
        border: token('--color-border-default'),
      },
      fontFamily: {
        sans: ['Fira Sans', 'Vazirmatn', 'system-ui', 'sans-serif'],
        mono: ['Fira Code', 'monospace'],
        heading: ['Fira Code', 'Fira Sans', 'Vazirmatn', 'sans-serif'],
      },
      boxShadow: {
        sm: 'var(--shadow-sm)',
        md: 'var(--shadow-md)',
        lg: 'var(--shadow-lg)',
        xl: 'var(--shadow-xl)',
        // Calm elevation replacements (no neon glow)
        glow: 'var(--shadow-md)',
        'glow-sm': 'var(--shadow-sm)',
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
};

export default config;
