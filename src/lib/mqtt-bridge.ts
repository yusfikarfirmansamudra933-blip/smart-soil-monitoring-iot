import { isBatteryProfile } from "./battery";
/**
 * @file mqtt-bridge.ts
 * @description Lapisan arsitektur MQTT-Ready untuk Smart Soil Monitoring IoT.
 * Menyediakan definisi topik standar, konfigurasi broker, dan normalizer payload
 * agar telemetri HTTP REST API maupun jembatan MQTT (EMQX/HiveMQ/Mosquitto) melalui
 * jaringan 4G LTE diproses secara konsisten tanpa memalsukan nilai kosong.
 */

import { SoilTelemetryRecord } from "./types";

// ─── Broker Configuration & Types ───────────────────────────────────────────

/** Konfigurasi koneksi broker MQTT untuk jembatan telemetri IoT. */
export interface MqttBrokerConfig {
  brokerUrl: string;
  topicPrefix: string;
  qos: 0 | 1 | 2;
  keepaliveSec: number;
}

/** Konfigurasi broker MQTT bawaan (dapat dioverride melalui environment variable). */
export const DEFAULT_MQTT_CONFIG: MqttBrokerConfig = {
  brokerUrl:
    process.env.NEXT_PUBLIC_MQTT_BROKER_URL ||
    process.env.MQTT_BROKER_URL ||
    "mqtt://broker.hivemq.com:1883",
  topicPrefix:
    process.env.NEXT_PUBLIC_MQTT_TOPIC_PREFIX || process.env.MQTT_TOPIC_PREFIX || "soil/v1",
  qos: 1,
  keepaliveSec: 60,
};

// ─── MQTT Topic Helpers ─────────────────────────────────────────────────────

/** Menghasilkan daftar topik publish/subscribe standar untuk suatu `deviceId`. */
export function getMqttTopics(deviceId: string, prefix = "soil/v1") {
  return {
    telemetryPublish: `${prefix}/${deviceId}/telemetry`,
    statusPublish: `${prefix}/${deviceId}/status`,
    configSubscribe: `${prefix}/${deviceId}/config`,
    commandSubscribe: `${prefix}/${deviceId}/command`,
  };
}

// ─── Payload Parsing Helpers ────────────────────────────────────────────────

/**
 * Mengonversi input mentah menjadi angka terbatas (`finite number`),
 * atau `null` jika kosong/tidak valid (mencegah pembuatan angka palsu `0`).
 */
function parseFiniteNumber(value: unknown): number | null {
  if (value == null) return null;
  if (typeof value !== "number" || !Number.isFinite(value))
    throw new Error("Angka telemetri tidak valid");
  return value;
}

/** Menormalkan stempel waktu input menjadi string ISO-8601 yang valid. */
function resolveIsoTimestamp(rawTimestamp: unknown): string {
  if (rawTimestamp == null) return new Date().toISOString();
  if (
    typeof rawTimestamp !== "string" ||
    !/^\d{4}-\d{2}-\d{2}T.*(?:Z|[+-]\d{2}:\d{2})$/.test(rawTimestamp) ||
    !Number.isFinite(Date.parse(rawTimestamp)) ||
    Date.parse(rawTimestamp) > Date.now() + 120000
  )
    throw new Error("Timestamp telemetri tidak valid");
  return new Date(rawTimestamp).toISOString();
}

// ─── Telemetry Payload Normalizer ───────────────────────────────────────────

/**
 * Menormalkan payload JSON mentah dari ESP32-S3 (HTTP atau jembatan MQTT)
 * menjadi struktur `SoilTelemetryRecord` yang aman dan konsisten.
 */
export function normalizeTelemetryPayload(
  rawPayload: Record<string, unknown>,
  defaultDeviceId = "SOIL-001"
): SoilTelemetryRecord {
  if (rawPayload.battery_profile != null && !isBatteryProfile(rawPayload.battery_profile))
    throw new Error("Profil baterai tidak valid");
  for (const k of ["power_save_mode", "buzzer_active", "is_demo", "is_offline_sync"]) {
    if (rawPayload[k] != null && typeof rawPayload[k] !== "boolean")
      throw new Error("Boolean tidak valid: " + k);
  }
  const ranges: Record<string, [number, number]> = {
    soil_ph: [0, 14],
    soil_moisture: [0, 100],
    soil_dms_raw: [0, 4095],
    soil_ph_raw: [0, 4095],
    soil_temperature: [-55, 125],
    ph_local_offset: [-14, 14],
    battery_voltage: [0, 36],
    solar_voltage: [0, 36],
    uptime_seconds: [0, 1e12],
    signal_rssi: [-200, 0],
    modem_credit_rp: [0, 1e12],
    modem_quota_mb: [0, 1e12],
  };
  for (const [k, [min, max]] of Object.entries(ranges)) {
    const value = parseFiniteNumber(rawPayload[k]);
    if (value != null && (value < min || value > max)) throw new Error("Di luar rentang: " + k);
  }
  if (
    rawPayload.sample_id != null &&
    (typeof rawPayload.sample_id !== "string" ||
      !/^[a-zA-Z0-9:_.-]{1,100}$/.test(rawPayload.sample_id))
  )
    throw new Error("ID sampel tidak valid");
  if (
    rawPayload.command_ack &&
    !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(String(rawPayload.command_ack))
  )
    throw new Error("ID perintah tidak valid");
  if (
    rawPayload.charging_status != null &&
    ![
      "Charging",
      "Discharging",
      "Idle",
      "Battery Low",
      "Battery Full",
      "System Offline",
      "Not Available",
    ].includes(String(rawPayload.charging_status))
  )
    throw new Error("Status energi tidak valid");
  if (
    rawPayload.sensor_status != null &&
    (typeof rawPayload.sensor_status !== "object" ||
      Array.isArray(rawPayload.sensor_status) ||
      Object.entries(rawPayload.sensor_status).some(([key, v]) =>
        key === "battery_profile"
          ? !isBatteryProfile(v)
          : typeof v !== "string" ||
            !["online", "offline", "not_connected", "uncalibrated"].includes(v)
      ))
  )
    throw new Error("Status sensor tidak valid");
  const sensorStatusRaw = (rawPayload.sensor_status as Record<string, string> | undefined) || {};

  return {
    device_id: String(rawPayload.device_id || defaultDeviceId),
    ts: resolveIsoTimestamp(rawPayload.timestamp),

    // Sensor Tanah
    soil_ph: parseFiniteNumber(rawPayload.soil_ph),
    soil_ph_raw: parseFiniteNumber(rawPayload.soil_ph_raw),
    soil_moisture: parseFiniteNumber(rawPayload.soil_moisture),
    soil_dms_raw: parseFiniteNumber(rawPayload.soil_dms_raw),
    soil_temperature: parseFiniteNumber(rawPayload.soil_temperature),
    hardware_temperature: parseFiniteNumber(rawPayload.hardware_temperature),

    // Energi Baterai (INA226 #2 - Wire1 0x40)
    battery_voltage: parseFiniteNumber(rawPayload.battery_voltage),
    battery_current: parseFiniteNumber(rawPayload.battery_current),
    battery_power: parseFiniteNumber(rawPayload.battery_power),
    battery_energy_wh: parseFiniteNumber(rawPayload.battery_energy_wh),
    battery_remaining_hours: parseFiniteNumber(rawPayload.battery_remaining_hours),

    // Energi Panel Surya (INA226 #1 - 0x40 & CN3791 MPPT)
    solar_voltage: parseFiniteNumber(rawPayload.solar_voltage),
    solar_current: parseFiniteNumber(rawPayload.solar_current),
    solar_power: parseFiniteNumber(rawPayload.solar_power),
    solar_energy_wh: parseFiniteNumber(rawPayload.solar_energy_wh),
    power_save_mode: Boolean(rawPayload.power_save_mode),
    charging_status: (rawPayload.charging_status as SoilTelemetryRecord["charging_status"]) || null,

    // Modem 4G LTE & Active Buzzer
    modem_quota_mb: parseFiniteNumber(rawPayload.modem_quota_mb),
    modem_credit_rp: parseFiniteNumber(rawPayload.modem_credit_rp),
    buzzer_active: Boolean(rawPayload.buzzer_active),

    // On-Device Edge AI (ESP32-S3 Core 0 + 8MB OPI PSRAM)
    edge_moisture_slope_per_hr: parseFiniteNumber(rawPayload.edge_moisture_slope_per_hr),
    edge_hours_to_dryout: parseFiniteNumber(rawPayload.edge_hours_to_dryout),
    edge_anomaly_status:
      typeof rawPayload.edge_anomaly_status === "string" &&
      rawPayload.edge_anomaly_status.trim().length > 0
        ? rawPayload.edge_anomaly_status.trim().slice(0, 40)
        : null,
    edge_noise_rms_adc: parseFiniteNumber(rawPayload.edge_noise_rms_adc),
    psram_used_kb: parseFiniteNumber(rawPayload.psram_used_kb),
    psram_buffer_samples: parseFiniteNumber(rawPayload.psram_buffer_samples),

    // Status Koneksi Sensor & Penanda Mode Demo
    // This JSONB field already accompanies every row, including offline samples.
    sensor_status: {
      ...(isBatteryProfile(rawPayload.battery_profile)
        ? { battery_profile: rawPayload.battery_profile }
        : isBatteryProfile(sensorStatusRaw.battery_profile)
          ? { battery_profile: sensorStatusRaw.battery_profile }
          : {}),
      ph: (sensorStatusRaw.ph as SoilTelemetryRecord["sensor_status"]["ph"]) || "not_connected",
      dms: (sensorStatusRaw.dms as SoilTelemetryRecord["sensor_status"]["dms"]) || "not_connected",
      temperature:
        (sensorStatusRaw.temperature as SoilTelemetryRecord["sensor_status"]["temperature"]) ||
        "not_connected",
    },
    is_demo: Boolean(rawPayload.is_demo),
  };
}
