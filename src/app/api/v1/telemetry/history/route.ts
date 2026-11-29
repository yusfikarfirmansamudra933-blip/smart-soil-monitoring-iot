/**
 * @file telemetry/history/route.ts
 * @description Endpoint `GET /api/v1/telemetry/history` untuk mengambil deret waktu
 * telemetri historis dalam urutan kronologis guna kebutuhan grafik Recharts & ekspor CSV.
 */

import { NextRequest } from "next/server";
import {
  clampNumber,
  jsonError,
  jsonOk,
  resolveDeviceId,
} from "@/lib/api-utils";
import { supabase } from "@/lib/supabase";

// ─── Constants ──────────────────────────────────────────────────────────────

const RANGE_MS: Record<string, number> = {
  "1h": 60 * 60 * 1000,
  "6h": 6 * 60 * 60 * 1000,
  "24h": 24 * 60 * 60 * 1000,
  "7d": 7 * 24 * 60 * 60 * 1000,
  "30d": 30 * 24 * 60 * 60 * 1000,
};

const TELEMETRY_HISTORY_COLUMNS =
  "id,device_id,ts,soil_ph,soil_ph_raw,soil_moisture,soil_dms_raw,soil_temperature,hardware_temperature,battery_voltage,battery_current,battery_power,battery_energy_wh,battery_remaining_hours,solar_voltage,solar_current,solar_power,solar_energy_wh,power_save_mode,charging_status,modem_quota_mb,modem_credit_rp,buzzer_active,sensor_status,is_demo";

// ─── HTTP GET Handler ───────────────────────────────────────────────────────

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const deviceId = resolveDeviceId(searchParams.get("device_id"));
  const range = searchParams.get("range") || "24h";
  const isDemo = searchParams.get("is_demo") === "true";
  const startDate = searchParams.get("start");
  const endDate = searchParams.get("end");
  const limit = clampNumber(Number(searchParams.get("limit") || 120) || 120, 1, 500);

  // Ambil data terbaru terlebih dahulu (descending), lalu balikkan agar grafik urut kronologis
  let query = supabase
    .from("soil_telemetry")
    .select(TELEMETRY_HISTORY_COLUMNS)
    .eq("device_id", deviceId)
    .eq("is_demo", isDemo)
    .order("ts", { ascending: false })
    .limit(limit);

  if (startDate && !Number.isNaN(Date.parse(startDate))) {
    query = query.gte("ts", new Date(startDate).toISOString());
  } else {
    const duration = RANGE_MS[range] || RANGE_MS["24h"];
    const since = new Date(Date.now() - duration).toISOString();
    query = query.gte("ts", since);
  }

  if (endDate && !Number.isNaN(Date.parse(endDate))) {
    query = query.lte("ts", new Date(endDate).toISOString());
  }

  const { data, error } = await query;

  if (error) {
    return jsonError("Failed to fetch telemetry history", 500, {
      details: error.message,
    });
  }

  const chronological = data ? [...data].reverse() : [];

  return jsonOk({
    device_id: deviceId,
    range,
    is_demo: isDemo,
    count: chronological.length,
    records: chronological,
  });
}
