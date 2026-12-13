/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        display: ['"Barlow Condensed"', 'Impact', 'sans-serif'],
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
      },
      colors: {
        carbon: {
          950: '#0B0B0D',
          900: '#121316',
          800: '#181A1F',
          700: '#24272F',
        },
        gold: {
          400: '#FFC524',
          500: '#F5B400',
          600: '#D99B00',
        },
      },
    },
  },
  plugins: [],
};
