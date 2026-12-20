/**
 * @file device/config/route.ts
 * @description Endpoint `GET` dan `POST /api/v1/device/config`:
 * - GET memerlukan API key perangkat atau sesi pemilik.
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
import { batterySettings } from "@/lib/battery";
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
    ...(body.active_crop ? { active_crop: String(body.active_crop).slice(0, 60) } : {}),
    ...(rawPlantingDate !== undefined ? { planting_date: rawPlantingDate } : {}),
    ...(hasLat ? { weather_lat: clampNumber(Number(body.weather_lat), -90, 90) } : {}),
    ...(hasLon ? { weather_lon: clampNumber(Number(body.weather_lon), -180, 180) } : {}),
    ...(typeof body.weather_location_name === "string"
      ? {
          weather_location_name: body.weather_location_name.trim().slice(0, 80) || "Lokasi Kebun",
        }
      : {}),
    read_interval_sec: clampNumber(Number(body.read_interval_sec ?? 2) || 2, 1, 86400),
    send_interval_sec: clampNumber(Number(body.send_interval_sec ?? 2) || 2, 1, 86400),
    timezone: String(body.timezone || "Asia/Jakarta"),
    ph_interface_mode: String(body.ph_interface_mode || "pending_datasheet"),
    dms_interface_mode: String(body.dms_interface_mode || "pending_datasheet"),
    dms_calibrated: Boolean(body.dms_calibrated ?? false),
    dms_raw_dry: Number(body.dms_raw_dry ?? 3200),
    dms_raw_wet: Number(body.dms_raw_wet ?? 1400),
    ph_cal_offset: Number(body.ph_cal_offset ?? 0),
    ph_min_alarm: clampNumber(Number(body.ph_min_alarm ?? 5.5), 0, 14),
    ph_max_alarm: clampNumber(Number(body.ph_max_alarm ?? 7.5), 0, 14),
    moisture_min_alarm: clampNumber(Number(body.moisture_min_alarm ?? 30), 0, 100),
    moisture_max_alarm: clampNumber(Number(body.moisture_max_alarm ?? 80), 0, 100),
    temp_min_alarm: clampNumber(Number(body.temp_min_alarm ?? 18), -20, 85),
    temp_max_alarm: clampNumber(Number(body.temp_max_alarm ?? 34), -20, 85),
    ...(body.battery_profile === undefined && body.battery_low_alarm === undefined
      ? {}
      : batterySettings(
          body.battery_profile === undefined
            ? Number(body.battery_low_alarm) > 5
              ? "3S"
              : "1S6P"
            : body.battery_profile,
          body.battery_low_alarm
        )),
    modem_quota_min_mb: Math.max(0, Number(body.modem_quota_min_mb ?? 500)),
    modem_credit_min_rp: Math.max(0, Number(body.modem_credit_min_rp ?? 10000)),
    buzzer_enabled: Boolean(body.buzzer_enabled ?? true),
    updated_at: new Date().toISOString(),
  };
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const deviceId = resolveDeviceId(searchParams.get("device_id"));

  if (!isValidDeviceId(deviceId)) {
    return jsonError("Format device_id tidak valid.", 400);
  }

  const key = req.headers.get("x-api-key")?.trim();
  if (key) {
    const { data, error } = await supabase.rpc("device_api_get_telemetry_context", {
      p_device_id: deviceId,
      p_api_key: key,
    });
    if (error) return jsonError("Konfigurasi tidak tersedia", 503);
    if (!data?.authorized) return jsonError("Unauthorized", 401);
    const cfg = { ...DEFAULT_CONFIG, ...data.config };
    const fields = [
      "read_interval_sec",
      "send_interval_sec",
      "battery_profile",
      "battery_low_alarm",
      "moisture_min_alarm",
      "dms_raw_dry",
      "dms_raw_wet",
      "modem_quota_min_mb",
      "modem_credit_min_rp",
      "buzzer_enabled",
      "force_power_save",
    ];
    return jsonOk({ config: Object.fromEntries(fields.map((k) => [k, cfg[k]])) });
  }
  const access = await requireDeviceAccess(req, deviceId);
  if (!access.ok) return access.response;
  const { data, error } = await access.userClient
    .from("soil_device_configs")
    .select("*")
    .eq("device_id", deviceId)
    .maybeSingle();
  if (error) return jsonError("Gagal memuat konfigurasi", 503);
  const { name, location, firmware_version } = access.device;
  return jsonOk({
    config: data ?? { ...DEFAULT_CONFIG, device_id: deviceId },
    device: { device_id: deviceId, name, location, firmware_version },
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

    const candidate = buildValidatedConfigPayload(deviceId, body);
    if (
      Object.values(candidate).some(
        (value) => typeof value === "number" && !Number.isFinite(value)
      ) ||
      ["ph", "moisture", "temp"].some(
        (k) => Number(candidate[k + "_min_alarm"]) >= Number(candidate[k + "_max_alarm"])
      ) ||
      candidate.dms_raw_dry === candidate.dms_raw_wet ||
      !Number.isInteger(candidate.send_interval_sec) ||
      !Number.isInteger(candidate.read_interval_sec)
    )
      return jsonError("Batas atau interval tidak valid", 400);
    try {
      new Intl.DateTimeFormat("id-ID", { timeZone: String(candidate.timezone) });
    } catch {
      return jsonError("Zona waktu tidak valid", 400);
    }
    if (body.device_identity && typeof body.device_identity === "object") {
      const identity = body.device_identity as Record<string, unknown>;
      const { error: identityError } = await access.userClient
        .from("soil_devices")
        .update({
          name: String(identity.name || DEFAULT_DEVICE_IDENTITY.name).slice(0, 80),
          location: String(identity.location || DEFAULT_DEVICE_IDENTITY.location).slice(0, 120),
          firmware_version: String(
            identity.firmware_version || DEFAULT_DEVICE_IDENTITY.firmware_version
          ).slice(0, 40),
        })
        .eq("device_id", deviceId)
        .select("device_id")
        .single();
      if (identityError) return jsonError("Identitas gagal disimpan", 500);
    }

    const configPayload = candidate;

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
