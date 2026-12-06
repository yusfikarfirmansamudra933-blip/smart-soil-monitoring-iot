/**
 * @file device/status/route.ts
 * @description Endpoint `GET /api/v1/device/status` untuk memeriksa status koneksi
 * ESP32-S3 N16R8, sinyal Modem 4G LTE, sisa pulsa/kuota, status sensor modular,
 * serta deteksi otomatis perangkat offline jika tidak melapor > 5 menit.
 * Terproteksi oleh `requireDeviceAccess`.
 */

import { NextRequest } from "next/server";
import { isTimestampStale, jsonOk, resolveDeviceId } from "@/lib/api-utils";
import { requireDeviceAccess } from "@/lib/auth-server";

// ─── HTTP GET Handler ───────────────────────────────────────────────────────

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const deviceId = resolveDeviceId(searchParams.get("device_id"));

  const access = await requireDeviceAccess(req, deviceId);
  if (!access.ok) return access.response;

  const device = access.device;
  const isOffline = isTimestampStale(device.last_seen);

  return jsonOk({
    device_id: device.device_id,
    name: device.name,
    location: device.location,
    firmware_version: device.firmware_version,
    esp32_status: isOffline ? "offline" : device.esp32_status,
    modem_status: isOffline ? "disconnected" : device.modem_status,
    signal_rssi: device.signal_rssi,
    modem_quota_mb: device.modem_quota_mb,
    modem_credit_rp: device.modem_credit_rp,
    buzzer_active: device.buzzer_active,
    sensor_ph_status: device.sensor_ph_status,
    sensor_dms_status: device.sensor_dms_status,
    sensor_temp_status: device.sensor_temp_status,
    uptime_seconds: device.uptime_seconds,
    last_seen: device.last_seen,
    is_stale: isOffline,
    subscription_plan: device.subscription_plan,
    pro_expires_at: device.pro_expires_at,
    is_pro_active: access.isProActive,
    days_remaining: access.daysRemaining,
  });
}
