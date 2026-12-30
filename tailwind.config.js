/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],

  theme: {
    extend: {
      colors: {
        /*
         * Figma / Sentra Light Theme
         */

        // Main backgrounds
        base: {
          950: "#0A1628", // Deep navy sidebar
          900: "#F4F7F9", // Main application background
          850: "#EEF4F6", // Secondary background
          800: "#FFFFFF", // Cards / panels
          700: "#F8FAFB", // Subtle surface
          600: "#DCE6EA", // Borders
          500: "#C8D7DD", // Stronger borders
        },

        // Text colors
        ink: {
          100: "#12262F", // Primary text
          200: "#263F49", // Secondary text
          300: "#3B5764", // Body text
          400: "#5B7382", // Muted text
          500: "#718894", // Subtle text
          700: "#94A6AF", // Disabled / very muted text
        },

        // Primary Figma teal
        accent: {
          DEFAULT: "#0D9488",
          soft: "#E6F7F5",
          dim: "#BFE9E4",
        },

        // Success
        safe: {
          DEFAULT: "#1C9F6C",
          soft: "#E5F7EF",
        },

        // Warning
        warn: {
          DEFAULT: "#DB9B2A",
          soft: "#FCF3E1",
        },

        // Danger
        danger: {
          DEFAULT: "#E5484D",
          soft: "#FDEAEA",
        },

        // Information / blue
        info: {
          DEFAULT: "#2F80ED",
          soft: "#EAF2FE",
        },
      },

      fontFamily: {
        sans: [
          "IBM Plex Sans",
          "system-ui",
          "sans-serif",
        ],

        mono: [
          "IBM Plex Mono",
          "ui-monospace",
          "SFMono-Regular",
          "monospace",
        ],
      },

      borderRadius: {
        sm: "4px",
        DEFAULT: "6px",
        md: "8px",
        lg: "12px",
      },

      boxShadow: {
        panel: "0 1px 3px rgba(10, 22, 40, 0.06)",
        modal: "0 16px 48px rgba(10, 22, 40, 0.16)",
      },
    },
  },

  plugins: [],
};