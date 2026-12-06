/**
 * @file auth-server.ts
 * @description Utilitas autentikasi server-side berbasis Supabase JWT Bearer Token,
 * verifikasi kepemilikan perangkat multi-tenant (RLS-scoped), pengecekan peran
 * Owner Admin, serta kalkulasi status langganan Basic / Pro.
 */

import { createClient, SupabaseClient, User } from "@supabase/supabase-js";
import { NextRequest, NextResponse } from "next/server";
import { isValidDeviceId, jsonError } from "@/lib/api-utils";
import type {
  SensorConnectionState,
  SoilUserProfile,
  SubscriptionPlan,
  UserRole,
} from "@/lib/types";

// ─── Supabase Environment Configuration ─────────────────────────────────────

const supabaseUrl =
  process.env.NEXT_PUBLIC_SUPABASE_URL ||
  "https://omrjqsolejpxiduogzfn.supabase.co";

const supabaseKey =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  "sb_publishable_OX599tu6WNtPPHZrhAkaKQ_JK9SQtkG";

export const OWNER_ADMIN_EMAIL = "yusfikarfirmansamudra933@gmail.com";

/**
 * Kolom `soil_devices` yang aman dikembalikan ke endpoint terautentikasi.
 * JANGAN PERNAH menyertakan `api_key` atau `claim_pin` di query standar.
 */
export const SAFE_DEVICE_SELECT_COLUMNS =
  "device_id, name, location, firmware_version, esp32_status, modem_status, signal_rssi, modem_quota_mb, modem_credit_rp, buzzer_active, sensor_ph_status, sensor_dms_status, sensor_temp_status, uptime_seconds, last_seen, owner_user_id, subscription_plan, pro_expires_at";

// ─── Types ──────────────────────────────────────────────────────────────────

export interface SafeDeviceRow {
  device_id: string;
  name: string;
  location: string;
  firmware_version: string;
  esp32_status: "online" | "offline";
  modem_status: "connected" | "disconnected" | "weak_signal";
  signal_rssi: number | null;
  modem_quota_mb: number | null;
  modem_credit_rp: number | null;
  buzzer_active: boolean | null;
  sensor_ph_status: SensorConnectionState;
  sensor_dms_status: SensorConnectionState;
  sensor_temp_status: SensorConnectionState;
  uptime_seconds: number;
  last_seen: string | null;
  owner_user_id: string | null;
  subscription_plan: SubscriptionPlan;
  pro_expires_at: string | null;
}

export interface AuthenticatedContext {
  ok: true;
  user: User;
  profile: SoilUserProfile;
  userClient: SupabaseClient;
  accessToken: string;
}

export interface DeviceAccessContext extends AuthenticatedContext {
  device: SafeDeviceRow;
  isProActive: boolean;
  daysRemaining: number;
}

export type AuthFailure = {
  ok: false;
  response: NextResponse;
};

// ─── Token & User-Scoped Client Helpers ─────────────────────────────────────

export function extractBearerToken(req: NextRequest): string | null {
  const header = req.headers.get("authorization");
  if (!header) return null;
  const match = header.match(/^Bearer\s+(.+)$/i);
  if (!match) return null;
  const token = match[1].trim();
  return token.length > 0 ? token : null;
}

export function createUserScopedSupabaseClient(
  accessToken: string
): SupabaseClient {
  return createClient(supabaseUrl, supabaseKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
    global: {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
  });
}

// ─── Subscription Status Helper ─────────────────────────────────────────────

export function computeSubscriptionStatus(
  plan: string | null | undefined,
  proExpiresAt: string | null | undefined,
  role?: string | null
): {
  is_pro_active: boolean;
  days_remaining: number;
} {
  const expMs = proExpiresAt ? new Date(proExpiresAt).getTime() : NaN;
  const hasValidExpiry = Number.isFinite(expMs);
  const daysRemaining = hasValidExpiry
    ? Math.max(0, Math.ceil((expMs - Date.now()) / 86_400_000))
    : 0;

  if (role === "owner_admin") {
    return {
      is_pro_active: true,
      days_remaining: daysRemaining,
    };
  }

  const isProActive = plan === "pro" && hasValidExpiry && expMs > Date.now();

  return {
    is_pro_active: isProActive,
    days_remaining: daysRemaining,
  };
}

// ─── Auth Guards ────────────────────────────────────────────────────────────

export async function requireAuthenticatedUser(
  req: NextRequest
): Promise<AuthenticatedContext | AuthFailure> {
  const accessToken = extractBearerToken(req);
  if (!accessToken) {
    return {
      ok: false,
      response: jsonError("Unauthorized", 401, {
        message: "Token autentikasi Bearer wajib disertakan.",
      }),
    };
  }

  const userClient = createUserScopedSupabaseClient(accessToken);
  const { data: authData, error: authError } =
    await userClient.auth.getUser(accessToken);

  if (authError || !authData?.user) {
    return {
      ok: false,
      response: jsonError("Unauthorized", 401, {
        message: "Sesi login tidak valid atau telah kedaluwarsa.",
      }),
    };
  }

  const user = authData.user;
  const isOwnerEmail =
    (user.email || "").trim().toLowerCase() === OWNER_ADMIN_EMAIL;

  const { data: profileRow, error: profileError } = await userClient
    .from("soil_user_profiles")
    .select("user_id, full_name, phone_wa, role, created_at")
    .eq("user_id", user.id)
    .maybeSingle();

  let profile: SoilUserProfile;

  if (profileRow) {
    const resolvedRole: UserRole =
      isOwnerEmail || profileRow.role === "owner_admin"
        ? "owner_admin"
        : "customer";
    profile = {
      user_id: String(profileRow.user_id),
      full_name: String(profileRow.full_name || ""),
      phone_wa: String(profileRow.phone_wa || ""),
      role: resolvedRole,
      created_at: profileRow.created_at
        ? String(profileRow.created_at)
        : undefined,
    };
  } else {
    const fallbackName = String(
      user.user_metadata?.full_name ||
        user.user_metadata?.name ||
        (isOwnerEmail ? "Owner Admin" : "")
    ).trim();
    const fallbackPhone = String(user.user_metadata?.phone_wa || "").trim();
    const fallbackRole: UserRole = isOwnerEmail ? "owner_admin" : "customer";

    if (!profileError) {
      await userClient.from("soil_user_profiles").insert({
        user_id: user.id,
        full_name: fallbackName,
        phone_wa: fallbackPhone,
        role: fallbackRole,
      });
    }

    profile = {
      user_id: user.id,
      full_name: fallbackName,
      phone_wa: fallbackPhone,
      role: fallbackRole,
    };
  }

  return {
    ok: true,
    user,
    profile,
    userClient,
    accessToken,
  };
}

export async function requireDeviceAccess(
  req: NextRequest,
  deviceId: string
): Promise<DeviceAccessContext | AuthFailure> {
  const auth = await requireAuthenticatedUser(req);
  if (!auth.ok) return auth;

  if (!isValidDeviceId(deviceId)) {
    return {
      ok: false,
      response: jsonError("Bad Request", 400, {
        message: "Format device_id tidak valid.",
      }),
    };
  }

  const { data: device, error } = await auth.userClient
    .from("soil_devices")
    .select(SAFE_DEVICE_SELECT_COLUMNS)
    .eq("device_id", deviceId)
    .maybeSingle();

  if (error) {
    return {
      ok: false,
      response: jsonError("Failed to verify device access", 500, {
        details: error.message,
      }),
    };
  }

  if (!device) {
    return {
      ok: false,
      response: jsonError("Forbidden", 403, {
        message:
          "Anda tidak memiliki akses ke perangkat ini atau perangkat belum diklaim.",
      }),
    };
  }

  const safeDevice = device as SafeDeviceRow;
  const sub = computeSubscriptionStatus(
    safeDevice.subscription_plan,
    safeDevice.pro_expires_at,
    auth.profile.role
  );

  return {
    ...auth,
    device: safeDevice,
    isProActive: sub.is_pro_active,
    daysRemaining: sub.days_remaining,
  };
}

export async function requireOwnerAdmin(
  req: NextRequest
): Promise<AuthenticatedContext | AuthFailure> {
  const auth = await requireAuthenticatedUser(req);
  if (!auth.ok) return auth;

  if (auth.profile.role !== "owner_admin") {
    return {
      ok: false,
      response: jsonError("Forbidden", 403, {
        message: "Akses ditolak. Fitur ini khusus untuk Owner Admin.",
      }),
    };
  }

  return auth;
}
