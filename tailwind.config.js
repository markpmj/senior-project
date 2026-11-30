/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        // KANSO palette (exact values from the original build brief)
        teal: {
          DEFAULT: "#15716B", // Transformative Teal — primary / accent
          deep: "#0E524E",
          wash: "#E4EEEC", // soft wash
        },
        cloud: "#F2F0EA", // Cloud Dancer — warm off-white background
        ink: "#122422", // near-black teal-tinted text
        body: "#38514E", // body text
        muted: "#6E817E", // muted text
        line: "#E4E2DA", // borders
        sand: "#E7B07C", // warm counter-accent
        clay: "#C8653F", // clay — alerts / mid-tier
      },
      fontFamily: {
        sans: [
          "Inter",
          "system-ui",
          "-apple-system",
          "Segoe UI",
          "Roboto",
          "Helvetica Neue",
          "Arial",
          "sans-serif",
        ],
      },
      borderRadius: {
        card: "14px",
      },
      boxShadow: {
        card: "0 1px 2px rgba(18,36,34,0.04), 0 6px 20px rgba(18,36,34,0.05)",
        pop: "0 20px 60px rgba(18,36,34,0.18)",
      },
      maxWidth: {
        app: "1200px",
      },
    },
  },
  plugins: [],
};
