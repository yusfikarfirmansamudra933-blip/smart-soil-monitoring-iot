/**
 * @file telemetry/route.ts
 * @description Endpoint `POST /api/v1/telemetry` untuk akuisisi data real-time
 * dari firmware ESP32-S3 N16R8 melalui jaringan 4G LTE / WiFi.
 * Melakukan autentikasi API Key, kalibrasi sensor modular, pembaruan status perangkat,
 * evaluasi peringatan otomatis (`soil_alerts`), dan pengiriman perintah jarak jauh 1-kali.
 */

import { NextRequest } from "next/server";
import {
  extractDeviceApiKey,
  getErrorMessage,
  isRateLimited,
  isValidDeviceId,
  jsonError,
  jsonOk,
  resolveDeviceId,
  verifyDeviceApiKey,
} from "@/lib/api-utils";
import { DEFAULT_CONFIG } from "@/lib/default-config";
import { normalizeTelemetryPayload } from "@/lib/mqtt-bridge";
import { determineChargingStatus } from "@/lib/sensor-drivers";
import { DEFAULT_DEVICE_API_KEY, supabase } from "@/lib/supabase";
import {
  computeCalibratedMoisture,
  computeCalibratedPh,
  evaluateModemAndBuzzerState,
  evaluateTelemetryAlerts,
} from "@/lib/telemetry-alerts";

// ─── Payload Parsing Helpers ────────────────────────────────────────────────

function parseOptionalRssi(raw: unknown): number | null {
  if (raw === undefined || raw === null) return null;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : null;
}

function parseUptimeSeconds(raw: unknown): number {
  if (raw === undefined || raw === null) return 0;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? Math.max(0, Math.floor(parsed)) : 0;
}

// ─── HTTP POST Handler ──────────────────────────────────────────────────────

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const deviceId = resolveDeviceId(body.device_id);

    // 1. Validasi format ID perangkat & pembatas laju (rate limit)
    if (!isValidDeviceId(deviceId)) {
      return jsonError("Bad Request", 400, {
        message:
          "Format device_id tidak valid (hanya huruf, angka, '-', '_' maks 32 karakter).",
      });
    }

    if (isRateLimited(deviceId)) {
      return jsonError("Too Many Requests", 429, {
        message: "Batas pengiriman telemetri terlampaui. Coba lagi sebentar.",
      });
    }

    // 2. Autentikasi API Key perangkat ESP32-S3
    const providedKey = extractDeviceApiKey(req, body.api_key);
    const { data: deviceRow } = await supabase
      .from("soil_devices")
      .select("device_id, api_key")
      .eq("device_id", deviceId)
      .maybeSingle();

    const expectedKey = deviceRow?.api_key || DEFAULT_DEVICE_API_KEY;
    if (!verifyDeviceApiKey(providedKey, expectedKey)) {
      return jsonError("Unauthorized", 401, {
        message:
          "API Key ESP32-S3 wajib disertakan dan valid pada header X-API-Key.",
      });
    }

    // 3. Pastikan registrasi perangkat & baca konfigurasi aktif
    if (!deviceRow) {
      await supabase.from("soil_devices").upsert({
        device_id: deviceId,
        name: `Smart Soil Station (${deviceId})`,
        api_key: expectedKey,
      });
    }

    const { data: cfgRow } = await supabase
      .from("soil_device_configs")
      .select("*")
      .eq("device_id", deviceId)
      .maybeSingle();

    const config = cfgRow || DEFAULT_CONFIG;

    // 4. Normalisasi payload, kalibrasi sensor modular, energi & status buzzer
    const normalized = normalizeTelemetryPayload(body, deviceId);
    const finalPh = computeCalibratedPh(normalized, config);
    const finalMoisture = computeCalibratedMoisture(normalized, config);
    const chargingStatus = determineChargingStatus({
      esp32Online: true,
      batteryVoltage: normalized.battery_voltage,
      solarVoltage: normalized.solar_voltage,
      batteryLowThreshold: config.battery_low_alarm,
      explicitStatus: normalized.charging_status,
    });
    const modemEval = evaluateModemAndBuzzerState(normalized, config);

    // 5. Simpan rekaman telemetri ke `soil_telemetry`
    const { data: inserted, error: insertError } = await supabase
      .from("soil_telemetry")
      .insert({
        device_id: deviceId,
        ts: normalized.ts,
        soil_ph: finalPh,
        soil_ph_raw: normalized.soil_ph_raw,
        soil_moisture: finalMoisture,
        soil_dms_raw: normalized.soil_dms_raw,
        soil_temperature: normalized.soil_temperature,
        hardware_temperature: normalized.hardware_temperature ?? null,
        battery_voltage: normalized.battery_voltage,
        battery_current: normalized.battery_current,
        battery_power: normalized.battery_power,
        battery_energy_wh: normalized.battery_energy_wh ?? null,
        battery_remaining_hours: normalized.battery_remaining_hours ?? null,
        solar_voltage: normalized.solar_voltage,
        solar_current: normalized.solar_current,
        solar_power: normalized.solar_power,
        solar_energy_wh: normalized.solar_energy_wh ?? null,
        power_save_mode: Boolean(normalized.power_save_mode),
        charging_status: chargingStatus,
        modem_quota_mb: normalized.modem_quota_mb ?? null,
        modem_credit_rp: normalized.modem_credit_rp ?? null,
        buzzer_active: modemEval.effectiveBuzzerActive,
        edge_moisture_slope_per_hr:
          normalized.edge_moisture_slope_per_hr ?? null,
        edge_hours_to_dryout: normalized.edge_hours_to_dryout ?? null,
        edge_anomaly_status: normalized.edge_anomaly_status ?? null,
        edge_noise_rms_adc: normalized.edge_noise_rms_adc ?? null,
        psram_used_kb:
          normalized.psram_used_kb !== null &&
          normalized.psram_used_kb !== undefined
            ? Math.round(normalized.psram_used_kb)
            : null,
        psram_buffer_samples:
          normalized.psram_buffer_samples !== null &&
          normalized.psram_buffer_samples !== undefined
            ? Math.round(normalized.psram_buffer_samples)
            : null,
        sensor_status: normalized.sensor_status,
        is_demo: normalized.is_demo,
      })
      .select()
      .single();

    if (insertError) {
      return jsonError("Database insert error", 500, {
        details: insertError.message,
      });
    }

    // 6. Perbarui status kesehatan live di `soil_devices` (tanpa data palsu)
    const firmwareUpdate =
      typeof body.firmware_version === "string" &&
      body.firmware_version.trim().length > 0
        ? { firmware_version: body.firmware_version.trim() }
        : {};

    await supabase
      .from("soil_devices")
      .update({
        esp32_status: "online",
        modem_status: body.modem_status || "connected",
        signal_rssi: parseOptionalRssi(body.signal_rssi),
        modem_quota_mb: normalized.modem_quota_mb ?? null,
        modem_credit_rp: normalized.modem_credit_rp ?? null,
        buzzer_active: modemEval.effectiveBuzzerActive,
        sensor_ph_status: normalized.sensor_status.ph,
        sensor_dms_status: normalized.sensor_status.dms,
        sensor_temp_status: normalized.sensor_status.temperature,
        uptime_seconds: parseUptimeSeconds(body.uptime_seconds),
        last_seen: new Date().toISOString(),
        ...firmwareUpdate,
      })
      .eq("device_id", deviceId);

    // 7. Evaluasi & simpan peringatan otomatis (`soil_alerts`)
    const alertsToInsert = evaluateTelemetryAlerts({
      deviceId,
      normalized,
      finalPh,
      finalMoisture,
      config,
      modemEval,
    });

    if (alertsToInsert.length > 0) {
      await supabase.from("soil_alerts").insert(alertsToInsert);
    }

    // 8. Ambil & bersihkan perintah jarak jauh 1-kali (one-shot command)
    const pendingCommand: string | null = config.pending_command || null;
    if (pendingCommand) {
      await supabase
        .from("soil_device_configs")
        .update({ pending_command: null })
        .eq("device_id", deviceId);
    }

    return jsonOk(
      {
        status: "ok",
        message: "Telemetry ingested successfully",
        data: inserted,
        triggered_alerts: alertsToInsert.length,
        buzzer_command: Boolean(
          modemEval.effectiveBuzzerActive || pendingCommand === "ring_buzzer"
        ),
        remote_command: pendingCommand,
        force_power_save: Boolean(config.force_power_save),
      },
      201
    );
  } catch (err: unknown) {
    return jsonError(getErrorMessage(err, "Invalid request payload"), 400);
  }
}
