/** @type {import('tailwindcss').Config} */
export default {
  content: ['./src/**/*.{astro,html,js,jsx,md,mdx,svelte,ts,tsx,vue}'],
  theme: {
    extend: {
      fontFamily: {
        mono: ['"JetBrains Mono"', '"Fira Code"', 'monospace'],
      },
      colors: {
        terminal: {
          bg: 'var(--t-bg)',
          green: 'var(--t-green)',
          dim: 'var(--t-dim)',
          blue: 'var(--t-blue)',
          yellow: 'var(--t-yellow)',
          red: 'var(--t-red)',
          cyan: 'var(--t-cyan)',
          white: 'var(--t-white)',
          gray: 'var(--t-gray)',
        },
      },
      animation: {
        blink: 'blink 1s step-end infinite',
        typing: 'typing 0.05s steps(1)',
      },
      keyframes: {
        blink: {
          '0%, 100%': { opacity: '1' },
          '50%': { opacity: '0' },
        },
      },
    },
  },
  plugins: [],
};
