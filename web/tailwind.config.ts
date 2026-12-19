import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["var(--font-sans)", "ui-sans-serif", "system-ui", "sans-serif"],
        display: ["var(--font-display)", "var(--font-sans)", "ui-sans-serif", "sans-serif"],
        mono: ["var(--font-mono)", "ui-monospace", "SFMono-Regular", "monospace"],
      },
      colors: {
        // QuantumShield design tokens: the single source of truth for colour (globals.css reads them via
        // theme()). Contrast notes are computed WCAG 2.1 ratios; see docs/DESIGN.md.
        qs: {
          bg: "#050A14", // page background: near-black midnight navy
          surface: "#0A1322", // cards, tables, forms (solid)
          "surface-2": "#101C30", // raised: inner cards, inputs, hover
          primary: "#22D3EE", // electric cyan: links, active states, focus, primary buttons (10.3:1 on surface)
          "primary-hover": "#67E8F9",
          "primary-soft": "#0B2533", // cyan tint fill (ink/primary text on it)
          "on-primary": "#04121A", // text on cyan/teal fills (10.5:1)
          ice: "#7DD3FC", // ice-blue secondary accent
          teal: "#2DD4BF", // "safe / quantum-resistant" bars, dots and icons
          "teal-ink": "#5EEAD4", // "safe" text (12.6:1 on surface)
          "teal-soft": "#0A2A2A",
          lavender: "#A78BFA", // restrained violet: quantum attacker, decoration
          "lavender-ink": "#C4B5FD", // violet text (10.1:1 on surface)
          "lavender-soft": "#1A1638",
          ink: "#E6EDF7", // primary text (15.8:1 on surface)
          muted: "#8B9BB4", // secondary text (6.6:1 on surface, 5.4:1 on the darkest tint)
          "muted-strong": "#A9B6CA", // secondary text on tints (7.4:1 or better)
          line: "#1C2A42", // borders, gridlines
          "line-strong": "#2A3B57", // emphasised borders, hover
          sidebar: "#03070F", // command rail
          "sidebar-2": "#0E1828", // rail hover/active surface
          "sidebar-text": "#E2E8F0",
          "sidebar-muted": "#94A3B8", // 7.5:1 on sidebar
          "sidebar-active": "#67E8F9", // active label/icon and focus ring on the rail
        },
      },
      boxShadow: {
        "glow-cyan": "0 0 0 1px rgba(34,211,238,0.35), 0 0 24px -4px rgba(34,211,238,0.35)",
        "glow-emerald": "0 0 0 1px rgba(52,211,153,0.35), 0 0 24px -4px rgba(52,211,153,0.35)",
        "glow-rose": "0 0 0 1px rgba(251,113,133,0.35), 0 0 24px -4px rgba(251,113,133,0.3)",
        // Dark UI: depth from a hairline highlight plus a deep, soft shadow; cyan only for emphasis.
        card: "0 0 0 1px rgba(255,255,255,0.02), 0 12px 32px -18px rgba(0,0,0,0.8)",
        "card-lift": "0 0 0 1px rgba(34,211,238,0.10), 0 18px 40px -16px rgba(0,0,0,0.9), 0 0 28px -12px rgba(34,211,238,0.25)",
        glass: "0 1px 0 rgba(255,255,255,0.04) inset, 0 20px 50px -24px rgba(0,0,0,0.9)",
        "btn-primary": "0 0 0 1px rgba(34,211,238,0.35), 0 8px 24px -10px rgba(34,211,238,0.55)",
      },
      keyframes: {
        scan: {
          "0%": { transform: "translateY(-100%)" },
          "100%": { transform: "translateY(100%)" },
        },
        blink: {
          "0%, 49%": { opacity: "1" },
          "50%, 100%": { opacity: "0" },
        },
      },
      animation: {
        scan: "scan 6s linear infinite",
        blink: "blink 1.1s step-end infinite",
      },
    },
  },
  plugins: [],
};

export default config;
