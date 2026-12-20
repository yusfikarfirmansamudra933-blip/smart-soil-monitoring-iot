/**
 * @file admin/wa-settings/route.ts
 * @description Endpoint khusus Owner Admin (`GET` & `POST /api/v1/admin/wa-settings`)
 * untuk mengelola pengaturan gateway notifikasi WhatsApp pendaftar baru, melihat
 * daftar pendaftar akun gratis (Leads), serta menguji pengiriman pesan WA ke Admin.
 */

import { NextRequest } from "next/server";
import { getErrorMessage, jsonError, jsonOk } from "@/lib/api-utils";
import { requireOwnerAdmin } from "@/lib/auth-server";
import { DEFAULT_ADMIN_WHATSAPP, normalizeWhatsappNumber } from "@/lib/contact";
import {
  type AdminWaSettings,
  buildSignupWaMessage,
  type RegisteredLeadSummary,
  sendAdminWhatsappNotification,
  type WhatsappProvider,
} from "@/lib/whatsapp-notifier";

const DEFAULT_WA_SETTINGS: AdminWaSettings = {
  wa_enabled: false,
  wa_provider: "callmebot",
  wa_target_phone: normalizeWhatsappNumber(DEFAULT_ADMIN_WHATSAPP),
  wa_api_key: "",
};

export async function GET(req: NextRequest) {
  const auth = await requireOwnerAdmin(req);
  if (!auth.ok) return auth.response;

  const [{ data: settingsRow, error: settingsErr }, { data: leadsRows, error: leadsErr }] =
    await Promise.all([
      auth.userClient.from("soil_admin_settings").select("*").eq("id", 1).maybeSingle(),
      auth.userClient.rpc("admin_list_registered_users"),
    ]);

  if (settingsErr) {
    return jsonError("Gagal memuat pengaturan WhatsApp Admin.", 500, {
      details: settingsErr.message,
    });
  }

  if (leadsErr) {
    return jsonError("Gagal memuat daftar pendaftar akun.", 500, {
      details: leadsErr.message,
    });
  }

  const settings: AdminWaSettings = settingsRow
    ? {
        wa_enabled: Boolean(settingsRow.wa_enabled),
        wa_provider: settingsRow.wa_provider === "fonnte" ? "fonnte" : "callmebot",
        wa_target_phone:
          normalizeWhatsappNumber(settingsRow.wa_target_phone) ||
          DEFAULT_WA_SETTINGS.wa_target_phone,
        wa_api_key: settingsRow.wa_api_key ? "********" : "",
        updated_at: settingsRow.updated_at,
      }
    : DEFAULT_WA_SETTINGS;

  const leads = ((leadsRows || []) as RegisteredLeadSummary[]).map((row) => ({
    ...row,
    claimed_devices_count: Number(row.claimed_devices_count || 0),
  }));

  return jsonOk({
    settings,
    leads,
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireOwnerAdmin(req);
  if (!auth.ok) return auth.response;

  try {
    const body = (await req.json()) as Record<string, unknown>;
    const action = String(body.action || "save").trim();

    const provider: WhatsappProvider = body.wa_provider === "fonnte" ? "fonnte" : "callmebot";
    const targetPhone =
      normalizeWhatsappNumber(String(body.wa_target_phone || "")) ||
      normalizeWhatsappNumber(DEFAULT_ADMIN_WHATSAPP);
    let apiKey = String(body.wa_api_key ?? "").trim();
    if (apiKey === "********") {
      const { data } = await auth.userClient
        .from("soil_admin_settings")
        .select("wa_api_key")
        .eq("id", 1)
        .single();
      if (!data) return jsonError("Token belum tersedia", 400);
      apiKey = data.wa_api_key;
    }
    const enabled = body.wa_enabled === undefined ? true : Boolean(body.wa_enabled);

    // Simpan perubahan ke `soil_admin_settings`
    const { data: saved, error: saveErr } = await auth.userClient
      .from("soil_admin_settings")
      .upsert({
        id: 1,
        wa_enabled: enabled,
        wa_provider: provider,
        wa_target_phone: targetPhone,
        wa_api_key: apiKey,
        updated_at: new Date().toISOString(),
      })
      .select()
      .single();

    if (saveErr) {
      return jsonError("Gagal menyimpan pengaturan WhatsApp.", 500, {
        details: saveErr.message,
      });
    }

    if (action === "test") {
      const testMessage = buildSignupWaMessage({
        fullName: "Contoh Petani Baru (Tes Sistem)",
        phoneWa: "081234567890",
        email: "petani.baru@contoh.id",
        isTest: true,
      });

      const sendRes = await sendAdminWhatsappNotification({
        provider,
        targetPhone,
        apiKey,
        message: testMessage,
      });

      if (!sendRes.ok) {
        return jsonError(sendRes.detail, 400);
      }

      return jsonOk({
        status: "ok",
        message: sendRes.detail,
        settings: { ...saved, wa_api_key: apiKey ? "********" : "" },
      });
    }

    return jsonOk({
      status: "ok",
      message: "Pengaturan notifikasi WhatsApp berhasil disimpan.",
      settings: { ...saved, wa_api_key: apiKey ? "********" : "" },
    });
  } catch (err: unknown) {
    return jsonError(getErrorMessage(err, "Gagal memproses pengaturan WhatsApp Admin."), 400);
  }
}
