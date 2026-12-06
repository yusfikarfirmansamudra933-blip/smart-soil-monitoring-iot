/**
 * @file ai/chat/route.ts
 * @description Endpoint `POST /api/v1/ai/chat` untuk Asisten AI Agronomi & Dokter Daun.
 * Terproteksi oleh `requireDeviceAccess` dan khusus untuk perangkat Paket Pro (`isProActive`).
 */

import { NextRequest } from "next/server";
import {
  LeafColorMetrics,
  runLocalAgronomyExpert,
} from "@/lib/agronomy-expert";
import {
  buildClampedCropConfigUpdate,
  callKeylessCloudAgronomist,
  formatDeviceConfigContext,
  formatExpertReferenceHint,
  formatLiveSensorContext,
} from "@/lib/ai-agronomist";
import {
  getErrorMessage,
  isTimestampStale,
  jsonError,
  jsonOk,
  LIVE_SENSOR_WINDOW_MS,
  resolveDeviceId,
} from "@/lib/api-utils";
import { requireDeviceAccess } from "@/lib/auth-server";
import { DEFAULT_CONFIG } from "@/lib/default-config";
import { SoilTelemetryRecord } from "@/lib/types";

// ─── HTTP POST Handler ──────────────────────────────────────────────────────

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as Record<string, unknown>;
    const rawMessage = String(body.message || "").trim();
    const imageBase64 =
      typeof body.image_base64 === "string" &&
      body.image_base64.startsWith("data:image/")
        ? body.image_base64
        : null;
    const leafMetrics = (body.leaf_metrics || null) as LeafColorMetrics | null;

    const message =
      rawMessage ||
      (imageBase64
        ? "Tolong periksa kondisi kesehatan daun tanaman pada foto ini beserta cara mengatasinya."
        : "");

    const deviceId = resolveDeviceId(body.device_id);
    const history = Array.isArray(body.history) ? body.history : [];

    const access = await requireDeviceAccess(req, deviceId);
    if (!access.ok) return access.response;

    if (!access.isProActive) {
      return jsonError("Pro Subscription Required", 403, {
        message: "Asisten AI & Dokter Daun khusus Paket Pro.",
      });
    }

    if (!message) {
      return jsonError("Pesan atau foto daun tidak boleh kosong.", 400);
    }

    // 1. Ambil konfigurasi & telemetri perangkat nyata terbaru menggunakan userClient
    const [{ data: cfgRow }, { data: latestRow }] = await Promise.all([
      access.userClient
        .from("soil_device_configs")
        .select("*")
        .eq("device_id", deviceId)
        .maybeSingle(),
      access.userClient
        .from("soil_telemetry")
        .select("*")
        .eq("device_id", deviceId)
        .eq("is_demo", false)
        .order("ts", { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);

    const currentCfg = {
      ...DEFAULT_CONFIG,
      ...(cfgRow || {}),
      device_id: deviceId,
    };

    const devRow = access.device;
    const isDeviceOnline =
      devRow.esp32_status === "online" &&
      !isTimestampStale(devRow.last_seen, LIVE_SENSOR_WINDOW_MS);

    const latest = (
      isDeviceOnline ? latestRow : null
    ) as SoilTelemetryRecord | null;

    // 2. Bangun konteks sensor live & evaluasi pakar lokal
    const sensorContext = formatLiveSensorContext(latest, isDeviceOnline);
    const currentConfigContext = formatDeviceConfigContext(currentCfg);
    const localExpert = runLocalAgronomyExpert(
      message,
      currentCfg,
      latest,
      isDeviceOnline,
      leafMetrics
    );
    const expertReferenceHint = formatExpertReferenceHint(
      localExpert,
      leafMetrics
    );

    // 3. Panggil Vision/Chat LLM dengan fallback instan ke mesin pakar lokal
    let decision = await callKeylessCloudAgronomist({
      userMessage: message,
      history,
      sensorContext,
      currentConfigContext,
      expertReferenceHint,
      imageBase64,
    });

    let engine: "keyless-vision-llm" | "agronomy-expert-engine" =
      "keyless-vision-llm";

    if (!decision) {
      engine = "agronomy-expert-engine";
      decision = {
        should_update_crop: localExpert.shouldUpdateCrop,
        crop_name: localExpert.cropName,
        ph_min: localExpert.phMin,
        ph_max: localExpert.phMax,
        moisture_min: localExpert.moistureMin,
        moisture_max: localExpert.moistureMax,
        temp_min: localExpert.tempMin,
        temp_max: localExpert.tempMax,
        reply: localExpert.reply,
      };
    }

    // 4. Terapkan target ideal tanaman baru ke `soil_device_configs` bila diminta
    let appliedConfig = null;
    if (decision.should_update_crop) {
      const updatedPayload = buildClampedCropConfigUpdate(
        currentCfg,
        deviceId,
        decision
      );

      const { data: savedRow, error: saveErr } = await access.userClient
        .from("soil_device_configs")
        .upsert(updatedPayload)
        .select()
        .single();

      if (!saveErr) {
        appliedConfig = savedRow || updatedPayload;
      }
    }

    return jsonOk({
      reply: decision.reply,
      appliedConfig,
      engine,
    });
  } catch (err: unknown) {
    return jsonError("Gagal memproses permintaan AI.", 500, {
      details: getErrorMessage(err, "Unknown error"),
    });
  }
}
