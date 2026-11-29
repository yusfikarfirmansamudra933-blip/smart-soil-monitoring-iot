import type { Config } from "tailwindcss";

/**
 * Clean Blue-Steel Industrial IoT Theme
 * ---------------------------------------------------------------------------
 * - Dark mode  : Abu-biru baja (Steel Blue-Gray)
 * - Light mode : Putih-biru bersih (Clean Blue-White)
 *
 * Komponen antarmuka memakai kelas utilitas `slate-*` (netral) dan
 * `emerald-*` (aksen utama). Agar palet konsisten di seluruh aplikasi tanpa
 * menduplikasi kelas komponen, keduanya dipetakan ulang ke palet industrial:
 *   - `slate`   -> `steel` (abu-biru baja)
 *   - `emerald` -> `industrialBlue` (biru aksen industrial)
 */

// ─── Palet Warna Dasar Industrial ───────────────────────────────────────────

const steel = {
  50: "#f5f8fc",
  100: "#e9eff7",
  200: "#d4dfec",
  300: "#afc0d4",
  400: "#8598b2",
  500: "#62758f",
  600: "#4b5c75",
  700: "#3a4a61",
  800: "#2b394d",
  900: "#202c3d",
  950: "#162030",
};

const industrialBlue = {
  50: "#eef6ff",
  100: "#d9eaff",
  200: "#bcdaff",
  300: "#8ec3ff",
  400: "#59a2fb",
  500: "#3383f5",
  600: "#1f66e0",
  700: "#1a52c0",
  800: "#1c459b",
  900: "#1d3d7a",
  950: "#16274a",
};

// ─── Konfigurasi Utama Tailwind CSS ─────────────────────────────────────────

const config: Config = {
  darkMode: "class",
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      // Pemetaan warna netral & aksen industrial
      colors: {
        slate: steel,
        emerald: industrialBlue,
        industrial: {
          ...steel,
          accent: industrialBlue[500],
          "accent-dark": industrialBlue[600],
        },
      },

      // Radius sudut lembut bergaya panel instrumen modern
      borderRadius: {
        md: "6px",
        lg: "8px",
        xl: "10px",
        "2xl": "14px",
        "3xl": "18px",
      },

      // Tipografi antarmuka & angka telemetri presisi
      fontFamily: {
        sans: [
          '"Segoe UI Variable Text"',
          '"Segoe UI"',
          "-apple-system",
          "BlinkMacSystemFont",
          "Roboto",
          '"Helvetica Neue"',
          "system-ui",
          "sans-serif",
        ],
        mono: [
          '"JetBrains Mono"',
          '"Cascadia Mono"',
          "Consolas",
          '"Roboto Mono"',
          "ui-monospace",
          "monospace",
        ],
      },
    },
  },
  plugins: [],
};

export default config;
