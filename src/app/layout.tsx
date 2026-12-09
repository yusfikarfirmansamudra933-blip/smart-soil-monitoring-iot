/**
 * Root Layout Aplikasi Smart Soil Monitoring IoT (Next.js 15 App Router)
 * Mengatur metadata SEO, konfigurasi Progressive Web App (PWA), viewport, dan tema dasar.
 */

import React from "react";
import type { Metadata, Viewport } from "next";

import "./globals.css";

// ─── Metadata & PWA Manifest ────────────────────────────────────────────────

export const metadata: Metadata = {
  title:
    "Smart Soil Monitoring IoT | Karya Siswa SMK Teknik PAL Surabaya (XI TOI B)",
  description:
    "Sistem Pemantauan Tanah Berbasis Industrial IoT (ESP32-S3 N16R8, 2× INA226, CN3791 MPPT, Sensor pH Tanah, DS18B20 Waterproof, Modem 4G). Karya Inovasi Siswa Jurusan TOI (Teknik Otomasi Industri) Kelas XI TOI B — SMK Teknik PAL Surabaya.",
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
