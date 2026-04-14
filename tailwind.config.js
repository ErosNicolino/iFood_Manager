/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        ifood: {
          bg: "#12121f",
          card: "#1c1c30",
          accent: "#ea1d2c",
        },
      },
    },
  },
  plugins: [],
};
