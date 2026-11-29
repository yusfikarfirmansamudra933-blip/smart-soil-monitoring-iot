/**
 * @file device/status/route.ts
 * @description Endpoint `GET /api/v1/device/status` untuk memeriksa status koneksi
 * ESP32-S3 N16R8, sinyal Modem 4G LTE, sisa pulsa/kuota, status sensor modular,
 * serta deteksi otomatis perangkat offline jika tidak melapor > 5 menit.
 */

import { NextRequest } from "next/server";
import {
  DEFAULT_DEVICE_IDENTITY,
  isTimestampStale,
  jsonError,
  jsonOk,
  PUBLIC_DEVICE_STATUS_COLUMNS,
  resolveDeviceId,
} from "@/lib/api-utils";
import { supabase } from "@/lib/supabase";

// ─── HTTP GET Handler ───────────────────────────────────────────────────────

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const deviceId = resolveDeviceId(searchParams.get("device_id"));

  const { data: device, error } = await supabase
    .from("soil_devices")
    .select(PUBLIC_DEVICE_STATUS_COLUMNS)
    .eq("device_id", deviceId)
    .maybeSingle();

  if (error) {
    return jsonError("Failed to fetch device status", 500, {
      details: error.message,
    });
  }

  if (!device) {
    return jsonOk({
      device_id: deviceId,
      ...DEFAULT_DEVICE_IDENTITY,
      esp32_status: "offline",
      modem_status: "disconnected",
      signal_rssi: null,
      sensor_ph_status: "not_connected",
      sensor_dms_status: "not_connected",
      sensor_temp_status: "not_connected",
      uptime_seconds: 0,
      last_seen: null,
      is_stale: true,
    });
  }

  const isOffline = isTimestampStale(device.last_seen);

  return jsonOk({
    ...device,
    esp32_status: isOffline ? "offline" : device.esp32_status,
    modem_status: isOffline ? "disconnected" : device.modem_status,
    is_stale: isOffline,
  });
}
