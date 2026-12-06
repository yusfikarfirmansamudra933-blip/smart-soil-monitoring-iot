/**
 * @file admin/devices/route.ts
 * @description Endpoint `GET` dan `POST /api/v1/admin/devices` khusus Owner Admin
 * untuk melihat seluruh unit terdaftar (termasuk API Key & Claim PIN), membuat
 * unit baru, memperpanjang langganan Pro, atau mereset kepemilikan perangkat.
 */

import crypto from "crypto";
import { NextRequest } from "next/server";
import {
  DEVICE_ID_REGEX,
  getErrorMessage,
  isTimestampStale,
  jsonError,
  jsonOk,
} from "@/lib/api-utils";
import {
  computeSubscriptionStatus,
  requireOwnerAdmin,
} from "@/lib/auth-server";
import type { AdminDeviceSummary } from "@/lib/types";

interface AdminDeviceRpcRow {
  device_id: string;
  name: string;
  location: string;
  firmware_version: string;
  api_key: string;
  claim_pin: string | null;
  esp32_status: "online" | "offline";
  modem_status: "connected" | "disconnected" | "weak_signal";
  signal_rssi?: number | null;
  last_seen: string | null;
  subscription_plan: "basic" | "pro";
  pro_expires_at: string | null;
  owner_user_id: string | null;
  owner_email?: string | null;
  owner_full_name?: string | null;
  owner_phone_wa?: string | null;
  created_at: string;
}

const ALLOWED_EXTENSION_DAYS = new Set([30, 90, 365]);

function enrichAdminDevice(row: AdminDeviceRpcRow): AdminDeviceSummary {
  const isStale = isTimestampStale(row.last_seen);
  const sub = computeSubscriptionStatus(
    row.subscription_plan,
    row.pro_expires_at
  );

  return {
    device_id: row.device_id,
    name: row.name,
    location: row.location,
    firmware_version: row.firmware_version,
    api_key: row.api_key,
    claim_pin: row.claim_pin ?? null,
    esp32_status: isStale ? "offline" : row.esp32_status,
    modem_status: isStale ? "disconnected" : row.modem_status,
    last_seen: row.last_seen,
    is_stale: isStale,
    subscription_plan: row.subscription_plan,
    pro_expires_at: row.pro_expires_at,
    is_pro_active: sub.is_pro_active,
    days_remaining: sub.days_remaining,
    owner_user_id: row.owner_user_id ?? null,
    owner_email: row.owner_email ?? null,
    owner_full_name: row.owner_full_name ?? null,
    owner_phone_wa: row.owner_phone_wa ?? null,
    created_at: row.created_at,
  };
}

function generateClaimPin(): string {
  return crypto.randomInt(100000, 1000000).toString();
}

function generateApiKey(deviceId: string): string {
  const slug = deviceId
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return `sk_soil_${slug || "unit"}_${crypto.randomBytes(8).toString("hex")}`;
}

function computeNextDeviceId(existing: AdminDeviceRpcRow[]): string {
  let maxNum = 1;
  for (const row of existing) {
    const match = /^SOIL-(\d+)$/i.exec(row.device_id.trim());
    if (match) {
      const n = Number(match[1]);
      if (Number.isFinite(n) && n > maxNum) {
        maxNum = n;
      }
    }
  }
  return `SOIL-${String(maxNum + 1).padStart(3, "0")}`;
}

// ─── HTTP GET Handler ───────────────────────────────────────────────────────

export async function GET(req: NextRequest) {
  const auth = await requireOwnerAdmin(req);
  if (!auth.ok) return auth.response;

  const { data, error } = await auth.userClient.rpc("admin_list_soil_devices");

  if (error) {
    return jsonError("Gagal mengambil daftar perangkat admin.", 500, {
      details: error.message,
    });
  }

  const rows = (data || []) as AdminDeviceRpcRow[];
  const devices = rows.map(enrichAdminDevice);

  return jsonOk({ devices });
}

// ─── HTTP POST Handler ──────────────────────────────────────────────────────

export async function POST(req: NextRequest) {
  const auth = await requireOwnerAdmin(req);
  if (!auth.ok) return auth.response;

  try {
    const body = (await req.json()) as Record<string, unknown>;
    const action =
      typeof body.action === "string" && body.action.trim()
        ? body.action.trim()
        : "create";

    if (action === "create") {
      let deviceId =
        typeof body.device_id === "string" ? body.device_id.trim() : "";

      if (!deviceId) {
        const { data: existingRows, error: listErr } =
          await auth.userClient.rpc("admin_list_soil_devices");
        if (listErr) {
          return jsonError("Gagal membuat ID perangkat otomatis.", 500, {
            details: listErr.message,
          });
        }
        deviceId = computeNextDeviceId(
          (existingRows || []) as AdminDeviceRpcRow[]
        );
      }

      if (!DEVICE_ID_REGEX.test(deviceId) || deviceId.length < 3) {
        return jsonError("Format device_id tidak valid.", 400, {
          message:
            "device_id harus 3–32 karakter (alfanumerik, '-', atau '_').",
        });
      }

      const name =
        typeof body.name === "string" && body.name.trim()
          ? body.name.trim().slice(0, 80)
          : `Smart Soil Station (${deviceId})`;
      const location =
        typeof body.location === "string" && body.location.trim()
          ? body.location.trim().slice(0, 120)
          : "Lahan Pertanian";
      const apiKey = generateApiKey(deviceId);
      const claimPin = generateClaimPin();

      const { data, error } = await auth.userClient.rpc(
        "admin_create_soil_device",
        {
          p_device_id: deviceId,
          p_name: name,
          p_location: location,
          p_api_key: apiKey,
          p_claim_pin: claimPin,
        }
      );

      if (error) {
        const status = error.code === "23505" ? 409 : 400;
        return jsonError("Gagal membuat perangkat baru.", status, {
          message: error.message,
        });
      }

      const created = data as AdminDeviceRpcRow;
      return jsonOk(
        {
          status: "ok",
          message: `Unit ${deviceId} berhasil dibuat dengan Claim PIN ${claimPin}.`,
          device: enrichAdminDevice(created),
        },
        201
      );
    }

    if (action === "extend_subscription") {
      const deviceId =
        typeof body.device_id === "string" ? body.device_id.trim() : "";
      const days = Number(body.days);

      if (!DEVICE_ID_REGEX.test(deviceId)) {
        return jsonError("Format device_id tidak valid.", 400);
      }

      if (!ALLOWED_EXTENSION_DAYS.has(days)) {
        return jsonError("Durasi perpanjangan tidak valid.", 400, {
          message: "Pilihan durasi hanya 30, 90, atau 365 hari.",
        });
      }

      const { data, error } = await auth.userClient.rpc(
        "admin_extend_soil_subscription",
        {
          p_device_id: deviceId,
          p_days: days,
        }
      );

      if (error) {
        const status = error.code === "P0002" ? 404 : 500;
        return jsonError("Gagal memperpanjang langganan Pro.", status, {
          message: error.message,
        });
      }

      const updated = data as AdminDeviceRpcRow;
      return jsonOk({
        status: "ok",
        message: `Langganan Pro untuk ${deviceId} berhasil diperpanjang +${days} hari.`,
        device: enrichAdminDevice(updated),
      });
    }

    if (action === "reset_ownership") {
      const deviceId =
        typeof body.device_id === "string" ? body.device_id.trim() : "";

      if (!DEVICE_ID_REGEX.test(deviceId)) {
        return jsonError("Format device_id tidak valid.", 400);
      }

      const newClaimPin = generateClaimPin();
      const { data, error } = await auth.userClient.rpc(
        "admin_reset_soil_ownership",
        {
          p_device_id: deviceId,
          p_new_claim_pin: newClaimPin,
        }
      );

      if (error) {
        const status = error.code === "P0002" ? 404 : 500;
        return jsonError("Gagal mereset kepemilikan perangkat.", status, {
          message: error.message,
        });
      }

      const updated = data as AdminDeviceRpcRow;
      return jsonOk({
        status: "ok",
        message: `Kepemilikan ${deviceId} direset. Claim PIN baru: ${newClaimPin}.`,
        device: enrichAdminDevice(updated),
      });
    }

    return jsonError("Aksi admin tidak dikenali.", 400);
  } catch (err: unknown) {
    return jsonError(
      getErrorMessage(err, "Payload permintaan admin tidak valid."),
      400
    );
  }
}
