/**
 * @file whatsapp-notifier.ts
 * @description Pengirim notifikasi WhatsApp otomatis ke nomor WA Owner Admin
 * (mendukung CallMeBot Free Personal WA API dan Fonnte WhatsApp Gateway Indonesia).
 */

import { DEFAULT_ADMIN_WHATSAPP, normalizeWhatsappNumber } from "@/lib/contact";

export type WhatsappProvider = "callmebot" | "fonnte";

export interface AdminWaSettings {
  wa_enabled: boolean;
  wa_provider: WhatsappProvider;
  wa_target_phone: string;
  wa_api_key: string;
  updated_at?: string;
}

export interface RegisteredLeadSummary {
  user_id: string;
  email: string;
  full_name: string;
  phone_wa: string;
  role: "customer" | "owner_admin";
  signup_wa_notified: boolean;
  claimed_devices_count: number;
  created_at: string;
}

export function buildSignupWaMessage(params: {
  fullName: string;
  phoneWa: string;
  email: string;
  isTest?: boolean;
}): string {
  const normRegistrantWa = normalizeWhatsappNumber(params.phoneWa);
  const waLink = normRegistrantWa.length >= 9 ? `https://wa.me/${normRegistrantWa}` : "-";

  const wibTime = new Date().toLocaleString("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

  const heading = params.isTest
    ? "*[TES NOTIFIKASI] PENDAFTAR AKUN BARU - SMART SOIL IoT*"
    : "*PENDAFTAR AKUN BARU - SMART SOIL IoT*";

  return [
    heading,
    `• Nama: ${params.fullName.trim() || "-"}`,
    `• No. WA: ${params.phoneWa.trim() || "-"}`,
    `• Chat Langsung: ${waLink}`,
    `• Email: ${params.email.trim() || "-"}`,
    `• Waktu: ${wibTime} WIB`,
  ].join("\n");
}

export async function sendAdminWhatsappNotification(params: {
  provider: WhatsappProvider;
  targetPhone: string;
  apiKey: string;
  message: string;
}): Promise<{ ok: boolean; detail: string }> {
  const cleanKey = params.apiKey.trim();
  const target =
    normalizeWhatsappNumber(params.targetPhone) || normalizeWhatsappNumber(DEFAULT_ADMIN_WHATSAPP);

  if (!cleanKey) {
    return {
      ok: false,
      detail: "API Key / Token WhatsApp belum diisi.",
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9000);

  try {
    if (params.provider === "fonnte") {
      const res = await fetch("https://api.fonnte.com/send", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: cleanKey,
        },
        body: JSON.stringify({
          target,
          message: params.message,
          countryCode: "62",
        }),
        signal: controller.signal,
      });

      const text = await res.text();
      if (!res.ok || JSON.parse(text)?.status !== true) {
        return {
          ok: false,
          detail: `Fonnte merespons: ${text.slice(0, 180)}`,
        };
      }
      return {
        ok: true,
        detail: `Pesan WhatsApp berhasil dikirim via Fonnte ke +${target}.`,
      };
    }

    // Default: CallMeBot Free Personal WhatsApp API
    const url = new URL("https://api.callmebot.com/whatsapp.php");
    url.searchParams.set("phone", target);
    url.searchParams.set("text", params.message);
    url.searchParams.set("apikey", cleanKey);

    const res = await fetch(url.toString(), {
      method: "GET",
      signal: controller.signal,
    });
    const text = await res.text();

    if (
      !res.ok ||
      text.toLowerCase().includes("apikey is invalid") ||
      text.toLowerCase().includes("error")
    ) {
      return {
        ok: false,
        detail: `CallMeBot merespons: ${text
          .replace(/<[^>]+>/g, " ")
          .trim()
          .slice(0, 180)}`,
      };
    }

    return {
      ok: true,
      detail: `Pesan WhatsApp berhasil dikirim via CallMeBot ke +${target}.`,
    };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Gagal menghubungi gateway WhatsApp";
    return { ok: false, detail: msg };
  } finally {
    clearTimeout(timer);
  }
}
