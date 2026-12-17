import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#E6FAF0',
          100: '#C2F2DA',
          200: '#8CE5B8',
          400: '#16C16D',
          500: '#00B14F',
          600: '#008E3F',
          700: '#007032',
          800: '#005626',
          900: '#003D1B',
        },
        talabat: {
          50: '#FFF3EB',
          100: '#FFE2D1',
          200: '#FFC19E',
          400: '#FF7A33',
          500: '#FF5A00',
          600: '#E04E00',
          700: '#B83F00',
        },
        canvas: '#F5F6F8',
        surface: '#FFFFFF',
        muted: '#EEF0F3',
        line: '#E2E6EC',
        ink: {
          DEFAULT: '#111418',
          secondary: '#47505E',
          muted: '#646E7D',
        },
      },
      fontFamily: {
        display: ['var(--font-manrope)', 'Manrope', 'Noto Sans Devanagari', 'Noto Sans Malayalam', 'system-ui', 'sans-serif'],
        sans: ['var(--font-manrope)', 'Manrope', 'Noto Sans Devanagari', 'Noto Sans Malayalam', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        card: '0 2px 8px rgba(17, 20, 24, 0.04), 0 1px 2px rgba(17, 20, 24, 0.03)',
        elevated: '0 12px 32px rgba(17, 20, 24, 0.10), 0 2px 6px rgba(17, 20, 24, 0.04)',
      },
    },
  },
  plugins: [],
};

export default config;
