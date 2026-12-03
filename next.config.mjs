/**
 * Konfigurasi Next.js 15 (App Router) — Smart Soil Monitoring IoT
 * Mencakup pengaturan mode ketat React serta HTTP Security Headers produksi.
 *
 * @type {import('next').NextConfig}
 */
const nextConfig = {
  // ─── Pengaturan Runtime Inti ──────────────────────────────────────────────
  reactStrictMode: true,
  poweredByHeader: false,

  // ─── HTTP Security Headers Global ─────────────────────────────────────────
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          {
            key: "X-Content-Type-Options",
            value: "nosniff",
          },
          {
            key: "X-Frame-Options",
            value: "DENY",
          },
          {
            key: "Referrer-Policy",
            value: "strict-origin-when-cross-origin",
          },
          {
            key: "Permissions-Policy",
            value: "camera=(self), microphone=(self), geolocation=(self)",
          },
          {
            key: "Strict-Transport-Security",
            value: "max-age=63072000; includeSubDomains; preload",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
