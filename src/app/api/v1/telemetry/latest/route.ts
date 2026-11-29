/**
 * @file telemetry/latest/route.ts
 * @description Endpoint `GET /api/v1/telemetry/latest` untuk membaca rekaman
 * telemetri terbaru beserta status kesegaran data (`is_stale`) dan pemisahan
 * ketat antara data simulasi (`is_demo: true`) dan perangkat nyata (`is_demo: false`).
 */

import { NextRequest } from "next/server";
import {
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
  const isDemo = searchParams.get("is_demo") === "true";

  const [{ data: telemetry, error }, { data: device }] = await Promise.all([
    supabase
      .from("soil_telemetry")
      .select("*")
      .eq("device_id", deviceId)
      .eq("is_demo", isDemo)
      .order("ts", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("soil_devices")
      .select(PUBLIC_DEVICE_STATUS_COLUMNS)
      .eq("device_id", deviceId)
      .maybeSingle(),
  ]);

  if (error) {
    return jsonError("Failed to fetch latest telemetry", 500, {
      details: error.message,
    });
  }

  // Tandai stale (> 5 menit) agar data lama tidak pernah ditampilkan seolah-olah real-time
  const isStale = !telemetry || isTimestampStale(telemetry.ts);

  return jsonOk({
    device_id: deviceId,
    is_demo: isDemo,
    is_stale: isStale,
    telemetry: telemetry || null,
    device: device || null,
    server_time: new Date().toISOString(),
  });
}
