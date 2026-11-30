/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          indigo: '#4F46E5',
          teal: '#0D9488',
          emerald: '#157347',
          amber: '#B45309',
          crimson: '#B42318',
        },
      },
    },
  },
  plugins: [],
};
