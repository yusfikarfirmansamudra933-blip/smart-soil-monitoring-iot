import type { SoilDeviceConfig } from "./types";

// Monitoring estimates only. Battery protection belongs to the pack.
export const BATTERIES = {
  "1S6P": { empty: 3.2, full: 4.2, low: 3.6, minAlarm: 3, maxAlarm: 4.1, series: 1 },
  "3S": { empty: 9.6, full: 12.6, low: 10.8, minAlarm: 9, maxAlarm: 12.4, series: 3 },
} as const;
export type BatteryProfile = keyof typeof BATTERIES;

export function isBatteryProfile(value: unknown): value is BatteryProfile {
  return value === "1S6P" || value === "3S";
}

export function batterySettings(profile: unknown, low: unknown) {
  if (!isBatteryProfile(profile)) throw new Error("Profil baterai tidak valid");
  const limits = BATTERIES[profile];
  const alarm = low === undefined ? limits.low : Number(low);
  if (!Number.isFinite(alarm) || alarm < limits.minAlarm || alarm > limits.maxAlarm)
    throw new Error("Batas alarm di luar rentang baterai " + profile);
  return { battery_profile: profile, battery_low_alarm: alarm };
}

// A v4 board may replace a 3S board under the same station ID. Respect its
// explicit sample marker without rewriting saved settings or historical rows.
export function effectiveBatteryConfig(
  cfg: SoilDeviceConfig,
  reported?: BatteryProfile
): SoilDeviceConfig {
  if (!isBatteryProfile(reported) || reported === cfg.battery_profile) return cfg;
  return { ...cfg, ...batterySettings(reported, undefined) };
}
