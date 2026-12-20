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
  return normalizeWhatsappNumber(process.env.NEXT_PUBLIC_ADMIN_WHATSAPP || DEFAULT_ADMIN_WHATSAPP);
}
