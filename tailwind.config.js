/** @type {import('tailwindcss').Config} */
// Design tokens live as CSS variables in app/assets/css/main.css (light + dark).
// Tailwind only maps them, so every utility (bg-surface, text-muted ...) follows the theme.
const v = (name) => `rgb(var(--${name}) / <alpha-value>)`;

export default {
  darkMode: "class",
  // classes assembled at runtime must never be purged
  safelist: ["btn-primary", "btn-secondary", "btn-ghost", "btn-danger", "btn-gold", "btn-sm", "btn-lg"],
  content: [
    "./app/components/**/*.{js,vue,ts}",
    "./app/layouts/**/*.vue",
    "./app/pages/**/*.vue",
    "./app/composables/**/*.ts",
    "./app/app.vue",
    "./app/error.vue",
  ],
  theme: {
    extend: {
      colors: {
        bg: v("bg"),
        surface: v("surface"),
        surface2: v("surface2"),
        line: v("line"),
        "line-strong": v("line-strong"),
        surface3: v("surface3"),
        scrim: v("scrim"),
        fg: v("fg"),
        muted: v("muted"),
        primary: { DEFAULT: v("primary"), soft: v("primary-soft"), on: v("on-primary") },
        gold: { DEFAULT: v("gold"), soft: v("gold-soft"), on: v("on-gold") },
        won: { DEFAULT: v("won"), soft: v("won-soft") },
        lost: { DEFAULT: v("lost"), soft: v("lost-soft") },
        pending: { DEFAULT: v("pending"), soft: v("pending-soft") },
        void: { DEFAULT: v("void"), soft: v("void-soft") },
        danger: { DEFAULT: v("lost"), soft: v("lost-soft") },
        pick: { DEFAULT: v("pick"), soft: v("pick-soft") },
        info: { DEFAULT: v("info"), soft: v("info-soft") },
        warning: { DEFAULT: v("warning"), soft: v("warning-soft") },
      },
      // Short stacks: every unavailable family name costs a font lookup on first layout (measured ~25% of first-layout time);
      // system-ui already resolves to Segoe UI / SF Pro / Roboto on the respective platforms.
      fontFamily: {
        sans: ["IBM Plex Sans", "Plex Fallback", "system-ui", "sans-serif"],
        display: ["Barlow Condensed", "Barlow Condensed Fallback", "system-ui", "sans-serif"],
      },
      // three weights only: Plex 400 body, Plex 600 emphasis, Barlow Condensed 700 heads and figures
      fontWeight: { medium: "600", semibold: "600", bold: "600", extrabold: "700", black: "700" },
      borderRadius: { card: "0.625rem", pill: "999px" },
      boxShadow: {
        card: "0 1px 2px rgb(0 0 0 / 0.04), 0 4px 16px -6px rgb(0 0 0 / 0.10)",
        pop: "0 10px 40px -10px rgb(0 0 0 / 0.35)",
      },
      keyframes: {
        shimmer: { "100%": { transform: "translateX(100%)" } },
        pop: { "0%": { opacity: 0, transform: "translateY(6px) scale(.98)" }, "100%": { opacity: 1, transform: "none" } },
      },
      animation: { pop: "pop .18s ease-out" },
      minHeight: { tap: "44px" },
      minWidth: { tap: "44px" },
    },
  },
  plugins: [],
};
