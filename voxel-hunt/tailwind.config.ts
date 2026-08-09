import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#0b0f19',
        slate: '#151b2b',
      },
    },
  },
  plugins: [],
};

export default config;
