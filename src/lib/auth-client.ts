/**
 * @file auth-client.ts
 * @description Helper autentikasi browser menggunakan `@supabase/supabase-js`
 * dengan persistensi sesi, refresh token otomatis, dan sinkronisasi profil
 * pengguna `soil_user_profiles` untuk aplikasi Smart Soil Monitoring SaaS.
 */

import {
  createClient,
  type AuthChangeEvent,
  type Session,
  type SupabaseClient,
  type User,
} from "@supabase/supabase-js";
import type { SoilUserProfile } from "@/lib/types";

const supabaseUrl =
  process.env.NEXT_PUBLIC_SUPABASE_URL ||
  "https://omrjqsolejpxiduogzfn.supabase.co";

const supabaseAnonKey =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  "sb_publishable_OX599tu6WNtPPHZrhAkaKQ_JK9SQtkG";

let browserClient: SupabaseClient | null = null;

/** Mengembalikan singleton Supabase browser client dengan persistSession aktif. */
export function getAuthBrowserClient(): SupabaseClient {
  if (!browserClient) {
    browserClient = createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    });
  }
  return browserClient;
}

// ─── Error Translation ──────────────────────────────────────────────────────

function translateAuthError(rawMessage?: string | null): string {
  if (!rawMessage) return "Terjadi kesalahan autentikasi. Silakan coba lagi.";
  const msg = rawMessage.toLowerCase();

  if (
    msg.includes("invalid login credentials") ||
    msg.includes("invalid_credentials")
  ) {
    return "Email atau kata sandi salah. Periksa kembali data masuk Anda.";
  }
  if (msg.includes("email not confirmed")) {
    return "Email belum dikonfirmasi. Silakan cek kotak masuk/spam email Anda untuk tautan verifikasi.";
  }
  if (
    msg.includes("user already registered") ||
    msg.includes("already been registered")
  ) {
    return "Email ini sudah terdaftar. Silakan masuk menggunakan akun yang sudah ada.";
  }
  if (msg.includes("password should be at least")) {
    return "Kata sandi minimal harus terdiri dari 6 karakter.";
  }
  if (msg.includes("unable to validate email address") || msg.includes("invalid email")) {
    return "Format alamat email tidak valid.";
  }
  if (msg.includes("rate limit") || msg.includes("too many requests")) {
    return "Terlalu banyak percobaan. Tunggu beberapa saat sebelum mencoba lagi.";
  }
  if (msg.includes("network") || msg.includes("fetch")) {
    return "Gagal terhubung ke server autentikasi. Periksa koneksi internet Anda.";
  }
  return rawMessage;
}

// ─── Auth Operations ────────────────────────────────────────────────────────

export interface SignInResult {
  user: User | null;
  session: Session | null;
  error: string | null;
}

export interface SignUpParams {
  email: string;
  password: string;
  fullName: string;
  phoneWa: string;
}

export interface SignUpResult {
  user: User | null;
  session: Session | null;
  needsEmailConfirmation: boolean;
  error: string | null;
}

/** Masuk dengan email dan kata sandi. */
export async function signInWithEmail(
  email: string,
  password: string
): Promise<SignInResult> {
  const client = getAuthBrowserClient();
  const { data, error } = await client.auth.signInWithPassword({
    email: email.trim(),
    password,
  });

  if (error) {
    return {
      user: null,
      session: null,
      error: translateAuthError(error.message),
    };
  }

  return {
    user: data.user ?? null,
    session: data.session ?? null,
    error: null,
  };
}

/** Mendaftarkan akun petani/pelanggan baru beserta nama lengkap & nomor WhatsApp. */
export async function signUpWithEmail({
  email,
  password,
  fullName,
  phoneWa,
}: SignUpParams): Promise<SignUpResult> {
  const client = getAuthBrowserClient();
  const cleanEmail = email.trim();
  const cleanName = fullName.trim();
  const cleanPhone = phoneWa.trim();

  const { data, error } = await client.auth.signUp({
    email: cleanEmail,
    password,
    options: {
      data: {
        full_name: cleanName,
        phone_wa: cleanPhone,
      },
    },
  });

  if (error) {
    return {
      user: null,
      session: null,
      needsEmailConfirmation: false,
      error: translateAuthError(error.message),
    };
  }

  const user = data.user ?? null;
  const session = data.session ?? null;

  if (user && session) {
    await client.from("soil_user_profiles").upsert(
      {
        user_id: user.id,
        full_name: cleanName,
        phone_wa: cleanPhone,
      },
      { onConflict: "user_id" }
    );
  }

  return {
    user,
    session,
    needsEmailConfirmation: Boolean(user && !session),
    error: null,
  };
}

/** Keluar dari sesi pengguna saat ini. */
export async function signOut(): Promise<{ error: string | null }> {
  const client = getAuthBrowserClient();
  const { error } = await client.auth.signOut();
  return {
    error: error ? translateAuthError(error.message) : null,
  };
}

/** Mengambil sesi aktif saat ini (atau null jika belum login). */
export async function getCurrentSession(): Promise<Session | null> {
  const client = getAuthBrowserClient();
  const { data, error } = await client.auth.getSession();
  if (error) return null;
  return data.session ?? null;
}

/** Mengambil JWT access token sesi aktif saat ini. */
export async function getAccessToken(): Promise<string | null> {
  const session = await getCurrentSession();
  return session?.access_token ?? null;
}

/** Mengambil profil pengguna aktif dari `public.soil_user_profiles`. */
export async function fetchMyProfile(): Promise<SoilUserProfile | null> {
  const client = getAuthBrowserClient();
  const session = await getCurrentSession();
  if (!session?.user) return null;

  const user = session.user;

  const { data, error } = await client
    .from("soil_user_profiles")
    .select("user_id, full_name, phone_wa, role, created_at")
    .eq("user_id", user.id)
    .maybeSingle();

  if (!error && data) {
    return data as SoilUserProfile;
  }

  // Fallback: sinkronkan profil bila baris belum terbuat
  const metaName =
    typeof user.user_metadata?.full_name === "string"
      ? user.user_metadata.full_name
      : typeof user.user_metadata?.name === "string"
        ? user.user_metadata.name
        : "";
  const metaPhone =
    typeof user.user_metadata?.phone_wa === "string"
      ? user.user_metadata.phone_wa
      : "";

  const { data: upserted } = await client
    .from("soil_user_profiles")
    .upsert(
      {
        user_id: user.id,
        full_name: metaName,
        phone_wa: metaPhone,
      },
      { onConflict: "user_id" }
    )
    .select("user_id, full_name, phone_wa, role, created_at")
    .maybeSingle();

  if (upserted) {
    return upserted as SoilUserProfile;
  }

  return null;
}

/** Berlangganan perubahan status autentikasi browser. */
export function onAuthStateChange(
  callback: (event: AuthChangeEvent, session: Session | null) => void
): () => void {
  const client = getAuthBrowserClient();
  const { data } = client.auth.onAuthStateChange((event, session) => {
    callback(event, session);
  });

  return () => {
    data.subscription.unsubscribe();
  };
}
