import type { Config } from 'tailwindcss';

export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
        display: ['Sora', 'Inter', 'system-ui', 'sans-serif'],
      },
      colors: {
        navy: {
          50: '#f0f4fa',
          100: '#dce6f2',
          200: '#bccfe6',
          300: '#8fb0d3',
          400: '#5d8abc',
          500: '#3a6ca3',
          600: '#2c5484',
          700: '#25436a',
          800: '#1e3355',
          900: '#16233c',
          950: '#0b1220',
        },
      },
    },
  },
  plugins: [],
};
