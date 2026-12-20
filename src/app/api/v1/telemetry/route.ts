/**
 * @file telemetry/route.ts
 * @description Endpoint `POST /api/v1/telemetry` untuk akuisisi data real-time
 * dari firmware ESP32-S3 N16R8 melalui jaringan 4G LTE / WiFi.
 * Melakukan autentikasi API Key via RPC PostgreSQL aman, kalibrasi sensor modular,
 * pembaruan status perangkat, evaluasi peringatan otomatis (`soil_alerts`), dan
 * pengiriman perintah jarak jauh 1-kali.
 */

import { NextRequest } from "next/server";
import {
  extractDeviceApiKey,
  getErrorMessage,
  isTimestampStale,
  isValidDeviceId,
  jsonError,
  jsonOk,
  resolveDeviceId,
} from "@/lib/api-utils";
import { effectiveBatteryConfig } from "@/lib/battery";
import { DEFAULT_CONFIG } from "@/lib/default-config";
import { normalizeTelemetryPayload } from "@/lib/mqtt-bridge";
import { determineChargingStatus } from "@/lib/sensor-drivers";
import { supabase } from "@/lib/supabase";
import {
  computeCalibratedMoisture,
  computeCalibratedPh,
  evaluateModemAndBuzzerState,
  evaluateTelemetryAlerts,
} from "@/lib/telemetry-alerts";
import { SoilDeviceConfig } from "@/lib/types";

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

interface TelemetryContextRpcResult {
  authorized?: boolean;
  config?: SoilDeviceConfig | null;
}

interface CommitTelemetryRpcResult {
  data?: unknown;
  limited?: boolean;
  command?: { id: string; value: string } | null;
}

// ─── HTTP POST Handler ──────────────────────────────────────────────────────

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as Record<string, unknown>;
    const deviceId = resolveDeviceId(body.device_id);

    // 1. Validasi format ID perangkat & pembatas laju (rate limit)
    if (!isValidDeviceId(deviceId)) {
      return jsonError("Bad Request", 400, {
        message: "Format device_id tidak valid (hanya huruf, angka, '-', '_' maks 32 karakter).",
      });
    }

    // 2. Autentikasi API Key perangkat ESP32-S3 melalui SECURITY DEFINER RPC
    const providedKey = extractDeviceApiKey(req, body.api_key)?.trim() || "";
    if (!providedKey) {
      return jsonError("Unauthorized", 401, {
        message: "API Key ESP32-S3 wajib disertakan dan valid pada header X-API-Key.",
      });
    }

    const { data: ctxRaw, error: ctxError } = await supabase.rpc(
      "device_api_get_telemetry_context",
      {
        p_device_id: deviceId,
        p_api_key: providedKey,
      }
    );

    if (ctxError) {
      return jsonError("Database auth check failed", 500, {
        details: ctxError.message,
      });
    }

    const ctx = (ctxRaw || {}) as TelemetryContextRpcResult;
    if (!ctx.authorized) {
      return jsonError("Unauthorized", 401, {
        message: "API Key ESP32-S3 wajib disertakan dan valid pada header X-API-Key.",
      });
    }

    const savedConfig: SoilDeviceConfig = ctx.config
      ? { ...DEFAULT_CONFIG, ...ctx.config, device_id: deviceId }
      : { ...DEFAULT_CONFIG, device_id: deviceId };

    const isOfflineSync =
      req.headers.get("x-offline-sync") === "1" || body.is_offline_sync === true;
    const hasExplicitValidTs =
      typeof body.timestamp === "string" &&
      body.timestamp.trim().length > 0 &&
      !Number.isNaN(Date.parse(body.timestamp));

    // Sesuai aturan kejujuran data real-time: buang rekaman antrean offline lama
    // yang tidak memiliki stempel jam NTP asli agar tidak menimpa data live dengan jam NOW().
    if (isOfflineSync && !hasExplicitValidTs) {
      return jsonOk(
        {
          status: "ok",
          message: "Skipped untimestamped offline record to preserve real-time telemetry integrity",
        },
        200
      );
    }

    // 3. Normalisasi payload, kalibrasi sensor modular, energi & status buzzer
    const normalized = normalizeTelemetryPayload(body, deviceId);
    const config = effectiveBatteryConfig(savedConfig, normalized.sensor_status.battery_profile);
    const isHistoricalSync =
      isOfflineSync ||
      normalized.is_demo ||
      isTimestampStale(normalized.ts, Math.max(30000, config.send_interval_sec * 3000));
    const finalPh = computeCalibratedPh(normalized, config, Number(body.ph_local_offset ?? 0));
    const finalMoisture = computeCalibratedMoisture(normalized, config);
    const chargingStatus = determineChargingStatus({
      esp32Online: true,
      batteryCurrent: normalized.battery_current,
      batteryVoltage: normalized.battery_voltage,
      solarVoltage: normalized.solar_voltage,
      batteryProfile: config.battery_profile,
      batteryLowThreshold: config.battery_low_alarm,
      explicitStatus: normalized.charging_status,
    });
    const modemEval = evaluateModemAndBuzzerState(normalized, config);

    const telemetryPayload = {
      sample_id: body.sample_id ?? (isOfflineSync ? normalized.ts : null),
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
      edge_moisture_slope_per_hr: normalized.edge_moisture_slope_per_hr ?? null,
      edge_hours_to_dryout: normalized.edge_hours_to_dryout ?? null,
      edge_anomaly_status: normalized.edge_anomaly_status ?? null,
      edge_noise_rms_adc: normalized.edge_noise_rms_adc ?? null,
      psram_used_kb:
        normalized.psram_used_kb !== null && normalized.psram_used_kb !== undefined
          ? Math.round(normalized.psram_used_kb)
          : null,
      psram_buffer_samples:
        normalized.psram_buffer_samples !== null && normalized.psram_buffer_samples !== undefined
          ? Math.round(normalized.psram_buffer_samples)
          : null,
      sensor_status: normalized.sensor_status,
      is_demo: normalized.is_demo,
    };

    const firmwareUpdate =
      typeof body.firmware_version === "string" && body.firmware_version.trim().length > 0
        ? { firmware_version: body.firmware_version.trim() }
        : {};

    const deviceUpdatePayload = {
      esp32_status: "online",
      modem_status:
        typeof body.modem_status === "string" && body.modem_status.trim()
          ? body.modem_status.trim()
          : "connected",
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
    };

    // 4. Evaluasi peringatan otomatis (`soil_alerts`) hanya untuk paket live
    const alertsToInsert = isHistoricalSync
      ? []
      : evaluateTelemetryAlerts({
          deviceId,
          normalized,
          finalPh,
          finalMoisture,
          config,
          modemEval,
        });

    const { data: commitRaw, error: commitError } = await supabase.rpc(
      "device_api_commit_telemetry",
      {
        p_device_id: deviceId,
        p_api_key: providedKey,
        p_telemetry: telemetryPayload,
        p_device_update: deviceUpdatePayload,
        p_alerts: alertsToInsert,
        p_command_ack: isHistoricalSync ? null : body.command_ack || null,
        p_skip_device_update: isHistoricalSync,
      }
    );

    if (commitError) {
      return jsonError("Database insert error", 500, {
        details: commitError.message,
      });
    }

    const commitRes = (commitRaw || {}) as CommitTelemetryRpcResult;

    if (commitRes.limited) return jsonError("Batas pengiriman terlampaui", 429);
    const pendingCommand = commitRes.command?.value ?? null;
    return jsonOk(
      {
        status: "ok",
        message: "Telemetry ingested successfully",
        data: commitRes.data ?? telemetryPayload,
        triggered_alerts: alertsToInsert.length,
        buzzer_command: Boolean(
          modemEval.effectiveBuzzerActive || pendingCommand === "ring_buzzer"
        ),
        remote_command: pendingCommand,
        command_id: commitRes.command?.id ?? null,
        force_power_save: Boolean(config.force_power_save),
      },
      201
    );
  } catch (err: unknown) {
    return jsonError(getErrorMessage(err, "Invalid request payload"), 400);
  }
}
