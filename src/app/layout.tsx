/**
 * Root Layout Aplikasi Smart Soil Monitoring IoT (Next.js 15 App Router)
 * Mengatur metadata SEO, konfigurasi Progressive Web App (PWA), viewport, dan tema dasar.
 */

import React from "react";
import type { Metadata, Viewport } from "next";

import "./globals.css";

// ─── Metadata & PWA Manifest ────────────────────────────────────────────────

export const metadata: Metadata = {
  title: "Smart Soil Monitoring IoT | Industrial ESP32 & 4G Dashboard",
  description:
    "Sistem Pemantauan Tanah Berbasis Industrial IoT menggunakan ESP32, Sensor pH Tanah, Sensor DMS, DS18B20 Waterproof, Modem 4G, dan Tenaga Surya.",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "SmartSoil IoT",
  },
  icons: {
    icon: "/icon-192.svg",
    apple: "/icon-192.svg",
  },
};

// ─── Viewport & Theme Color ─────────────────────────────────────────────────

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#eef3f9" },
    { media: "(prefers-color-scheme: dark)", color: "#202c3d" },
  ],
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
};

// ─── Root HTML Shell ────────────────────────────────────────────────────────

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" className="dark" suppressHydrationWarning>
      <body className="min-h-screen font-sans text-slate-900 dark:text-slate-100 transition-colors duration-200">
        {children}
      </body>
    </html>
  );
}
