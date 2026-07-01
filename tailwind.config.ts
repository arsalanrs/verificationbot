import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ["Inter", "system-ui", "sans-serif"],
        display: ["Fraunces", "Georgia", "serif"],
        mono: ["JetBrains Mono", "monospace"],
      },
      colors: {
        green: {
          950: "#0E2B1E",
          900: "#123B28",
          800: "#16472F",
          700: "#1D5C3C",
          600: "#26714A",
          500: "#34875A",
        },
        gold: {
          600: "#B68F3C",
          500: "#C9A24B",
          100: "#FBF1DC",
        },
        cream: {
          200: "#ECE2CC",
          100: "#F5EFE2",
          50: "#FBF8F1",
        },
        ink: {
          900: "#1B1A16",
          700: "#4A463C",
          500: "#827C6B",
          400: "#A39C88",
        },
      },
    },
  },
  plugins: [],
};

export default config;
