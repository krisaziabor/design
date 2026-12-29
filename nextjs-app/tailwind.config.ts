import type { Config } from "tailwindcss";
import typography from "@tailwindcss/typography";
import plugin from "tailwindcss/plugin";

export default {
  // Dark mode is a .dark class on <html>, set before paint from the saved theme (see theme.ts).
  // The palette below reads CSS variables (globals.css), so most of the site switches
  // without dark: variants. `black` is the tint for hovers, borders and faint text: it
  // turns white in dark mode. `shade` is always black (scrims); `surface` is a raised
  // card or field (white in light mode).
  darkMode: "class",
  content: ["./app/**/*.{ts,tsx}", "./sanity/**/*.{ts,tsx}"],
  theme: {
    container: {
      center: true,
      padding: "2rem",
    },
    extend: {
      borderRadius: {
        // Straight boxes with the slightest rounding.
        tile: '4px',
        box: '4px',
      },
      boxShadow: {
        layer: "0 35px 60px -15px rgba(0, 0, 0, 0.3)",
      },
      colors: {
        black: "rgb(var(--tint) / <alpha-value>)",
        white: "#fff",
        shade: "rgb(0 0 0 / <alpha-value>)",
        surface: "rgb(var(--surface) / <alpha-value>)",
        'off-black': '#121214',
        'default-light': '#8C8C8C', // metadata grey
        'off-white': 'rgb(var(--bg) / <alpha-value>)', // page background (krisaziabor.com)
        'off-white-dark': 'rgb(var(--bg-2) / <alpha-value>)', // hover / wells
        'selected-light': '#3F3F3F', // primary text (~75% black on #F8F8F8)
        ink: 'rgb(var(--ink) / <alpha-value>)',
        muted: 'rgb(var(--muted) / <alpha-value>)',
        hairline: 'rgb(var(--hairline) / <alpha-value>)',
        well: 'rgb(var(--well) / <alpha-value>)', // empty media / card fill
        letter: 'rgb(var(--letter) / <alpha-value>)', // the band a shared collection opens with
        'default-dark': '#808080',   // light grey
        'selected-dark': '#ffffff',  // white
        cyan: {
          50: "#e7fefe",
          100: "#c5fcfc",
          200: "#96f8f8",
          300: "#62efef",
          400: "#18e2e2",
          500: "#04b8be",
          600: "#037782",
          700: "#024950",
          800: "#042f34",
          900: "#072227",
          950: "#0d181c",
        },
        gray: {
          50: "#f6f6f8",
          100: "#eeeef1",
          200: "#e3e4e8",
          300: "#bbbdc9",
          400: "#9499ad",
          500: "#727892",
          600: "#515870",
          700: "#383d51",
          800: "#252837",
          900: "#1b1d27",
          950: "#13141b",
        },
        selected: "#808080",
        red: {
          50: "#fff6f5",
          100: "#ffe7e5",
          200: "#ffdedc",
          300: "#fdada5",
          400: "#f77769",
          500: "#ef4434",
          600: "#cc2819",
          700: "#8b2018",
          800: "#4d1714",
          900: "#321615",
          950: "#1e1011",
        },
        orange: {
          50: "#fcf1e8",
          100: "#f9e3d2",
          200: "#f4c7a6",
          300: "#efab7a",
          400: "#ea8f4e",
          500: "#e57322",
          600: "#ba5f1e",
          700: "#8f4b1b",
          800: "#653818",
          900: "#3a2415",
          950: "#251a13",
        },
        yellow: {
          50: "#fefae1",
          100: "#fcf3bb",
          200: "#f9e994",
          300: "#f7d455",
          400: "#f9bc15",
          500: "#d28a04",
          600: "#965908",
          700: "#653a0b",
          800: "#3b220c",
          900: "#271a11",
          950: "#181410",
        },
        green: {
          50: "#e7f9ed",
          100: "#d0f4dc",
          200: "#a1eaba",
          300: "#72e097",
          400: "#43d675",
          500: "#3ab564",
          600: "#329454",
          700: "#297343",
          800: "#215233",
          900: "#183122",
          950: "#14211a",
        },
      },
      fontFamily: {
        sans: ["var(--font-serif)"],
        serif: ["var(--font-serif)"],
        /** Saved content + section labels; Lector in serif and hybrid modes. */
        content: ["var(--font-content)"],
      },
      transitionTimingFunction: {
        out: "cubic-bezier(0.215, 0.61, 0.355, 1)",
      },
    },
  },
  future: {
    hoverOnlyWhenSupported: true,
  },
  plugins: [
    typography,
    // `can-hover:` for a mouse, `touch:` for a finger. Controls that only appear on hover
    // stay visible on touch screens, where there's no hover to reveal them.
    plugin(({ addVariant }) => {
      addVariant("can-hover", "@media (hover: hover) and (pointer: fine)");
      addVariant("touch", "@media (hover: none)");
    }),
  ],
} satisfies Config;
