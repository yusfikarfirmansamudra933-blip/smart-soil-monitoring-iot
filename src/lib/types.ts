/**
 * @file types.ts
 * @description Kontrak tipe data utama untuk sistem Smart Soil Monitoring IoT
 * berbasis ESP32-S3 N16R8, 2× INA226, CN3791 MPPT, DS18B20, DMS Soil Sensor,
 * dan Modem 4G LTE + Active Buzzer.
 */

// ─── Sensor & Hardware Interfaces ───────────────────────────────────────────

/** Status koneksi operasional masing-masing modul sensor fisik. */
export type SensorConnectionState =
  | "online"
  | "offline"
  | "not_connected"
  | "uncalibrated";

/** Mode antarmuka komunikasi untuk Driver Sensor Modular pH Tanah. */
export type PhInterfaceMode =
  | "pending_datasheet"
  | "analog_adc"
  | "rs485_modbus"
  | "uart";

/** Mode antarmuka komunikasi untuk Driver Sensor Modular DMS / Kelembapan Tanah. */
export type DmsInterfaceMode =
  | "pending_datasheet"
  | "analog_adc"
  | "digital_gpio"
  | "rs485_modbus";

/** Status pengisian daya baterai 3S melalui modul MPPT CN3791 & sensor INA226. */
export type ChargingState =
  | "Charging"
  | "Battery Full"
  | "Battery Low"
  | "Discharging"
  | "System Offline"
  | "Not Available";

/** Peta status koneksi ketiga sensor tanah utama pada node ESP32-S3. */
export interface SensorStatusMap {
  ph: SensorConnectionState;
  dms: SensorConnectionState;
  temperature: SensorConnectionState;
}

// ─── Soil, Energy & Modem Telemetry ─────────────────────────────────────────

/**
 * Rekaman telemetri periodik dari perangkat ESP32-S3 N16R8.
 * Nilai energi/pulsa bernilai `null` jika sensor INA226 atau pembacaan pulsa belum tersedia.
 * Data simulasi (`is_demo: true`) selalu dipisahkan dari data perangkat nyata (`is_demo: false`).
 */
export interface SoilTelemetryRecord {
  id?: number;
  device_id: string;
  ts: string;

  // Sensor Tanah (pH ADC + DMS, Capacitive Moisture, DS18B20 Waterproof)
  soil_ph: number | null;
  soil_ph_raw?: number | null;
  soil_moisture: number | null; // % jika terkalibrasi, null jika raw-only atau belum terhubung
  soil_dms_raw: number | null; // Nilai mentah ADC DMS sebelum/bersama kalibrasi
  soil_temperature: number | null; // °C dari DS18B20 Waterproof (1-Wire)
  hardware_temperature?: number | null; // °C sensor suhu internal chip ESP32-S3

  // Monitoring Energi Baterai — INA226 #2 (I2C 0x41)
  battery_voltage: number | null;
  battery_current: number | null;
  battery_power: number | null;
  battery_energy_wh?: number | null; // Akumulasi pemakaian energi baterai (Wh)
  battery_remaining_hours?: number | null; // Estimasi sisa waktu nyala baterai 3S (Jam)

  // Monitoring Energi Panel Surya — INA226 #1 (I2C 0x40) & CN3791 MPPT
  solar_voltage: number | null;
  solar_current: number | null;
  solar_power: number | null;
  solar_energy_wh?: number | null; // Akumulasi panen energi panel surya (Wh)
  power_save_mode?: boolean; // Adaptive Power Save (CPU 80 MHz + Modem-Sleep)
  charging_status: ChargingState | null;

  // Konektivitas Modem 4G LTE & Peringatan Active Buzzer
  modem_quota_mb?: number | null; // Sisa kuota data Modem 4G (MB)
  modem_credit_rp?: number | null; // Sisa pulsa Modem 4G (Rp)
  buzzer_active?: boolean; // Active Buzzer menyala otomatis saat pulsa/kuota menipis

  // On-Device Edge AI (ESP32-S3 Core 0 + 8MB OPI PSRAM Ring Buffer)
  edge_moisture_slope_per_hr?: number | null; // Laju perubahan kelembapan tanah (%/jam)
  edge_hours_to_dryout?: number | null; // Prediksi jam menuju batas kering (moisture_min_alarm)
  edge_anomaly_status?: string | null; // normal | loose_wire_noise | emi_spike | probe_rail_fault | sensor_offline
  edge_noise_rms_adc?: number | null; // Jitter RMS sinyal mentah 10Hz (ADC LSB)
  psram_used_kb?: number | null; // Pemakaian aktif memori 8MB OPI PSRAM (KB)
  psram_buffer_samples?: number | null; // Jumlah sampel historis di dalam ring buffer PSRAM

  // Metadata Status Sensor & Pemisahan Mode Demo
  sensor_status: SensorStatusMap;
  is_demo: boolean;
}

// ─── Device Status & Configuration ──────────────────────────────────────────

/** Status kesehatan perangkat keras, konektivitas 4G, dan kesegaran data node IoT. */
export interface SoilDeviceStatus {
  device_id: string;
  name: string;
  location: string;
  firmware_version: string;
  api_key?: string;
  esp32_status: "online" | "offline";
  modem_status: "connected" | "disconnected" | "weak_signal";
  signal_rssi: number | null;
  modem_quota_mb?: number | null;
  modem_credit_rp?: number | null;
  buzzer_active?: boolean;
  sensor_ph_status: SensorConnectionState;
  sensor_dms_status: SensorConnectionState;
  sensor_temp_status: SensorConnectionState;
  uptime_seconds: number;
  last_seen: string | null;
  is_stale?: boolean;
}

/** Konfigurasi operasional, kalibrasi sensor modular, ambang alarm, dan perintah jarak jauh. */
export interface SoilDeviceConfig {
  device_id: string;
  active_crop?: string;
  planting_date?: string | null;
  weather_lat?: number | null;
  weather_lon?: number | null;
  weather_location_name?: string | null;

  // Interval Pembacaan & Pengiriman Telemetri
  read_interval_sec: number;
  send_interval_sec: number;
  timezone: string;

  // Mode Antarmuka & Kalibrasi Driver Sensor Modular
  ph_interface_mode: PhInterfaceMode;
  dms_interface_mode: DmsInterfaceMode;
  dms_calibrated: boolean;
  dms_raw_dry: number;
  dms_raw_wet: number;
  ph_cal_offset: number;

  // Ambang Batas Alarm Agronomi & Daya
  ph_min_alarm: number;
  ph_max_alarm: number;
  moisture_min_alarm: number;
  moisture_max_alarm: number;
  temp_min_alarm: number;
  temp_max_alarm: number;
  battery_low_alarm: number;

  // Ambang Peringatan Pulsa/Kuota Modem 4G & Kontrol Perangkat
  modem_quota_min_mb?: number;
  modem_credit_min_rp?: number;
  buzzer_enabled?: boolean;
  pending_command?: string | null;
  force_power_save?: boolean;
  updated_at?: string;
}

// ─── Alerts & Notifications ─────────────────────────────────────────────────

/** Kategori peringatan otomatis yang dihasilkan oleh evaluator telemetri. */
export type AlertType =
  | "ph_low"
  | "ph_high"
  | "moisture_dry"
  | "moisture_wet"
  | "temp_limit"
  | "battery_low"
  | "esp32_offline"
  | "sensor_disconnected"
  | "modem_offline"
  | "modem_credit_low";

/** Rekaman riwayat peringatan (alert) pada tabel `soil_alerts`. */
export interface SoilAlertRecord {
  id: number;
  device_id: string;
  ts: string;
  alert_type: AlertType;
  severity: "critical" | "warning" | "info";
  title: string;
  message: string;
  metric_value: string | null;
  threshold_value: string | null;
  acknowledged: boolean;
  is_demo: boolean;
}

// ─── UI Navigation & Filtering ──────────────────────────────────────────────

/** Rentang waktu filter grafik historis telemetri. */
export type TimeRangeOption = "1h" | "6h" | "24h" | "7d" | "30d";

/** Daftar tab navigasi utama pada antarmuka aplikasi web. */
export type NavSection =
  | "dashboard"
  | "ai"
  | "soil"
  | "energy"
  | "history"
  | "alerts"
  | "device"
  | "settings"
  | "about"
  | "admin";

// ─── Commercial SaaS Multi-Tenant Auth & Subscription Types ────────────────

/** Peran akun pengguna dalam platform Smart Soil Monitoring SaaS. */
export type UserRole = "customer" | "owner_admin";

/** Paket langganan aktif perangkat IoT. */
export type SubscriptionPlan = "basic" | "pro";

/** Profil pengguna yang tersimpan di tabel `public.soil_user_profiles`. */
export interface SoilUserProfile {
  user_id: string;
  full_name: string;
  phone_wa: string;
  role: UserRole;
  created_at?: string;
}

/** Ringkasan perangkat milik pelanggan beserta status langganan PRO. */
export interface CustomerDeviceSummary {
  device_id: string;
  name: string;
  location: string;
  firmware_version: string;
  esp32_status: "online" | "offline";
  modem_status: "connected" | "disconnected" | "weak_signal";
  last_seen: string | null;
  is_stale: boolean;
  subscription_plan: SubscriptionPlan;
  pro_expires_at: string | null;
  is_pro_active: boolean;
  days_remaining: number;
}

/** Ringkasan lengkap perangkat & pemilik untuk konsol Owner Admin. */
export interface AdminDeviceSummary extends CustomerDeviceSummary {
  api_key: string;
  claim_pin: string | null;
  owner_user_id: string | null;
  owner_email: string | null;
  owner_full_name: string | null;
  owner_phone_wa: string | null;
  created_at: string;
}
