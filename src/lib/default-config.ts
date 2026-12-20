/**
 * @file default-config.ts
 * @description Nilai konfigurasi awal (fallback) untuk node ESP32-S3 N16R8
 * ketika baris konfigurasi perangkat belum tersimpan di Supabase.
 */

import { BATTERIES } from "./battery";
import { SoilDeviceConfig } from "./types";

// ─── Default Device Configuration ───────────────────────────────────────────

/** Konfigurasi standar untuk stasiun `SOIL-001` beserta batas ideal umum. */
export const DEFAULT_CONFIG: SoilDeviceConfig = {
  // Identitas & Profil Tanaman Aktif
  device_id: "SOIL-001",
  active_crop: "Umum",
  planting_date: null,
  weather_lat: -6.2088,
  weather_lon: 106.8456,
  weather_location_name: "Jakarta / Jabodetabek",

  // Siklus Akuisisi & Pengiriman Data
  read_interval_sec: 2,
  send_interval_sec: 2,
  timezone: "Asia/Jakarta",

  // Driver Sensor Modular & Parameter Kalibrasi ADC
  ph_interface_mode: "analog_adc",
  dms_interface_mode: "analog_adc",
  dms_calibrated: true,
  dms_raw_dry: 3200,
  dms_raw_wet: 1400,
  ph_cal_offset: 0.0,

  // Ambang Batas Alarm Tanah & Baterai 1S6P
  ph_min_alarm: 5.5,
  ph_max_alarm: 7.5,
  moisture_min_alarm: 30.0,
  moisture_max_alarm: 80.0,
  temp_min_alarm: 18.0,
  temp_max_alarm: 34.0,
  battery_profile: "1S6P",
  battery_low_alarm: BATTERIES["1S6P"].low,

  // Ambang Peringatan Kuota/Pulsa Modem 4G LTE & Active Buzzer
  modem_quota_min_mb: 500,
  modem_credit_min_rp: 10000,
  buzzer_enabled: true,
};
