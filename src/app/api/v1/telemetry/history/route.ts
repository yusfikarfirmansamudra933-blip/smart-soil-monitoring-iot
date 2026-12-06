/**
 * @file telemetry/history/route.ts
 * @description Endpoint `GET /api/v1/telemetry/history` untuk mengambil deret waktu
 * telemetri historis dalam urutan kronologis guna kebutuhan grafik Recharts & ekspor CSV.
 * Terproteksi oleh `requireDeviceAccess` dan membatasi rentang > 24 jam khusus Paket Pro.
 */

import { NextRequest } from "next/server";
import {
  clampNumber,
  jsonError,
  jsonOk,
  resolveDeviceId,
} from "@/lib/api-utils";
import { requireDeviceAccess } from "@/lib/auth-server";

// ─── Constants ──────────────────────────────────────────────────────────────

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

const RANGE_MS: Record<string, number> = {
  "1h": 60 * 60 * 1000,
  "6h": 6 * 60 * 60 * 1000,
  "24h": ONE_DAY_MS,
  "7d": 7 * ONE_DAY_MS,
  "30d": 30 * ONE_DAY_MS,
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
  const limit = clampNumber(
    Number(searchParams.get("limit") || 120) || 120,
    1,
    500
  );

  const access = await requireDeviceAccess(req, deviceId);
  if (!access.ok) return access.response;

  const hasValidStart = Boolean(
    startDate && !Number.isNaN(Date.parse(startDate))
  );
  const hasValidEnd = Boolean(endDate && !Number.isNaN(Date.parse(endDate)));

  if (!access.isProActive) {
    let exceeds24h = false;

    if (hasValidStart && startDate) {
      const startMs = Date.parse(startDate);
      const endMs = hasValidEnd && endDate ? Date.parse(endDate) : Date.now();
      if (endMs - startMs > ONE_DAY_MS || Date.now() - startMs > ONE_DAY_MS) {
        exceeds24h = true;
      }
    } else if (range === "7d" || range === "30d") {
      exceeds24h = true;
    }

    if (exceeds24h) {
      return jsonError("Pro Subscription Required", 403, {
        message: "Riwayat grafik > 24 jam khusus Paket Pro.",
      });
    }
  }

  // Ambil data terbaru terlebih dahulu (descending), lalu balikkan agar grafik urut kronologis
  let query = access.userClient
    .from("soil_telemetry")
    .select(TELEMETRY_HISTORY_COLUMNS)
    .eq("device_id", deviceId)
    .eq("is_demo", isDemo)
    .order("ts", { ascending: false })
    .limit(limit);

  if (hasValidStart && startDate) {
    query = query.gte("ts", new Date(startDate).toISOString());
  } else {
    const duration = RANGE_MS[range] || RANGE_MS["24h"];
    const since = new Date(Date.now() - duration).toISOString();
    query = query.gte("ts", since);
  }

  if (hasValidEnd && endDate) {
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
