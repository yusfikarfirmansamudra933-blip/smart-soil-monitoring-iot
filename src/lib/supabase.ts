/**
 * @file supabase.ts
 * @description Inisialisasi klien Supabase PostgreSQL dan konstanta identitas
 * perangkat bawaan untuk aplikasi Smart Soil Monitoring IoT.
 */

import { createClient } from "@supabase/supabase-js";

// ─── Supabase Connection Settings ───────────────────────────────────────────

const supabaseUrl =
  process.env.NEXT_PUBLIC_SUPABASE_URL ||
  "https://omrjqsolejpxiduogzfn.supabase.co";

const supabaseKey =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  "sb_publishable_OX599tu6WNtPPHZrhAkaKQ_JK9SQtkG";

/** Instance klien Supabase bersama (stateless / tanpa persistensi sesi browser). */
export const supabase = createClient(supabaseUrl, supabaseKey, {
  auth: {
    persistSession: false,
  },
});

// ─── Default Device Credentials ─────────────────────────────────────────────

/** ID perangkat utama bawaan untuk stasiun pemantauan ESP32-S3 N16R8. */
export const DEFAULT_DEVICE_ID =
  process.env.NEXT_PUBLIC_DEFAULT_DEVICE_ID || "SOIL-001";

/** API Key bawaan untuk autentikasi pengiriman telemetri dari firmware ESP32-S3. */
export const DEFAULT_DEVICE_API_KEY =
  process.env.SOIL_DEVICE_API_KEY || "sk_soil_001_esp32_4g_key_2026";
