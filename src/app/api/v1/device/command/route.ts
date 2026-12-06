/**
 * @file device/command/route.ts
 * @description Endpoint `POST /api/v1/device/command` untuk mengirim perintah
 * kendali jarak jauh ke node ESP32-S3 N16R8: kalibrasi pH netral otomatis,
 * sakelar mode hemat daya (80 MHz), tes bunyi Active Buzzer, reset meteran Wh,
 * reboot MCU, serta pembaruan firmware nirkabel (OTA).
 * Terproteksi oleh `requireDeviceAccess`.
 */

import { SupabaseClient } from "@supabase/supabase-js";
import { NextRequest } from "next/server";
import {
  getErrorMessage,
  jsonError,
  jsonOk,
  resolveDeviceId,
} from "@/lib/api-utils";
import { requireDeviceAccess } from "@/lib/auth-server";
import { DEFAULT_CONFIG } from "@/lib/default-config";
import { SoilDeviceConfig } from "@/lib/types";

// ─── Allowed Remote Commands & Messages ─────────────────────────────────────

const ALLOWED_ONE_SHOT_COMMANDS = new Set([
  "ring_buzzer",
  "reset_energy",
  "reboot_mcu",
  "ota_update",
]);

const ONE_SHOT_COMMAND_LABELS: Record<string, string> = {
  ring_buzzer:
    "Perintah Tes Bunyi Buzzer dikirim! Buzzer di ESP32-S3 akan berbunyi pada siklus telemetri berikutnya (~2 detik).",
  reset_energy:
    "Perintah Reset Meteran Energi (Wh) dikirim! Akumulasi Wh Surya & Baterai di ESP32-S3 segera di-nolkan.",
  reboot_mcu:
    "Perintah Restart Jarak Jauh dikirim! ESP32-S3 akan reboot otomatis dalam ~2 detik.",
  ota_update:
    "Perintah Wireless OTA Update dikirim! ESP32-S3 sedang mengunduh firmware terbaru lewat WiFi/4G, menulis ke partisi OTA, lalu reboot otomatis (~20–45 detik).",
};

// ─── Command Sub-Handlers ───────────────────────────────────────────────────

async function handleCalibratePhNeutral(
  userClient: SupabaseClient,
  deviceId: string,
  baseCfg: SoilDeviceConfig,
  rawTargetPh: unknown
) {
  const targetPh =
    typeof rawTargetPh === "number" && Number.isFinite(rawTargetPh)
      ? rawTargetPh
      : 7.0;

  const { data: latestRow } = await userClient
    .from("soil_telemetry")
    .select("id, soil_ph, soil_ph_raw")
    .eq("device_id", deviceId)
    .eq("is_demo", false)
    .order("ts", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (
    !latestRow ||
    (latestRow.soil_ph === null && latestRow.soil_ph_raw === null)
  ) {
    return jsonError(
      "Belum ada pembacaan sensor pH aktif untuk dikalibrasi.",
      400
    );
  }

  const basePh =
    latestRow.soil_ph !== null && latestRow.soil_ph !== undefined
      ? Number(latestRow.soil_ph) - Number(baseCfg.ph_cal_offset ?? 0)
      : -0.0233 * (Number(latestRow.soil_ph_raw) / 4.0) + 12.698;

  const newOffset = Number((targetPh - basePh).toFixed(2));

  const { data: updated, error } = await userClient
    .from("soil_device_configs")
    .upsert({
      ...baseCfg,
      ph_cal_offset: newOffset,
      updated_at: new Date().toISOString(),
    })
    .select()
    .single();

  if (error) {
    return jsonError(error.message, 500);
  }

  const zeroAdcNote =
    latestRow.soil_ph_raw === 0
      ? " (Catatan: ADC mentah terdeteksi 0 — cek apakah 2 kabel probe ke modul DMS terbalik agar pembacaan asam/basa tetap bergerak dinamis)."
      : "";

  const sign = newOffset >= 0 ? "+" : "";
  return jsonOk({
    status: "ok",
    message: `Kalibrasi pH selesai! Offset disetel ke ${sign}${newOffset} sehingga tanah saat ini menjadi pH ${targetPh.toFixed(2)}.${zeroAdcNote}`,
    ph_cal_offset: newOffset,
    config: updated,
  });
}

async function handleTogglePowerSave(
  userClient: SupabaseClient,
  baseCfg: SoilDeviceConfig,
  rawForcePowerSave: unknown
) {
  const nextForce =
    typeof rawForcePowerSave === "boolean"
      ? rawForcePowerSave
      : !Boolean(baseCfg.force_power_save);

  const { data: updated, error } = await userClient
    .from("soil_device_configs")
    .upsert({
      ...baseCfg,
      force_power_save: nextForce,
      updated_at: new Date().toISOString(),
    })
    .select()
    .single();

  if (error) {
    return jsonError(error.message, 500);
  }

  return jsonOk({
    status: "ok",
    message: nextForce
      ? "Mode Paksa Hemat Daya (80 MHz) diaktifkan — ESP32-S3 menyesuaikan pada siklus berikutnya (~2 detik)."
      : "Mode Paksa Hemat Daya dimatikan — ESP32-S3 kembali ke mode otomatis (240 MHz).",
    force_power_save: nextForce,
    config: updated,
  });
}

// ─── HTTP POST Handler ──────────────────────────────────────────────────────

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as Record<string, unknown>;
    const deviceId = resolveDeviceId(body.device_id);
    const command = String(body.command || "").trim();
    const customOtaUrl =
      typeof body.ota_url === "string" ? body.ota_url.trim() : "";

    const access = await requireDeviceAccess(req, deviceId);
    if (!access.ok) return access.response;

    const { data: existing } = await access.userClient
      .from("soil_device_configs")
      .select("*")
      .eq("device_id", deviceId)
      .maybeSingle();

    const baseCfg: SoilDeviceConfig = {
      ...DEFAULT_CONFIG,
      ...(existing || {}),
      device_id: deviceId,
    };

    // 1. Kalibrasi titik netral pH tanah
    if (command === "calibrate_ph_neutral") {
      return handleCalibratePhNeutral(
        access.userClient,
        deviceId,
        baseCfg,
        body.target_ph
      );
    }

    // 2. Sakelar mode hemat daya paksa (80 MHz vs 240 MHz)
    if (command === "toggle_power_save") {
      return handleTogglePowerSave(
        access.userClient,
        baseCfg,
        body.force_power_save
      );
    }

    // 3. Antrean perintah satu kali (one-shot command) untuk siklus telemetri berikutnya
    if (!ALLOWED_ONE_SHOT_COMMANDS.has(command)) {
      return jsonError("Perintah jarak jauh tidak dikenali.", 400);
    }

    let pendingValue = command;
    if (
      command === "ota_update" &&
      customOtaUrl.length > 10 &&
      (customOtaUrl.startsWith("https://") ||
        customOtaUrl.startsWith("http://"))
    ) {
      pendingValue = `ota_update:${customOtaUrl}`;
    }

    const { data: updated, error } = await access.userClient
      .from("soil_device_configs")
      .upsert({
        ...baseCfg,
        pending_command: pendingValue,
        updated_at: new Date().toISOString(),
      })
      .select()
      .single();

    if (error) {
      return jsonError(error.message, 500);
    }

    return jsonOk({
      status: "ok",
      message: ONE_SHOT_COMMAND_LABELS[command] || "Perintah dikirim.",
      config: updated,
    });
  } catch (err: unknown) {
    return jsonError(
      getErrorMessage(err, "Gagal mengirim perintah ke perangkat."),
      500
    );
  }
}
