import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        brand: {
          50: "#eef6ff",
          100: "#d9eaff",
          500: "#1d63ed",
          600: "#154ec4",
          700: "#133f9e",
          900: "#13295d",
        },
      },
    },
  },
  plugins: [],
};

export default config;
