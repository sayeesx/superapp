import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#FFF4F0',
          100: '#FFE4DB',
          200: '#FFC5B3',
          400: '#F06A43',
          500: '#D94E28',
          600: '#C84B28',
          700: '#A3381B',
          800: '#842E18',
        },
        canvas: '#FAF8F5',
        surface: '#FFFFFF',
        muted: '#F4F0EA',
        line: '#DDD5CA',
        ink: {
          DEFAULT: '#141311',
          secondary: '#575047',
          muted: '#72695E',
        },
      },
      fontFamily: {
        display: ['var(--font-display)', 'Plus Jakarta Sans', 'Inter', 'Noto Sans Devanagari', 'Noto Sans Malayalam', 'system-ui', 'sans-serif'],
        sans: ['var(--font-sans)', 'Inter', 'Noto Sans Devanagari', 'Noto Sans Malayalam', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        card: '0 1px 3px rgba(20, 19, 17, 0.05), 0 4px 12px rgba(20, 19, 17, 0.04)',
        elevated: '0 12px 28px rgba(20, 19, 17, 0.10), 0 2px 6px rgba(20, 19, 17, 0.05)',
      },
    },
  },
  plugins: [],
};

export default config;
