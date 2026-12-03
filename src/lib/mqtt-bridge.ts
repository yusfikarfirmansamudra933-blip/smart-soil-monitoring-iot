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
  brokerUrl: process.env.MQTT_BROKER_URL || "mqtt://broker.hivemq.com:1883",
  topicPrefix: process.env.MQTT_TOPIC_PREFIX || "soil/v1",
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
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

/** Menormalkan stempel waktu input menjadi string ISO-8601 yang valid. */
function resolveIsoTimestamp(rawTimestamp: unknown): string {
  if (rawTimestamp && !Number.isNaN(Date.parse(String(rawTimestamp)))) {
    return new Date(String(rawTimestamp)).toISOString();
  }
  return new Date().toISOString();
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
  const sensorStatusRaw =
    (rawPayload.sensor_status as Record<string, string> | undefined) || {};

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

    // Energi Baterai (INA226 #2 - 0x41)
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
    charging_status:
      (rawPayload.charging_status as SoilTelemetryRecord["charging_status"]) ||
      null,

    // Modem 4G LTE & Active Buzzer
    modem_quota_mb: parseFiniteNumber(rawPayload.modem_quota_mb),
    modem_credit_rp: parseFiniteNumber(rawPayload.modem_credit_rp),
    buzzer_active: Boolean(rawPayload.buzzer_active),

    // On-Device Edge AI (ESP32-S3 Core 0 + 8MB OPI PSRAM)
    edge_moisture_slope_per_hr: parseFiniteNumber(
      rawPayload.edge_moisture_slope_per_hr
    ),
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
    sensor_status: {
      ph:
        (sensorStatusRaw.ph as SoilTelemetryRecord["sensor_status"]["ph"]) ||
        "not_connected",
      dms:
        (sensorStatusRaw.dms as SoilTelemetryRecord["sensor_status"]["dms"]) ||
        "not_connected",
      temperature:
        (sensorStatusRaw.temperature as SoilTelemetryRecord["sensor_status"]["temperature"]) ||
        "not_connected",
    },
    is_demo: Boolean(rawPayload.is_demo),
  };
}
