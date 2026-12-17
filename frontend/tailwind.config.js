/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["Inter", "sans-serif"],
        display: ["Plus Jakarta Sans", "sans-serif"],
      },
      colors: {
        ink: "#13232F",
        canvas: "#F5F8F7",
        brand: {
          50: "#EFFCF8",
          100: "#D6F5EA",
          500: "#2EA98D",
          600: "#087D68",
          700: "#096552",
        },
        indigo: {
          50: "#EFFCF8",
          100: "#D6F5EA",
          200: "#B1EAD8",
          300: "#7EDAC0",
          400: "#41C6A4",
          500: "#2EA98D",
          600: "#087D68",
          700: "#096552",
          800: "#11584A",
          900: "#10473E",
        },
      },
      boxShadow: {
        card: "0 1px 2px rgb(19 35 47 / 0.035), 0 6px 18px rgb(19 35 47 / 0.025)",
        float: "0 24px 70px rgb(19 35 47 / 0.18)",
      },
      animation: {
        "fade-in": "fade-in 180ms ease-out",
        "slide-up": "slide-up 240ms cubic-bezier(.2,.8,.2,1)",
      },
      keyframes: {
        "fade-in": { from: { opacity: "0" }, to: { opacity: "1" } },
        "slide-up": {
          from: { opacity: "0", transform: "translateY(12px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
      },
    },
  },
  plugins: [],
};
