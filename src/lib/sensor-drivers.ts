/**
 * @file sensor-drivers.ts
 * @description Arsitektur Driver Sensor Modular sisi aplikasi web (berpasangan
 * dengan `firmware/esp32_smart_soil/sensor_drivers.h` pada ESP32-S3 N16R8).
 * Menangani opsi antarmuka fisik, konversi kalibrasi ADC DMS, klasifikasi status
 * agronomi sensor tanah (pH, kelembapan, suhu DS18B20), serta evaluasi energi
 * baterai 3S & panel surya berbasis 2× INA226 (`0x40` & `0x41`) + CN3791 MPPT.
 */

import {
  ChargingState,
  DmsInterfaceMode,
  PhInterfaceMode,
  SensorConnectionState,
  SoilDeviceConfig,
} from "./types";

// ─── Driver Metadata & Interface Options ────────────────────────────────────

/** Informasi deskriptif modul driver sensor fisik pada node ESP32-S3. */
export interface ModularDriverInfo {
  id: string;
  name: string;
  hardwareModel: string;
  interfaceMode: string;
  datasheetConfirmed: boolean;
  notes: string;
}

/** Struktur hasil klasifikasi indikator visual untuk kartu metrik sensor. */
interface SensorCategoryEvaluation {
  label: string;
  badgeColor: string;
  description: string;
}

const BADGE_NOT_CONNECTED =
  "bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border-slate-400";
const BADGE_IDEAL =
  "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30";
const BADGE_WARNING_AMBER =
  "bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30";
const BADGE_COOL_SKY =
  "bg-sky-500/15 text-sky-600 dark:text-sky-400 border-sky-500/30";
const BADGE_HOT_ROSE =
  "bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30";
const BADGE_RAW_INDIGO =
  "bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border-indigo-500/30";

/** Pilihan mode antarmuka komunikasi untuk Sensor pH Tanah Modular. */
export const PH_INTERFACE_OPTIONS: {
  value: PhInterfaceMode;
  label: string;
  description: string;
}[] = [
  {
    value: "pending_datasheet",
    label: "Pending Datasheet Inspection (Modular Default)",
    description:
      "Menunggu konfirmasi spesifikasi fisik sensor pH tanah (belum diasumsikan RS485 atau Analog).",
  },
  {
    value: "analog_adc",
    label: "Analog Voltage Output (ESP32 ADC 12-bit)",
    description:
      "Jika datasheet sensor pH tanah menggunakan keluaran tegangan analog 0–3.3V / 0–5V.",
  },
  {
    value: "rs485_modbus",
    label: "RS485 Modbus RTU (MAX485 Transceiver)",
    description:
      "Jika datasheet sensor pH tanah mengonfirmasi protokol RS485 Modbus RTU.",
  },
  {
    value: "uart",
    label: "UART Serial TTL",
    description:
      "Jika datasheet sensor pH tanah menggunakan komunikasi serial TTL langsung.",
  },
];

/** Pilihan mode antarmuka komunikasi untuk Sensor DMS / Kelembapan Tanah Modular. */
export const DMS_INTERFACE_OPTIONS: {
  value: DmsInterfaceMode;
  label: string;
  description: string;
}[] = [
  {
    value: "pending_datasheet",
    label: "Pending Datasheet Inspection (Modular Default)",
    description:
      "Menunggu pemeriksaan spesifikasi sensor DMS (belum diasumsikan analog/digital sebelum kalibrasi).",
  },
  {
    value: "analog_adc",
    label: "Analog Resistance / Voltage Probe (ESP32 ADC)",
    description:
      "Pembacaan nilai mentah ADC (0–4095) dengan konversi kalibrasi Dry/Wet ke persentase.",
  },
  {
    value: "digital_gpio",
    label: "Digital Threshold / Pulse Output (GPIO)",
    description:
      "Pembacaan sinyal digital atau frekuensi pulsa pada pin GPIO ESP32.",
  },
  {
    value: "rs485_modbus",
    label: "RS485 Modbus Register",
    description:
      "Pembacaan nilai kelembapan DMS melalui register komunikasi industri.",
  },
];

// ─── Soil pH Evaluation ─────────────────────────────────────────────────────

/** Mengevaluasi kategori kemasaman pH tanah terhadap rentang ideal tanaman aktif. */
export function evaluatePhCategory(
  ph: number | null,
  status: SensorConnectionState,
  minIdeal = 6.0,
  maxIdeal = 7.2
): SensorCategoryEvaluation {
  if (status === "not_connected" || status === "offline" || ph === null) {
    return {
      label: "Sensor Not Connected",
      badgeColor: BADGE_NOT_CONNECTED,
      description: "Sensor pH tanah belum terhubung atau belum mengirim data.",
    };
  }

  if (ph < minIdeal) {
    return {
      label: "Asam",
      badgeColor: BADGE_WARNING_AMBER,
      description: `pH di bawah target ideal (${minIdeal.toFixed(1)}).`,
    };
  }

  if (ph <= maxIdeal) {
    return {
      label: "Ideal",
      badgeColor: BADGE_IDEAL,
      description: "Kondisi pH sesuai target tanaman.",
    };
  }

  return {
    label: "Basa",
    badgeColor: BADGE_COOL_SKY,
    description: `pH melebihi target ideal (${maxIdeal.toFixed(1)}).`,
  };
}

// ─── Soil Moisture & DMS Calibration ────────────────────────────────────────

/**
 * Mengonversi nilai mentah ADC sensor kelembapan/DMS menjadi persentase (0–100%)
 * berdasarkan titik kalibrasi kering (`dms_raw_dry`) dan basah (`dms_raw_wet`).
 */
export function convertDmsRawToPercent(
  raw: number | null,
  config: Pick<SoilDeviceConfig, "dms_calibrated" | "dms_raw_dry" | "dms_raw_wet">
): number | null {
  if (raw === null || !config.dms_calibrated) return null;

  const span = config.dms_raw_dry - config.dms_raw_wet;
  if (Math.abs(span) < 1) return null;

  const pct = ((config.dms_raw_dry - raw) / span) * 100;
  return Number(Math.max(0, Math.min(100, pct)).toFixed(1));
}

/** Mengevaluasi kategori kelembapan tanah (Capacitive / DMS) terhadap target tanaman. */
export function evaluateMoistureCategory(
  moisturePct: number | null,
  rawDms: number | null,
  status: SensorConnectionState,
  calibrated: boolean,
  minIdeal = 35,
  maxIdeal = 75
): SensorCategoryEvaluation {
  if (
    status === "not_connected" ||
    status === "offline" ||
    (moisturePct === null && rawDms === null)
  ) {
    return {
      label: "Sensor Not Connected",
      badgeColor: BADGE_NOT_CONNECTED,
      description: "Sensor kelembapan belum terhubung.",
    };
  }

  if (!calibrated || moisturePct === null) {
    return {
      label: "Raw Data",
      badgeColor: BADGE_RAW_INDIGO,
      description: "Menampilkan nilai mentah sensor.",
    };
  }

  if (moisturePct < minIdeal) {
    return {
      label: "Kering",
      badgeColor: BADGE_WARNING_AMBER,
      description: "Kelembapan tanah di bawah target ideal.",
    };
  }

  if (moisturePct <= maxIdeal) {
    return {
      label: "Ideal",
      badgeColor: BADGE_IDEAL,
      description: "Kelembapan tanah sesuai target tanaman.",
    };
  }

  return {
    label: "Basah",
    badgeColor: BADGE_COOL_SKY,
    description: "Kelembapan tanah melebihi target ideal.",
  };
}

// ─── Soil Temperature Evaluation (DS18B20) ──────────────────────────────────

/** Mengevaluasi kategori suhu tanah dari sensor DS18B20 Waterproof (1-Wire). */
export function evaluateTemperatureCategory(
  tempC: number | null,
  status: SensorConnectionState,
  minIdeal = 18,
  maxIdeal = 33
): SensorCategoryEvaluation {
  if (status === "not_connected" || status === "offline" || tempC === null) {
    return {
      label: "Sensor Not Connected",
      badgeColor: BADGE_NOT_CONNECTED,
      description: "Sensor suhu DS18B20 Waterproof belum terhubung.",
    };
  }

  if (tempC < minIdeal) {
    return {
      label: "Dingin",
      badgeColor: BADGE_COOL_SKY,
      description: "Suhu tanah di bawah rentang target tanaman.",
    };
  }

  if (tempC <= maxIdeal) {
    return {
      label: "Ideal",
      badgeColor: BADGE_IDEAL,
      description: "Suhu tanah sesuai target tanaman.",
    };
  }

  return {
    label: "Panas",
    badgeColor: BADGE_HOT_ROSE,
    description: "Suhu tanah di atas rentang target tanaman.",
  };
}

// ─── 3S Battery & Solar Charging Logic (INA226 + CN3791 MPPT) ───────────────

const BATTERY_3S_MIN_VOLTAGE = 9.6;
const BATTERY_3S_MAX_VOLTAGE = 12.6;
const BATTERY_3S_FULL_THRESHOLD = 12.45;
const SOLAR_CHARGING_HEADROOM_V = 0.5;

/**
 * Mengestimasi kapasitas baterai 3S Li-ion 18650 (9.6V = 0%, 12.6V = 100%).
 * Mengembalikan `null` jika sensor INA226 #2 (`0x41`) belum terhubung / tidak mengirim tegangan.
 */
export function estimateBatteryPercentage(
  voltage: number | null
): number | null {
  if (voltage === null || Number.isNaN(voltage)) return null;

  const pct =
    ((voltage - BATTERY_3S_MIN_VOLTAGE) /
      (BATTERY_3S_MAX_VOLTAGE - BATTERY_3S_MIN_VOLTAGE)) *
    100;
  return Math.round(Math.max(0, Math.min(100, pct)));
}

/**
 * Menentukan status pengisian daya sistem surya (CN3791 MPPT + 2× INA226).
 * Selalu mengembalikan `"Not Available"` apabila tegangan baterai bernilai `null`
 * (tanpa membuat estimasi energi palsu).
 */
export function determineChargingStatus(params: {
  esp32Online: boolean;
  batteryVoltage: number | null;
  solarVoltage: number | null;
  batteryLowThreshold: number;
  explicitStatus?: ChargingState | null;
}): ChargingState {
  if (!params.esp32Online) return "System Offline";
  if (params.explicitStatus) return params.explicitStatus;
  if (params.batteryVoltage === null) return "Not Available";
  if (params.batteryVoltage <= params.batteryLowThreshold) return "Battery Low";
  if (params.batteryVoltage >= BATTERY_3S_FULL_THRESHOLD) return "Battery Full";

  if (
    params.solarVoltage !== null &&
    params.solarVoltage > params.batteryVoltage + SOLAR_CHARGING_HEADROOM_V
  ) {
    return "Charging";
  }

  return "Discharging";
}
