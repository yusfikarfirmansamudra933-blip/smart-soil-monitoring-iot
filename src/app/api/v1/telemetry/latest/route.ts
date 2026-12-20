import { freshnessMs } from "@/lib/freshness";
/**
 * @file telemetry/latest/route.ts
 * @description Endpoint `GET /api/v1/telemetry/latest` untuk membaca rekaman
 * telemetri terbaru beserta status kesegaran data (`is_stale`) dan pemisahan
 * ketat antara data simulasi (`is_demo: true`) dan perangkat nyata (`is_demo: false`).
 * Terproteksi oleh `requireDeviceAccess`.
 */

import { NextRequest } from "next/server";
import { isTimestampStale, jsonError, jsonOk, resolveDeviceId } from "@/lib/api-utils";
import { requireDeviceAccess } from "@/lib/auth-server";

// ─── HTTP GET Handler ───────────────────────────────────────────────────────

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const deviceId = resolveDeviceId(searchParams.get("device_id"));
  const isDemo = searchParams.get("is_demo") === "true";

  const access = await requireDeviceAccess(req, deviceId);
  if (!access.ok) return access.response;
  const { data: cfg } = await access.userClient
    .from("soil_device_configs")
    .select("send_interval_sec")
    .eq("device_id", deviceId)
    .maybeSingle();
  const age = freshnessMs(cfg?.send_interval_sec);

  const { data: telemetry, error } = await access.userClient
    .from("soil_telemetry")
    .select("*")
    .eq("device_id", deviceId)
    .eq("is_demo", isDemo)
    .order("ts", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    return jsonError("Failed to fetch latest telemetry", 500, {
      details: error.message,
    });
  }

  // Tandai stale (> 30 detik) agar data lama tidak pernah ditampilkan seolah-olah real-time
  const d = access.device;
  const isTelemetryStale = !telemetry || isTimestampStale(telemetry.ts, age);
  const isDeviceStale = isTimestampStale(d.last_seen, age);
  const isStale = isTelemetryStale || isDeviceStale;

  const safeDevice = {
    device_id: d.device_id,
    name: d.name,
    location: d.location,
    firmware_version: d.firmware_version,
    esp32_status: isStale ? "offline" : d.esp32_status,
    modem_status: isStale ? "disconnected" : d.modem_status,
    signal_rssi: isStale ? null : d.signal_rssi,
    modem_quota_mb: d.modem_quota_mb,
    modem_credit_rp: d.modem_credit_rp,
    buzzer_active: isStale ? false : d.buzzer_active,
    sensor_ph_status: isStale ? "offline" : d.sensor_ph_status,
    sensor_dms_status: isStale ? "offline" : d.sensor_dms_status,
    sensor_temp_status: isStale ? "offline" : d.sensor_temp_status,
    uptime_seconds: d.uptime_seconds,
    last_seen: d.last_seen,
    is_stale: isStale,
  };

  return jsonOk({
    device_id: deviceId,
    is_demo: isDemo,
    is_stale: isStale,
    telemetry: isStale ? null : telemetry,
    last_historical_ts: telemetry?.ts ?? d.last_seen ?? null,
    device: safeDevice,
    server_time: new Date().toISOString(),
  });
}
