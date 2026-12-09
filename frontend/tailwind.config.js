/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', 'sans-serif'],
        display: ['"Space Grotesk"', '"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'monospace'],
      },
      colors: {
        obsidian: {
          950: '#07070b',
          900: '#0c0c14',
          850: '#11111c',
          800: '#161625',
          700: '#1f1f33',
        },
        violet: {
          glow: '#8b5cf6',
          electric: '#a855f7',
        },
      },
      backgroundImage: {
        'stage-radial':
          'radial-gradient(ellipse at 50% 0%, rgba(139, 92, 246, 0.22), rgba(168, 85, 247, 0.06) 45%, transparent 75%)',
      },
      animation: {
        'pulse-slow': 'pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite',
      },
    },
  },
  plugins: [],
};
