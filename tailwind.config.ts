import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./lib/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // Sapphire blue with a deep navy for headings.
        brand: {
          50: "#EFF4FF",
          100: "#DCE6FE",
          200: "#BACCFD",
          300: "#8DABFA",
          400: "#5C82F5",
          500: "#3B5EEB",
          600: "#2A45D6",
          700: "#2437AD",
          800: "#1B2A6B",
          900: "#111A45",
        },
        accent: { 500: "#F59E0B", 600: "#D97706" },
      },
      fontFamily: {
        sans: ["var(--font-sans)", "ui-sans-serif", "system-ui", "Segoe UI", "Arial", "sans-serif"],
        display: ["var(--font-display)", "var(--font-sans)", "ui-sans-serif", "system-ui", "sans-serif"],
      },
      boxShadow: {
        card: "0 1px 2px rgba(16, 24, 40, 0.04), 0 1px 3px rgba(16, 24, 40, 0.03)",
        lift: "0 10px 24px -12px rgba(27, 42, 107, 0.25)",
      },
    },
  },
  plugins: [],
};

export default config;
