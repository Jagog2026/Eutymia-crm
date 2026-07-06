/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: [
    './index.html',
    './src/**/*.{js,jsx}',
  ],
  theme: {
    extend: {
      colors: {
        slate: {
          // Dark tones remapped to Eutymia brand black palette
          700: '#2e2e2e',
          800: '#1a1a1a',
          850: '#161616',
          900: '#111111',
          950: '#0d0d0d',
        },
      },
    },
  },
  plugins: [],
}
