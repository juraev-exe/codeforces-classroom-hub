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
        // Colours from WhereDidItGo. Overriding Tailwind's blues recolours the whole app at once.
        blue: {
          50: '#effcf9', 100: '#ccfbf1', 200: '#99f6e4', 300: '#5eead4', 400: '#2dd4bf',
          500: '#0f8a82', 600: '#0b6e6a', 700: '#095955', 800: '#12332f', 900: '#0c2623', 950: '#07221f',
        },
        indigo: {
          50: '#f0f8fb', 100: '#dcedf5', 200: '#bfdfec', 300: '#9ed0e8', 400: '#67b2d6',
          500: '#2a7ea6', 600: '#0e4a67', 700: '#0c3d55', 800: '#102a38', 900: '#0b1f29', 950: '#07151d',
        },
        purple: {
          50: '#ecfeff', 100: '#cffafe', 200: '#a5f3fc', 300: '#67e8f9', 400: '#22d3ee',
          500: '#0e7f9c', 600: '#0e7490', 700: '#155e75', 800: '#13252f', 900: '#0c1a21', 950: '#083344',
        },
        primary: '#1E293B',
        'on-primary': '#FFFFFF',
        secondary: '#334155',
        'on-secondary': '#FFFFFF',
        accent: '#22C55E',
        'on-accent': '#0F172A',
        background: '#0f0f10',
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
        ring: '#2dd4bf',
        apple: {
          canvas: '#0f0f10',
          'canvas-light': '#F5F5F7',
          surface: 'rgba(18, 22, 32, 0.68)',
          'surface-elevated': 'rgba(24, 29, 42, 0.78)',
          border: 'rgba(255, 255, 255, 0.08)',
          highlight: 'rgba(255, 255, 255, 0.16)',
          blue: '#2dd4bf',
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
