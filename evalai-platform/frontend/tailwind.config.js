/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: { DEFAULT: '#0B1F3A', 800: '#102849', 700: '#16325A', 600: '#1F4A80', 100: '#E3EAF4', 50: '#F4F6F9' },
        teal: { DEFAULT: '#0D6661', 700: '#0A4F4B', 100: '#D6EBE9', 50: '#EEF5F4' },
        gold: { DEFAULT: '#B8924A', 100: '#F3EBDC', 50: '#FBF8F1' },
        rust: { DEFAULT: '#A8461F', 100: '#F6E3DA', 50: '#FBF4F0' },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'Segoe UI', 'sans-serif'],
        serif: ['Lora', 'Georgia', 'serif'],
        mono: ['JetBrains Mono', 'Consolas', 'Menlo', 'monospace'],
      },
      boxShadow: {
        card: '0 1px 2px rgba(11,31,58,0.06), 0 1px 3px rgba(11,31,58,0.04)',
        drawer: '-12px 0 32px rgba(11,31,58,0.18)',
      },
    },
  },
  plugins: [],
};
