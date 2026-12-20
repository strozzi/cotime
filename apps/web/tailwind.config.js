/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', "-apple-system", "BlinkMacSystemFont", "sans-serif"],
      },
      colors: {
        canvas: "#F7F9F7",
        surface: "#FFFFFF",
        "surface-subtle": "#F2F6F3",
        ink: {
          primary: "#1F2D28",
          secondary: "#556660",
          muted: "#82928C",
        },
        sage: {
          DEFAULT: "#3A6B5C",
          hover: "#2F584B",
          soft: "#E8F2EE",
          border: "#CBE0D7",
        },
        peach: {
          DEFAULT: "#E8927C",
          deep: "#B85C45",
          soft: "#FDEEE8",
        },
        sand: {
          soft: "#F6F1E7",
          ink: "#8C6A36",
        },
        mist: {
          soft: "#EAF1F5",
          ink: "#3C6478",
        },
      },
      borderRadius: {
        card: "20px",
        chip: "12px",
      },
      boxShadow: {
        card: "0 1px 2px rgba(31, 45, 40, 0.03), 0 12px 32px -12px rgba(31, 45, 40, 0.07)",
        "card-hover": "0 4px 12px rgba(31, 45, 40, 0.05), 0 16px 36px -14px rgba(31, 45, 40, 0.1)",
        sage: "0 4px 14px -4px rgba(58, 107, 92, 0.36)",
        peach: "0 4px 14px -4px rgba(232, 146, 124, 0.38)",
      },
    },
  },
  plugins: [],
};
