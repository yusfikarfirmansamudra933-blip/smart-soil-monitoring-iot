/**
 * @file telemetry/history/route.ts
 * @description Endpoint `GET /api/v1/telemetry/history` untuk mengambil deret waktu
 * telemetri historis dalam urutan kronologis guna kebutuhan grafik Recharts & ekspor CSV.
 */

import { NextRequest } from "next/server";
import { clampNumber, jsonError, jsonOk, resolveDeviceId } from "@/lib/api-utils";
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
  const limit = clampNumber(Number(searchParams.get("limit") || 120) || 120, 1, 500);

  const access = await requireDeviceAccess(req, deviceId);
  if (!access.ok) return access.response;

  const hasValidStart = Boolean(startDate && !Number.isNaN(Date.parse(startDate)));
  const hasValidEnd = Boolean(endDate && !Number.isNaN(Date.parse(endDate)));

  const offset = Number(searchParams.get("offset") ?? 0);
  const mode = searchParams.get("mode");
  if (
    !Number.isSafeInteger(offset) ||
    offset < 0 ||
    !Number.isInteger(limit) ||
    (startDate && !hasValidStart) ||
    (endDate && !hasValidEnd)
  )
    return jsonError("Filter tidak valid", 400);
  const until = endDate ? Date.parse(endDate) : Date.now();
  const since = startDate ? Date.parse(startDate) : until - (RANGE_MS[range] || ONE_DAY_MS);
  if (since > until) return jsonError("Urutan tanggal tidak valid", 400);

  // Ambil data terbaru terlebih dahulu (descending), lalu balikkan agar grafik urut kronologis
  if (mode === "summary") {
    const { data, error } = await access.userClient.rpc("soil_history_summary", {
      p_device: deviceId,
      p_start: new Date(since).toISOString(),
      p_end: new Date(until).toISOString(),
      p_demo: isDemo,
    });
    if (error) return jsonError("Agregasi riwayat gagal", 500);
    return jsonOk({
      records: data ?? [],
      count: (data ?? []).reduce((n: number, r: { samples: number }) => n + Number(r.samples), 0),
    });
  }
  const { data, error } = await access.userClient
    .from("soil_telemetry")
    .select(TELEMETRY_HISTORY_COLUMNS)
    .eq("device_id", deviceId)
    .eq("is_demo", isDemo)
    .gte("ts", new Date(since).toISOString())
    .lte("ts", new Date(until).toISOString())
    .order("ts", { ascending: false })
    .order("id", { ascending: false })
    .range(offset, offset + limit - 1);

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
