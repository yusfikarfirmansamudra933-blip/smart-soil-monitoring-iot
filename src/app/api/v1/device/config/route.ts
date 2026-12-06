/**
 * @file device/config/route.ts
 * @description Endpoint `GET` dan `POST /api/v1/device/config`:
 * - `GET` tetap terbuka bagi firmware ESP32-S3 melalui RPC `device_api_get_config_public`
 *   (hanya mengembalikan konfigurasi dan identitas publik tanpa `api_key`/`claim_pin`).
 * - `POST` wajib terautentikasi sebagai pemilik perangkat atau Owner Admin (`requireDeviceAccess`).
 */

import { NextRequest } from "next/server";
import {
  clampNumber,
  DEFAULT_DEVICE_IDENTITY,
  getErrorMessage,
  isValidDeviceId,
  jsonError,
  jsonOk,
  resolveDeviceId,
} from "@/lib/api-utils";
import { requireDeviceAccess } from "@/lib/auth-server";
import { DEFAULT_CONFIG } from "@/lib/default-config";
import { supabase } from "@/lib/supabase";

// ─── Config Payload Builder ─────────────────────────────────────────────────

function buildValidatedConfigPayload(
  deviceId: string,
  body: Record<string, unknown>
): Record<string, unknown> {
  const rawPlantingDate =
    body.planting_date === null || body.planting_date === ""
      ? null
      : typeof body.planting_date === "string" &&
          /^\d{4}-\d{2}-\d{2}$/.test(body.planting_date.trim())
        ? body.planting_date.trim()
        : undefined;

  const hasLat =
    body.weather_lat !== undefined &&
    body.weather_lat !== null &&
    !Number.isNaN(Number(body.weather_lat));
  const hasLon =
    body.weather_lon !== undefined &&
    body.weather_lon !== null &&
    !Number.isNaN(Number(body.weather_lon));

  return {
    device_id: deviceId,
    ...(body.active_crop
      ? { active_crop: String(body.active_crop).slice(0, 60) }
      : {}),
    ...(rawPlantingDate !== undefined
      ? { planting_date: rawPlantingDate }
      : {}),
    ...(hasLat
      ? { weather_lat: clampNumber(Number(body.weather_lat), -90, 90) }
      : {}),
    ...(hasLon
      ? { weather_lon: clampNumber(Number(body.weather_lon), -180, 180) }
      : {}),
    ...(typeof body.weather_location_name === "string"
      ? {
          weather_location_name:
            body.weather_location_name.trim().slice(0, 80) || "Lokasi Kebun",
        }
      : {}),
    read_interval_sec: clampNumber(
      Number(body.read_interval_sec ?? 2) || 2,
      1,
      86400
    ),
    send_interval_sec: clampNumber(
      Number(body.send_interval_sec ?? 2) || 2,
      1,
      86400
    ),
    timezone: String(body.timezone || "Asia/Jakarta"),
    ph_interface_mode: String(body.ph_interface_mode || "pending_datasheet"),
    dms_interface_mode: String(body.dms_interface_mode || "pending_datasheet"),
    dms_calibrated: Boolean(body.dms_calibrated ?? false),
    dms_raw_dry: Number(body.dms_raw_dry ?? 3200),
    dms_raw_wet: Number(body.dms_raw_wet ?? 1400),
    ph_cal_offset: Number(body.ph_cal_offset ?? 0),
    ph_min_alarm: clampNumber(Number(body.ph_min_alarm ?? 5.5), 0, 14),
    ph_max_alarm: clampNumber(Number(body.ph_max_alarm ?? 7.5), 0, 14),
    moisture_min_alarm: clampNumber(
      Number(body.moisture_min_alarm ?? 30),
      0,
      100
    ),
    moisture_max_alarm: clampNumber(
      Number(body.moisture_max_alarm ?? 80),
      0,
      100
    ),
    temp_min_alarm: clampNumber(Number(body.temp_min_alarm ?? 18), -20, 85),
    temp_max_alarm: clampNumber(Number(body.temp_max_alarm ?? 34), -20, 85),
    battery_low_alarm: Number(body.battery_low_alarm ?? 11.8),
    modem_quota_min_mb: Math.max(0, Number(body.modem_quota_min_mb ?? 500)),
    modem_credit_min_rp: Math.max(0, Number(body.modem_credit_min_rp ?? 10000)),
    buzzer_enabled: Boolean(body.buzzer_enabled ?? true),
    updated_at: new Date().toISOString(),
  };
}

interface PublicConfigRpcResult {
  config?: Record<string, unknown> | null;
  device?: Record<string, unknown> | null;
}

// ─── HTTP GET Handler (ESP32-S3 Public Config Lookup) ────────────────────────

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const deviceId = resolveDeviceId(searchParams.get("device_id"));

  if (!isValidDeviceId(deviceId)) {
    return jsonError("Format device_id tidak valid.", 400);
  }

  const { data: rpcRaw, error } = await supabase.rpc(
    "device_api_get_config_public",
    {
      p_device_id: deviceId,
    }
  );

  if (error) {
    return jsonError("Failed to load device config", 500, {
      details: error.message,
    });
  }

  const rpcData = (rpcRaw || {}) as PublicConfigRpcResult;

  return jsonOk({
    config: rpcData.config || { ...DEFAULT_CONFIG, device_id: deviceId },
    device: rpcData.device || {
      device_id: deviceId,
      ...DEFAULT_DEVICE_IDENTITY,
    },
  });
}

// ─── HTTP POST Handler (Authenticated Owner / Admin Only) ───────────────────

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as Record<string, unknown>;
    const deviceId = resolveDeviceId(body.device_id);

    if (!isValidDeviceId(deviceId)) {
      return jsonError("Format device_id tidak valid.", 400);
    }

    const access = await requireDeviceAccess(req, deviceId);
    if (!access.ok) return access.response;

    if (body.device_identity && typeof body.device_identity === "object") {
      const identity = body.device_identity as Record<string, unknown>;
      await access.userClient
        .from("soil_devices")
        .update({
          name: String(identity.name || DEFAULT_DEVICE_IDENTITY.name).slice(
            0,
            80
          ),
          location: String(
            identity.location || DEFAULT_DEVICE_IDENTITY.location
          ).slice(0, 120),
          firmware_version: String(
            identity.firmware_version ||
              DEFAULT_DEVICE_IDENTITY.firmware_version
          ).slice(0, 40),
        })
        .eq("device_id", deviceId);
    }

    const configPayload = buildValidatedConfigPayload(deviceId, body);

    const { data, error } = await access.userClient
      .from("soil_device_configs")
      .upsert(configPayload)
      .select()
      .single();

    if (error) {
      return jsonError("Failed to save device config", 500, {
        details: error.message,
      });
    }

    return jsonOk({
      status: "ok",
      message: "Konfigurasi perangkat berhasil diperbarui",
      config: data,
    });
  } catch (err: unknown) {
    return jsonError(getErrorMessage(err, "Invalid config payload"), 400);
  }
}
