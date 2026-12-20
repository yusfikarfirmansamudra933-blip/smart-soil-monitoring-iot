-- =============================================================================
-- Smart Soil Monitoring IoT — PostgreSQL Schema Migration
-- Project : Smart Soil Monitoring IoT (ESP32-S3 N16R8 + 2x INA226 + 4G LTE)
-- Schema  : public
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. TABLES
-- -----------------------------------------------------------------------------

-- Master registrasi perangkat IoT, status koneksi live, dan autentikasi API Key
CREATE TABLE IF NOT EXISTS public.soil_devices (
  device_id          TEXT        PRIMARY KEY,
  name               TEXT        NOT NULL DEFAULT 'Smart Soil Station #1',
  location           TEXT        NOT NULL DEFAULT 'Blok A - Lahan Pertanian Utama',
  firmware_version   TEXT        NOT NULL DEFAULT 'v1.2.0-esp32-4g',
  api_key            TEXT        NOT NULL DEFAULT (replace(gen_random_uuid()::text,'-','') || replace(gen_random_uuid()::text,'-','')),
  esp32_status       TEXT        NOT NULL DEFAULT 'offline',
  modem_status       TEXT        NOT NULL DEFAULT 'disconnected',
  signal_rssi        INTEGER,
  sensor_ph_status   TEXT        NOT NULL DEFAULT 'not_connected',
  sensor_dms_status  TEXT        NOT NULL DEFAULT 'not_connected',
  sensor_temp_status TEXT        NOT NULL DEFAULT 'not_connected',
  uptime_seconds     BIGINT      NOT NULL DEFAULT 0,
  last_seen          TIMESTAMPTZ,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Konfigurasi interval baca/kirim, Driver Sensor Modular, kalibrasi, & ambang alarm
CREATE TABLE IF NOT EXISTS public.soil_device_configs (
  device_id          TEXT        PRIMARY KEY REFERENCES public.soil_devices(device_id) ON DELETE CASCADE,
  read_interval_sec  INTEGER     NOT NULL DEFAULT 2,
  send_interval_sec  INTEGER     NOT NULL DEFAULT 2,
  timezone           TEXT        NOT NULL DEFAULT 'Asia/Jakarta',
  ph_interface_mode  TEXT        NOT NULL DEFAULT 'pending_datasheet',
  dms_interface_mode TEXT        NOT NULL DEFAULT 'pending_datasheet',
  dms_calibrated     BOOLEAN     NOT NULL DEFAULT FALSE,
  dms_raw_dry        REAL        NOT NULL DEFAULT 3200,
  dms_raw_wet        REAL        NOT NULL DEFAULT 1400,
  ph_cal_offset      REAL        NOT NULL DEFAULT 0.0,
  ph_min_alarm       REAL        NOT NULL DEFAULT 5.5,
  ph_max_alarm       REAL        NOT NULL DEFAULT 7.5,
  moisture_min_alarm REAL        NOT NULL DEFAULT 30.0,
  moisture_max_alarm REAL        NOT NULL DEFAULT 80.0,
  temp_min_alarm     REAL        NOT NULL DEFAULT 18.0,
  temp_max_alarm     REAL        NOT NULL DEFAULT 34.0,
  battery_low_alarm  REAL        NOT NULL DEFAULT 10.8,
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Deret waktu telemetri tanah, energi surya/baterai (INA226), & pemisahan mode demo
CREATE TABLE IF NOT EXISTS public.soil_telemetry (
  id               BIGINT      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  device_id        TEXT        NOT NULL REFERENCES public.soil_devices(device_id) ON DELETE CASCADE,
  ts               TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  soil_ph          REAL,
  soil_ph_raw      REAL,
  soil_moisture    REAL,
  soil_dms_raw     REAL,
  soil_temperature REAL,
  battery_voltage  REAL,
  battery_current  REAL,
  battery_power    REAL,
  solar_voltage    REAL,
  solar_current    REAL,
  solar_power      REAL,
  charging_status  TEXT,
  sensor_status    JSONB       NOT NULL DEFAULT '{"ph":"not_connected","dms":"not_connected","temperature":"not_connected"}'::JSONB,
  is_demo          BOOLEAN     NOT NULL DEFAULT FALSE
);

-- Log riwayat peringatan otomatis (ambang tanah, baterai lemah, sensor lepas, pulsa)
CREATE TABLE IF NOT EXISTS public.soil_alerts (
  id              BIGINT      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  device_id       TEXT        NOT NULL REFERENCES public.soil_devices(device_id) ON DELETE CASCADE,
  ts              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  alert_type      TEXT        NOT NULL,
  severity        TEXT        NOT NULL DEFAULT 'warning',
  title           TEXT        NOT NULL,
  message         TEXT        NOT NULL,
  metric_value    TEXT,
  threshold_value TEXT,
  acknowledged    BOOLEAN     NOT NULL DEFAULT FALSE,
  is_demo         BOOLEAN     NOT NULL DEFAULT FALSE
);

-- -----------------------------------------------------------------------------
-- 2. INDEXES
-- -----------------------------------------------------------------------------

CREATE INDEX IF NOT EXISTS idx_soil_telemetry_device_ts
  ON public.soil_telemetry (device_id, is_demo, ts DESC);

CREATE INDEX IF NOT EXISTS idx_soil_alerts_device_ts
  ON public.soil_alerts (device_id, is_demo, ts DESC);

-- -----------------------------------------------------------------------------
-- 3. RLS POLICIES (ROW LEVEL SECURITY)
-- -----------------------------------------------------------------------------

ALTER TABLE public.soil_devices        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.soil_device_configs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.soil_telemetry      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.soil_alerts         ENABLE ROW LEVEL SECURITY;

-- -----------------------------------------------------------------------------
-- 4. SEED DATA
-- -----------------------------------------------------------------------------
-- Inisialisasi perangkat bawaan (mis. SOIL-001) ditangani secara idempoten oleh
-- lapisan aplikasi saat telemetri atau penyimpanan konfigurasi pertama masuk,
-- tanpa menyisipkan rekaman energi/pulsa palsu ke basis data produksi.
