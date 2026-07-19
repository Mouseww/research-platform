/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        // 参考 UI 配色
        sidebar: {
          DEFAULT: '#2C3E50',
          hover: '#34495E',
        },
        primary: {
          DEFAULT: '#7CB342',
          hover: '#689F38',
        },
        background: {
          DEFAULT: '#F5F3ED',
          paper: '#FFFFFF',
        },
        accent: {
          orange: '#FF9800',
          purple: '#9C27B0',
          cyan: '#00BCD4',
          yellow: '#FFC107',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'Consolas', 'monospace'],
      },
    },
  },
  plugins: [],
};
