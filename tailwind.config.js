/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        display: ['Oswald', 'sans-serif'],
        sans: ['Space Grotesk', 'sans-serif'],
      },
      colors: {
        ringBlack: '#0B0B0D',
        ringSurface: '#141417',
        ringRed: '#E63946',
        ringVolt: '#CCFF00',
        ringBone: '#F4F4EF',
      },
    },
  },
  plugins: [],
};