/**
 * @file api-utils.ts
 * @description Utilitas bersama untuk Next.js Route Handlers (`/api/v1/**`):
 * validasi `device_id`, verifikasi API Key ESP32-S3 yang aman terhadap timing attack,
 * pembatas laju (rate limiter), pengecekan kesegaran data (`is_stale`), serta
 * pembungkus respons JSON standar.
 */

import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { DEFAULT_DEVICE_ID } from "./supabase";

// ─── Shared API Constants ───────────────────────────────────────────────────

/** Pola karakter aman untuk `device_id` (alfanumerik, `-`, `_`, maks 32 karakter). */
export const DEVICE_ID_REGEX = /^[A-Za-z0-9_-]{1,32}$/;

/** Batas waktu (5 menit) sebelum telemetri/perangkat ditandai stale atau offline. */
export const STALE_TELEMETRY_MS = 5 * 60 * 1000;

/** Batas waktu (3 menit) untuk memastikan pembacaan sensor masih live bagi AI. */
export const LIVE_SENSOR_WINDOW_MS = 3 * 60 * 1000;

/** Daftar kolom publik `soil_devices` (tanpa mengekspos `api_key` rahasia). */
export const PUBLIC_DEVICE_STATUS_COLUMNS =
  "device_id, name, location, firmware_version, esp32_status, modem_status, signal_rssi, modem_quota_mb, modem_credit_rp, buzzer_active, sensor_ph_status, sensor_dms_status, sensor_temp_status, uptime_seconds, last_seen";

/** Identitas perangkat bawaan ketika baris `soil_devices` belum terdaftar di DB. */
export const DEFAULT_DEVICE_IDENTITY = {
  name: "Smart Soil Station #1",
  location: "Blok A - Lahan Pertanian Utama",
  firmware_version: "v1.2.0-esp32-4g",
} as const;

// ─── Numeric & Timestamp Helpers ────────────────────────────────────────────

/** Membatasi angka agar selalu berada di dalam rentang `[min, max]`. */
export function clampNumber(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

/** Mengecek apakah stempel waktu ISO sudah melewati batas kedaluwarsa (`maxAgeMs`). */
export function isTimestampStale(
  isoTimestamp: string | null | undefined,
  maxAgeMs = STALE_TELEMETRY_MS
): boolean {
  if (!isoTimestamp) return true;
  const parsedMs = new Date(isoTimestamp).getTime();
  if (!Number.isFinite(parsedMs) || parsedMs <= 0) return true;
  return Date.now() - parsedMs > maxAgeMs;
}

// ─── Device ID & API Key Validation ─────────────────────────────────────────

/** Mengambil `device_id` yang telah di-trim atau kembali ke `DEFAULT_DEVICE_ID`. */
export function resolveDeviceId(raw: unknown): string {
  const candidate = typeof raw === "string" ? raw.trim() : "";
  return candidate || DEFAULT_DEVICE_ID;
}

/** Memvalidasi format `device_id` terhadap `DEVICE_ID_REGEX`. */
export function isValidDeviceId(deviceId: string): boolean {
  return DEVICE_ID_REGEX.test(deviceId);
}

/**
 * Mengekstrak API Key perangkat dari header `X-API-Key`, `Authorization: Bearer`,
 * atau properti fallback `body.api_key`.
 */
export function extractDeviceApiKey(
  req: NextRequest,
  bodyApiKey?: unknown
): string | null {
  return (
    req.headers.get("x-api-key") ||
    req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ||
    (typeof bodyApiKey === "string" ? bodyApiKey : null)
  );
}

/** Membandingkan API Key secara constant-time untuk mencegah timing attack. */
export function verifyDeviceApiKey(
  provided: string | null | undefined,
  expected: string
): boolean {
  if (!provided || !expected) return false;
  const bufProvided = Buffer.from(String(provided));
  const bufExpected = Buffer.from(String(expected));
  if (bufProvided.length !== bufExpected.length) return false;
  return crypto.timingSafeEqual(bufProvided, bufExpected);
}

// ─── In-Memory Rate Limiter ─────────────────────────────────────────────────

const rateLimitStore = new Map<string, { count: number; windowStart: number }>();
const DEFAULT_RATE_WINDOW_MS = 60_000;
const DEFAULT_RATE_MAX_REQ = 120;

/** Mengembalikan `true` apabila `key` melampaui kuota request per jendela waktu. */
export function isRateLimited(
  key: string,
  maxRequests = DEFAULT_RATE_MAX_REQ,
  windowMs = DEFAULT_RATE_WINDOW_MS
): boolean {
  const now = Date.now();
  const entry = rateLimitStore.get(key);
  if (!entry || now - entry.windowStart > windowMs) {
    rateLimitStore.set(key, { count: 1, windowStart: now });
    return false;
  }
  entry.count += 1;
  return entry.count > maxRequests;
}

// ─── Standardized JSON Responses ────────────────────────────────────────────

/** Membungkus respons JSON sukses dengan kode status HTTP opsional. */
export function jsonOk<T>(payload: T, status = 200) {
  return NextResponse.json(payload, { status });
}

/** Membungkus respons JSON error secara konsisten beserta detail opsional. */
export function jsonError(
  error: string,
  status: number,
  extra?: { message?: string; details?: string }
) {
  return NextResponse.json(
    {
      error,
      ...(extra?.message ? { message: extra.message } : {}),
      ...(extra?.details ? { details: extra.details } : {}),
    },
    { status }
  );
}

/** Mengekstrak pesan aman dari objek error tidak bertipe (`unknown`). */
export function getErrorMessage(err: unknown, fallback: string): string {
  return err instanceof Error && err.message ? err.message : fallback;
}
