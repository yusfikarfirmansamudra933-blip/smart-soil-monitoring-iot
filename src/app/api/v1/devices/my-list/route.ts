/**
 * @file devices/my-list/route.ts
 * @description Endpoint `GET /api/v1/devices/my-list` untuk mengambil daftar
 * perangkat yang dimiliki pengguna terautentikasi (atau seluruh perangkat untuk
 * Owner Admin) beserta status kesegaran data & langganan Basic/Pro.
 */

import { NextRequest } from "next/server";
import { isTimestampStale, jsonError, jsonOk } from "@/lib/api-utils";
import {
  computeSubscriptionStatus,
  requireAuthenticatedUser,
  SAFE_DEVICE_SELECT_COLUMNS,
  SafeDeviceRow,
} from "@/lib/auth-server";
import type { CustomerDeviceSummary } from "@/lib/types";

export async function GET(req: NextRequest) {
  const auth = await requireAuthenticatedUser(req);
  if (!auth.ok) return auth.response;

  const { data, error } = await auth.userClient
    .from("soil_devices")
    .select(SAFE_DEVICE_SELECT_COLUMNS)
    .order("created_at", { ascending: true });

  if (error) {
    return jsonError("Gagal mengambil daftar perangkat.", 500, {
      details: error.message,
    });
  }

  const rows = (data || []) as SafeDeviceRow[];
  const devices: CustomerDeviceSummary[] = rows.map((d) => {
    const isStale = isTimestampStale(d.last_seen);
    const sub = computeSubscriptionStatus(
      d.subscription_plan,
      d.pro_expires_at,
      auth.profile.role
    );

    return {
      device_id: d.device_id,
      name: d.name,
      location: d.location,
      firmware_version: d.firmware_version,
      esp32_status: isStale ? "offline" : d.esp32_status,
      modem_status: isStale ? "disconnected" : d.modem_status,
      last_seen: d.last_seen,
      is_stale: isStale,
      subscription_plan: d.subscription_plan,
      pro_expires_at: d.pro_expires_at,
      is_pro_active: sub.is_pro_active,
      days_remaining: sub.days_remaining,
    };
  });

  return jsonOk({
    devices,
    profile: auth.profile,
  });
}
