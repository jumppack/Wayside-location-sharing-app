/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{js,jsx,ts,tsx}'],
  presets: [require('nativewind/preset')],
  darkMode: 'media',
  theme: {
    extend: {
      // The Wayside palette (apps/mobile/assets/brand, docs/mockups).
      colors: {
        sand: '#F2E3C6',
        paper: '#FBF6EC',
        card: '#FFFDF8',
        line: '#E8DCC4',
        ink: { DEFAULT: '#0E3B43', 2: '#4A6A6F', 3: '#8AA0A3' },
        coral: { DEFAULT: '#D85A30', soft: '#F8DDD1', deep: '#8A3214' },
        danger: '#B3261E',
        night: { DEFAULT: '#0B1E22', card: '#12292E', line: '#22404A' },
      },
      borderRadius: { xl: '14px', '2xl': '18px' },
    },
  },
  plugins: [],
};
