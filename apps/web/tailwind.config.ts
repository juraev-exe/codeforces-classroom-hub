import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        sans: [
          '-apple-system',
          'BlinkMacSystemFont',
          '"SF Pro Display"',
          '"SF Pro Text"',
          '"Inter"',
          'system-ui',
          'sans-serif',
        ],
        mono: [
          '"SF Mono"',
          '"JetBrains Mono"',
          '"Fira Code"',
          'ui-monospace',
          'monospace',
        ],
      },
      colors: {
        primary: '#1E293B',
        'on-primary': '#FFFFFF',
        secondary: '#334155',
        'on-secondary': '#FFFFFF',
        accent: '#22C55E',
        'on-accent': '#0F172A',
        background: '#090B10',
        foreground: '#F5F5F7',
        card: '#121620',
        'card-foreground': '#F5F5F7',
        'card-hover': '#181D2A',
        muted: '#1E2433',
        'muted-foreground': '#94A3B8',
        border: '#334155',
        'border-subtle': '#1E293B',
        destructive: '#EF4444',
        'on-destructive': '#FFFFFF',
        ring: '#3B82F6',
        apple: {
          canvas: '#090B10',
          'canvas-light': '#F5F5F7',
          surface: 'rgba(18, 22, 32, 0.68)',
          'surface-elevated': 'rgba(24, 29, 42, 0.78)',
          border: 'rgba(255, 255, 255, 0.08)',
          highlight: 'rgba(255, 255, 255, 0.16)',
          blue: '#0A84FF',
        },
        cf: {
          newbie: '#9e9e9e',
          pupil: '#22c55e',
          specialist: '#06b6d4',
          expert: '#3b82f6',
          candidate: '#a855f7',
          master: '#f97316',
          grandmaster: '#ef4444',
        },
      },
      boxShadow: {
        'apple-sm': '0 1px 2px rgba(0, 0, 0, 0.28), 0 4px 12px rgba(0, 0, 0, 0.18)',
        'apple-md': '0 2px 6px rgba(0, 0, 0, 0.32), 0 12px 28px rgba(0, 0, 0, 0.28)',
        'apple-lg': '0 4px 12px rgba(0, 0, 0, 0.38), 0 24px 48px rgba(0, 0, 0, 0.42)',
      },
    },
  },
  plugins: [],
};

export default config;
