/**
 * @file commercial-utils.ts
 * @description Utilitas komersial SaaS untuk Smart Soil Monitoring IoT:
 * - Normalisasi nomor WhatsApp Admin & generator tautan pemesanan/perpanjangan Paket Pro
 * - Evaluasi status aktif langganan Paket Pro perangkat & hak akses Owner Admin
 */

import type { CustomerDeviceSummary, UserRole } from "@/lib/types";

export const PRO_PLAN_PRICE_IDR = 75_000;
export const PRO_TRIAL_DAYS = 90;
export const DEFAULT_ADMIN_WHATSAPP = "087851347355";

/**
 * Menormalkan nomor WhatsApp ke format internasional `62...` tanpa tanda baca.
 * Contoh: "0812-3456-7890" -> "6281234567890", "+62 812 3456" -> "628123456"
 */
export function normalizeWhatsappNumber(raw?: string | null): string {
  if (!raw) return "";
  const digits = raw.replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("0")) {
    return `62${digits.slice(1)}`;
  }
  return digits;
}

/**
 * Mengambil nomor WhatsApp Admin yang telah dinormalisasi dari env publik Next.js.
 */
export function getConfiguredAdminWhatsapp(): string {
  return normalizeWhatsappNumber(
    process.env.NEXT_PUBLIC_ADMIN_WHATSAPP || DEFAULT_ADMIN_WHATSAPP
  );
}

/**
 * Menyusun pesan WhatsApp standar untuk pemesanan paket hardware + SaaS.
 */
export function buildAdminWhatsappOrderMessage(planName?: string): string {
  const paket =
    planName?.trim() || "Smart Soil Station (ESP32-S3 + 4G + Solar) + Paket Pro";
  return [
    "Halo Admin Smart Soil IoT,",
    `Saya tertarik memesan paket: *${paket}*.`,
    "Mohon informasi ketersediaan unit, rincian harga, serta proses aktivasi akun pelanggan.",
    "Terima kasih.",
  ].join("\n");
}

/**
 * Menghasilkan URL WhatsApp (`https://wa.me/...`) untuk memesan unit Smart Soil Station.
 * Mengembalikan `null` jika `NEXT_PUBLIC_ADMIN_WHATSAPP` belum dikonfigurasi.
 */
export function buildAdminWhatsappOrderUrl(planName?: string): string | null {
  const wa = getConfiguredAdminWhatsapp();
  if (!wa) return null;
  const text = buildAdminWhatsappOrderMessage(planName);
  return `https://wa.me/${wa}?text=${encodeURIComponent(text)}`;
}

/**
 * Menyusun teks pesan WhatsApp otomatis untuk perpanjangan Paket Pro pelanggan.
 */
export function buildAdminWhatsappRenewMessage(params: {
  deviceId: string;
  userEmail: string;
  deviceName?: string;
}): string {
  const cleanDeviceId = params.deviceId?.trim() || "Belum dipilih";
  const cleanEmail = params.userEmail?.trim() || "-";
  const cleanName = params.deviceName?.trim();

  const lines = [
    "Halo Admin Smart Soil IoT,",
    "Saya ingin memperpanjang *Paket Pro (Rp 75.000 / bulan)* untuk perangkat berikut:",
    `- Device ID: ${cleanDeviceId}`,
  ];

  if (cleanName) {
    lines.push(`- Nama Stasiun: ${cleanName}`);
  }

  lines.push(
    `- Email Akun: ${cleanEmail}`,
    "",
    "Mohon info pembayaran (QRIS/Transfer) agar masa aktif Pro segera diperpanjang. Terima kasih."
  );

  return lines.join("\n");
}

/**
 * Menghasilkan URL WhatsApp (`https://wa.me/...`) untuk perpanjangan Paket Pro
 * dengan isian otomatis `Device ID` dan `email pelanggan`.
 * Mengembalikan `null` jika `NEXT_PUBLIC_ADMIN_WHATSAPP` belum dikonfigurasi.
 */
export function buildAdminWhatsappRenewUrl(params: {
  deviceId: string;
  userEmail: string;
  deviceName?: string;
}): string | null {
  const wa = getConfiguredAdminWhatsapp();
  if (!wa) return null;
  const text = buildAdminWhatsappRenewMessage(params);
  return `https://wa.me/${wa}?text=${encodeURIComponent(text)}`;
}

/**
 * Mengevaluasi apakah perangkat memiliki Paket Pro aktif.
 * - Akun `owner_admin` selalu mendapatkan akses penuh (`true`).
 * - Akun `customer` wajib memiliki `subscription_plan === "pro"` dengan `pro_expires_at` di masa depan.
 */
export function isDeviceProActive(
  device:
    | Pick<CustomerDeviceSummary, "subscription_plan" | "pro_expires_at">
    | null
    | undefined,
  userRole?: UserRole | null
): boolean {
  if (userRole === "owner_admin") return true;
  if (!device || device.subscription_plan !== "pro" || !device.pro_expires_at) {
    return false;
  }
  const expiresMs = new Date(device.pro_expires_at).getTime();
  if (Number.isNaN(expiresMs)) return false;
  return expiresMs > Date.now();
}

/**
 * Memformat tanggal kedaluwarsa Paket Pro dalam format Indonesia yang mudah dibaca.
 */
export function formatProExpiryDate(isoDate?: string | null): string {
  if (!isoDate) return "Tidak ada tanggal kedaluwarsa";
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return "Tanggal tidak valid";
  return date.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}
