/**
 * @file telemetry-alerts.ts
 * @description Evaluator kalibrasi telemetri masuk, status kuota/pulsa Modem 4G LTE
 * + Active Buzzer, serta pembangkit peringatan otomatis (`soil_alerts`) untuk
 * endpoint `POST /api/v1/telemetry`.
 */

import { clampNumber } from "./api-utils";
import { convertDmsRawToPercent } from "./sensor-drivers";
import { AlertType, SoilDeviceConfig, SoilTelemetryRecord } from "./types";

// ─── Types ──────────────────────────────────────────────────────────────────

/** Baris alert baru yang siap dimasukkan ke tabel `public.soil_alerts`. */
export interface NewSoilAlertInsert {
  device_id: string;
  alert_type: AlertType;
  severity: "critical" | "warning" | "info";
  title: string;
  message: string;
  metric_value: string;
  threshold_value: string;
  is_demo: boolean;
}

/** Hasil evaluasi ambang batas kuota/pulsa Modem 4G LTE & Active Buzzer. */
export interface ModemBuzzerEvaluation {
  creditMinRp: number;
  quotaMinMb: number;
  isCreditLow: boolean;
  isQuotaLow: boolean;
  effectiveBuzzerActive: boolean;
}

// ─── Sensor Value Calibration Helpers ───────────────────────────────────────

/**
 * Menghitung nilai akhir `soil_ph` menggunakan hasil filter Median-Kalman ESP32-S3
 * (atau konversi ADC analog jika hanya `soil_ph_raw` yang tersedia) ditambah `ph_cal_offset`.
 */
export function computeCalibratedPh(
  normalized: SoilTelemetryRecord,
  config: SoilDeviceConfig,
  localOffset = 0
): number | null {
  if (normalized.sensor_status.ph !== "online") {
    return null;
  }

  const phCalOffset = config.ph_cal_offset ? Number(config.ph_cal_offset) - localOffset : 0;

  if (normalized.soil_ph !== null && Number.isFinite(normalized.soil_ph)) {
    return clampNumber(Number((normalized.soil_ph + phCalOffset).toFixed(2)), 0, 14);
  }

  if (
    normalized.soil_ph_raw !== null &&
    normalized.soil_ph_raw !== undefined &&
    config.ph_interface_mode === "analog_adc"
  ) {
    const adc10 = Number(normalized.soil_ph_raw) / 4.0;
    const computedPh = -0.0233 * adc10 + 12.698 + phCalOffset;
    return clampNumber(Number(computedPh.toFixed(2)), 0, 14);
  }

  return normalized.soil_ph;
}

/**
 * Menghitung persentase kelembapan tanah terkalibrasi dari `soil_dms_raw`
 * apabila `soil_moisture` bernilai `null` dan kalibrasi DMS diaktifkan.
 */
export function computeCalibratedMoisture(
  normalized: SoilTelemetryRecord,
  config: SoilDeviceConfig
): number | null {
  if (normalized.sensor_status.dms !== "online") {
    return null;
  }
  if (
    normalized.soil_dms_raw !== null &&
    normalized.soil_dms_raw !== undefined &&
    config.dms_calibrated
  ) {
    return convertDmsRawToPercent(normalized.soil_dms_raw, config);
  }
  return normalized.soil_moisture;
}

// ─── 4G Modem Credit/Quota & Active Buzzer Evaluator ────────────────────────

/**
 * Mengevaluasi apakah sisa pulsa/kuota Modem 4G menipis di bawah batas minimum
 * sehingga Active Buzzer pada ESP32-S3 harus diaktifkan.
 * Tidak memicu peringatan palsu jika pembacaan pulsa/kuota bernilai `null`.
 */
export function evaluateModemAndBuzzerState(
  normalized: SoilTelemetryRecord,
  config: SoilDeviceConfig
): ModemBuzzerEvaluation {
  const creditMinRp = Number(config.modem_credit_min_rp ?? 10000);
  const quotaMinMb = Number(config.modem_quota_min_mb ?? 500);
  const buzzerEnabled = config.buzzer_enabled !== false;

  const isCreditLow =
    normalized.modem_credit_rp !== null &&
    normalized.modem_credit_rp !== undefined &&
    normalized.modem_credit_rp < creditMinRp;

  const isQuotaLow =
    normalized.modem_quota_mb !== null &&
    normalized.modem_quota_mb !== undefined &&
    normalized.modem_quota_mb < quotaMinMb;

  const effectiveBuzzerActive = Boolean(
    normalized.buzzer_active || (buzzerEnabled && (isCreditLow || isQuotaLow))
  );

  return {
    creditMinRp,
    quotaMinMb,
    isCreditLow,
    isQuotaLow,
    effectiveBuzzerActive,
  };
}

// ─── Automatic Alarm Rules Evaluator ────────────────────────────────────────

/**
 * Mengevaluasi seluruh aturan alarm agronomi, tegangan baterai, sensor terputus,
 * dan peringatan pulsa Modem 4G pada setiap siklus telemetri masuk.
 */
export function evaluateTelemetryAlerts(params: {
  deviceId: string;
  normalized: SoilTelemetryRecord;
  finalPh: number | null;
  finalMoisture: number | null;
  config: SoilDeviceConfig;
  modemEval: ModemBuzzerEvaluation;
}): NewSoilAlertInsert[] {
  const { deviceId, normalized, finalPh, finalMoisture, config, modemEval } = params;
  const alerts: NewSoilAlertInsert[] = [];

  // 1. Evaluasi Batas pH Tanah
  if (finalPh !== null && normalized.sensor_status.ph === "online") {
    if (finalPh < config.ph_min_alarm) {
      alerts.push({
        device_id: deviceId,
        alert_type: "ph_low",
        severity: "warning",
        title: "pH Tanah Terlalu Rendah (Asam)",
        message: `Nilai pH tanah (${finalPh}) berada di bawah batas minimum (${config.ph_min_alarm}).`,
        metric_value: `${finalPh} pH`,
        threshold_value: `< ${config.ph_min_alarm} pH`,
        is_demo: normalized.is_demo,
      });
    } else if (finalPh > config.ph_max_alarm) {
      alerts.push({
        device_id: deviceId,
        alert_type: "ph_high",
        severity: "warning",
        title: "pH Tanah Terlalu Tinggi (Basa)",
        message: `Nilai pH tanah (${finalPh}) melebihi batas maksimum (${config.ph_max_alarm}).`,
        metric_value: `${finalPh} pH`,
        threshold_value: `> ${config.ph_max_alarm} pH`,
        is_demo: normalized.is_demo,
      });
    }
  }

  // 2. Evaluasi Batas Kelembapan Tanah (DMS / Capacitive)
  if (finalMoisture !== null && normalized.sensor_status.dms === "online") {
    if (finalMoisture < config.moisture_min_alarm) {
      alerts.push({
        device_id: deviceId,
        alert_type: "moisture_dry",
        severity: "warning",
        title: "Tanah Terlalu Kering (DMS)",
        message: `Kelembapan tanah (${finalMoisture}%) di bawah batas minimum (${config.moisture_min_alarm}%).`,
        metric_value: `${finalMoisture}%`,
        threshold_value: `< ${config.moisture_min_alarm}%`,
        is_demo: normalized.is_demo,
      });
    } else if (finalMoisture > config.moisture_max_alarm) {
      alerts.push({
        device_id: deviceId,
        alert_type: "moisture_wet",
        severity: "info",
        title: "Tanah Terlalu Basah (DMS)",
        message: `Kelembapan tanah (${finalMoisture}%) melebihi batas maksimum (${config.moisture_max_alarm}%).`,
        metric_value: `${finalMoisture}%`,
        threshold_value: `> ${config.moisture_max_alarm}%`,
        is_demo: normalized.is_demo,
      });
    }
  }

  // 3. Evaluasi Batas Suhu Tanah (DS18B20 Waterproof)
  if (
    normalized.soil_temperature !== null &&
    normalized.sensor_status.temperature === "online" &&
    (normalized.soil_temperature > config.temp_max_alarm ||
      normalized.soil_temperature < config.temp_min_alarm)
  ) {
    alerts.push({
      device_id: deviceId,
      alert_type: "temp_limit",
      severity: "warning",
      title: "Suhu Tanah Melewati Batas (DS18B20)",
      message: `Suhu tanah tercatat ${normalized.soil_temperature}°C (batas normal ${config.temp_min_alarm}°C – ${config.temp_max_alarm}°C).`,
      metric_value: `${normalized.soil_temperature} °C`,
      threshold_value: `${config.temp_min_alarm}–${config.temp_max_alarm} °C`,
      is_demo: normalized.is_demo,
    });
  }

  // 4. Evaluasi Tegangan Baterai (INA226 #2 - Wire1 0x40)
  if (
    normalized.battery_voltage !== null &&
    normalized.battery_voltage < config.battery_low_alarm
  ) {
    alerts.push({
      device_id: deviceId,
      alert_type: "battery_low",
      severity: "critical",
      title: `Baterai ${config.battery_profile} Lemah (Battery Low)`,
      message: `Tegangan baterai turun ke ${normalized.battery_voltage}V (batas kritis ${config.battery_low_alarm}V).`,
      metric_value: `${normalized.battery_voltage} V`,
      threshold_value: `< ${config.battery_low_alarm} V`,
      is_demo: normalized.is_demo,
    });
  }

  // 5. Evaluasi Sensor Tanah Tidak Terhubung
  const disconnectedSensors: string[] = [];
  if (normalized.sensor_status.ph !== "online") {
    disconnectedSensors.push("Soil pH");
  }
  if (
    normalized.sensor_status.dms === "not_connected" ||
    normalized.sensor_status.dms === "offline"
  ) {
    disconnectedSensors.push("Soil DMS");
  }
  if (normalized.sensor_status.temperature !== "online") {
    disconnectedSensors.push("DS18B20 Temperature");
  }

  if (disconnectedSensors.length > 0) {
    alerts.push({
      device_id: deviceId,
      alert_type: "sensor_disconnected",
      severity: "warning",
      title: "Sensor Tidak Terhubung",
      message: `Sensor berikut melaporkan status tidak terhubung: ${disconnectedSensors.join(", ")}.`,
      metric_value: disconnectedSensors.join(", "),
      threshold_value: "Harus Online",
      is_demo: normalized.is_demo,
    });
  }

  // 6. Evaluasi Sisa Pulsa Modem 4G Menipis (Active Buzzer)
  if (modemEval.isCreditLow) {
    const formattedCredit = Number(normalized.modem_credit_rp).toLocaleString("id-ID");
    const formattedMin = modemEval.creditMinRp.toLocaleString("id-ID");

    alerts.push({
      device_id: deviceId,
      alert_type: "modem_credit_low",
      severity: "critical",
      title: "Sisa Pulsa Modem 4G Menipis",
      message: `Sisa pulsa Modem 4G (Rp ${formattedCredit}) di bawah batas minimum (Rp ${formattedMin}).`,
      metric_value: `Rp ${formattedCredit}`,
      threshold_value: `< Rp ${formattedMin}`,
      is_demo: normalized.is_demo,
    });
  }

  if (modemEval.isQuotaLow)
    alerts.push({
      device_id: deviceId,
      alert_type: "modem_quota_low",
      severity: "warning",
      title: "Kuota modem menipis",
      message: "Kuota modem di bawah ambang perangkat.",
      metric_value: String(normalized.modem_quota_mb) + " MB",
      threshold_value: "< " + modemEval.quotaMinMb + " MB",
      is_demo: normalized.is_demo,
    });
  return alerts;
}
