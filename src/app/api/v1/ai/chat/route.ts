/**
 * @file ai/chat/route.ts
 * @description Endpoint `POST /api/v1/ai/chat` untuk Asisten AI Agronomi & Dokter Daun.
 */

import { NextRequest } from "next/server";
import { LeafColorMetrics, runLocalAgronomyExpert } from "@/lib/agronomy-expert";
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
  resolveDeviceId,
} from "@/lib/api-utils";
import { requireDeviceAccess } from "@/lib/auth-server";
import { freshnessMs } from "@/lib/freshness";
import { effectiveBatteryConfig } from "@/lib/battery";
import { DEFAULT_CONFIG } from "@/lib/default-config";
import { SoilTelemetryRecord } from "@/lib/types";

// ─── HTTP POST Handler ──────────────────────────────────────────────────────

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as Record<string, unknown>;
    const rawMessage = String(body.message || "").trim();
    const imageBase64 =
      typeof body.image_base64 === "string" && body.image_base64.startsWith("data:image/")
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


    if (body.action === "apply") {
      const proposed = body.proposal as Record<string, unknown> | null;
      if (
        !proposed ||
        typeof proposed.active_crop !== "string" ||
        !proposed.active_crop.trim() ||
        !body.version
      )
        return jsonError("Usulan tidak lengkap", 400);
      const changes: Record<string, number | string> = {
        active_crop: proposed.active_crop.slice(0, 60),
        updated_at: new Date().toISOString(),
      };
      for (const [metric, lo, hi] of [
        ["ph", 3.5, 9],
        ["moisture", 15, 98],
        ["temp", 10, 40],
      ] as const) {
        const min = proposed[metric + "_min_alarm"],
          max = proposed[metric + "_max_alarm"];
        if (
          typeof min !== "number" ||
          typeof max !== "number" ||
          !Number.isFinite(min) ||
          !Number.isFinite(max) ||
          min < lo ||
          max > hi ||
          min >= max
        )
          return jsonError("Batas tidak valid", 400);
        changes[metric + "_min_alarm"] = min;
        changes[metric + "_max_alarm"] = max;
      }
      const { data, error } = await access.userClient
        .from("soil_device_configs")
        .update(changes)
        .eq("device_id", deviceId)
        .eq("updated_at", body.version)
        .select()
        .maybeSingle();
      if (error) return jsonError("Gagal menyimpan target", 500);
      if (!data) return jsonError("Konfigurasi berubah. Muat ulang dan minta usulan baru.", 409);
      return jsonOk({ appliedConfig: data });
    }
    if (
      imageBase64 &&
      (imageBase64.length > 4000000 || !/^data:image\/(?:jpeg|png|webp);base64,/.test(imageBase64))
    )
      return jsonError("Format atau ukuran gambar tidak valid", 400);
    if (!message) {
      return jsonError("Pesan atau foto daun tidak boleh kosong.", 400);
    }

    // 1. Ambil konfigurasi & telemetri perangkat nyata terbaru menggunakan userClient
    const [{ data: cfgRow, error: cfgError }, { data: latestRow, error: latestError }] =
      await Promise.all([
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

    if (cfgError || latestError) return jsonError("Tidak dapat membaca konteks sensor", 503);
    const storedCfg = {
      ...DEFAULT_CONFIG,
      ...(cfgRow || {}),
      device_id: deviceId,
    };

    const devRow = access.device;
    const isDeviceOnline =
      devRow.esp32_status === "online" &&
      !isTimestampStale(devRow.last_seen, freshnessMs(storedCfg.send_interval_sec)) &&
      !isTimestampStale(latestRow?.ts, freshnessMs(storedCfg.send_interval_sec));

    const latest = (isDeviceOnline ? latestRow : null) as SoilTelemetryRecord | null;

    const currentCfg = effectiveBatteryConfig(storedCfg, latest?.sensor_status?.battery_profile);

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
    const expertReferenceHint = formatExpertReferenceHint(localExpert, leafMetrics);

    // 3. Panggil Vision/Chat LLM dengan fallback instan ke mesin pakar lokal
    let decision =
      body.local_only === true
        ? null
        : await callKeylessCloudAgronomist({
            userMessage: message,
            history,
            sensorContext,
            currentConfigContext,
            expertReferenceHint,
            imageBase64,
          });

    let engine: "keyless-vision-llm" | "agronomy-expert-engine" = "keyless-vision-llm";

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

    const proposal = decision.should_update_crop
      ? buildClampedCropConfigUpdate(currentCfg, deviceId, decision)
      : null;
    return jsonOk({
      reply: decision.reply,
      proposal,
      version: cfgRow?.updated_at,
      engine,
    });
  } catch (err: unknown) {
    return jsonError("Gagal memproses permintaan AI.", 500, {
      details: getErrorMessage(err, "Unknown error"),
    });
  }
}
