/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        brand: {
          50:  '#f0f7f5',
          100: '#d9ece7',
          500: '#0f766e',
          600: '#115e59',
          700: '#134e4a',
        },
        income: {
          DEFAULT: '#059669',
          soft: '#ecfdf5',
        },
        expense: {
          DEFAULT: '#e11d48',
          soft: '#fff1f2',
        },
        gold: {
          50:  '#fffbeb',
          100: '#fef3c7',
          500: '#d97706',
          600: '#b45309',
        },
      },
      fontFamily: {
        sans: [
          'Inter',
          '-apple-system',
          'BlinkMacSystemFont',
          '"PingFang SC"',
          '"Microsoft YaHei"',
          'sans-serif',
        ],
        mono: ['"JetBrains Mono"', 'Menlo', 'monospace'],
      },
      boxShadow: {
        soft: '0 1px 2px rgba(15, 23, 42, 0.03), 0 6px 20px rgba(15, 23, 42, 0.04)',
        hero: '0 10px 30px -10px rgba(17, 94, 89, 0.35)',
      },
    },
  },
  plugins: [],
}
