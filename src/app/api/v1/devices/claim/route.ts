/**
 * @file devices/claim/route.ts
 * @description Endpoint `POST /api/v1/devices/claim` bagi peserta untuk mengklaim
 * kepemilikan unit hardware ESP32-S3 menggunakan `device_id` dan 6-digit `claim_pin`.
 */

import { NextRequest } from "next/server";
import {
  DEVICE_ID_REGEX,
  getErrorMessage,
  isRateLimited,
  jsonError,
  jsonOk,
} from "@/lib/api-utils";
import { requireAuthenticatedUser } from "@/lib/auth-server";

interface ClaimRpcResult {
  ok?: boolean;
  code?: string;
  message?: string;
  device?: Record<string, unknown>;
}

const CLAIM_PIN_REGEX = /^[0-9]{6}$/;

export async function POST(req: NextRequest) {
  const auth = await requireAuthenticatedUser(req);
  if (!auth.ok) return auth.response;

  if (isRateLimited(`claim:${auth.user.id}`, 10, 60_000)) {
    return jsonError("Too Many Requests", 429, {
      message:
        "Terlalu banyak percobaan klaim perangkat. Coba lagi dalam 1 menit.",
    });
  }

  try {
    const body = (await req.json()) as Record<string, unknown>;
    const deviceId =
      typeof body.device_id === "string" ? body.device_id.trim() : "";
    const claimPin =
      typeof body.claim_pin === "string" ? body.claim_pin.trim() : "";

    if (!DEVICE_ID_REGEX.test(deviceId)) {
      return jsonError("Format device_id tidak valid.", 400, {
        message:
          "ID Perangkat harus berupa 1–32 karakter alfanumerik, '-' atau '_'.",
      });
    }

    if (!CLAIM_PIN_REGEX.test(claimPin)) {
      return jsonError("Format PIN klaim tidak valid.", 400, {
        message: "PIN klaim wajib terdiri dari 6 digit angka.",
      });
    }

    const { data, error } = await auth.userClient.rpc("claim_soil_device", {
      p_device_id: deviceId,
      p_claim_pin: claimPin,
    });

    if (error) {
      return jsonError("Gagal memproses klaim perangkat.", 500, {
        details: error.message,
      });
    }

    const result = (data || {}) as ClaimRpcResult;

    if (result.ok) {
      return jsonOk({
        status: "ok",
        message:
          result.message ||
          `Perangkat ${deviceId} berhasil diklaim dan semua fitur dapat digunakan gratis!`,
        device: result.device || null,
      });
    }

    const code = result.code || "invalid_pin";
    const errMsg = result.message || "Gagal mengklaim perangkat.";

    if (code === "not_found") {
      return jsonError("Device not found", 404, { message: errMsg });
    }
    if (code === "already_claimed" || code === "reserved") {
      return jsonError("Device already claimed", 409, { message: errMsg });
    }
    if (code === "forbidden") {
      return jsonError("Forbidden", 403, { message: errMsg });
    }
    if (code === "unauthorized") {
      return jsonError("Unauthorized", 401, { message: errMsg });
    }

    return jsonError("Bad Request", 400, { message: errMsg });
  } catch (err: unknown) {
    return jsonError(
      getErrorMessage(err, "Payload klaim perangkat tidak valid."),
      400
    );
  }
}
