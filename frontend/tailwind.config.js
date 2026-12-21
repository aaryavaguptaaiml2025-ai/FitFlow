/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        primary: '#17251D',
        accent: '#A6D957',
        canvas: '#F4F7F2',
        surface: '#FFFFFF',
        border: '#E5EBE3',
        muted: '#68756B',
        brand: {
          50: '#F4F7F2',
          100: '#E5EBE3',
          200: '#D2E8B0',
          400: '#A6D957',
          500: '#89C734',
          600: '#16A34A',
          700: '#1E3A2A',
          800: '#17251D',
          900: '#0F1A14',
        },
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
        display: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        card: '0 1px 2px rgba(23, 37, 29, 0.04), 0 4px 16px rgba(23, 37, 29, 0.03)',
        elevated: '0 12px 36px -8px rgba(23, 37, 29, 0.12), 0 2px 8px rgba(23, 37, 29, 0.04)',
      },
    },
  },
  plugins: [],
};
