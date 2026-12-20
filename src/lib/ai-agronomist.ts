/**
 * @file ai-agronomist.ts
 * @description Pembangun prompt kontekstual, parser JSON respons LLM, klien Vision AI
 * cloud tanpa kunci (Pollinations OpenAI-compatible), serta penyusun pembaruan
 * konfigurasi tanaman aman untuk endpoint `POST /api/v1/ai/chat`.
 */

import { AgronomyExpertResult, LeafColorMetrics } from "./agronomy-expert";
import { clampNumber } from "./api-utils";
import { SoilDeviceConfig, SoilTelemetryRecord } from "./types";

// ─── Types & Constants ──────────────────────────────────────────────────────

/** Keputusan terstruktur JSON yang dihasilkan LLM maupun fallback pakar lokal. */
export interface AiStructuredDecision {
  should_update_crop: boolean;
  crop_name: string;
  ph_min: number;
  ph_max: number;
  moisture_min: number;
  moisture_max: number;
  temp_min: number;
  temp_max: number;
  reply: string;
}

const CLOUD_LLM_ENDPOINT = "https://text.pollinations.ai/openai";
const CLOUD_LLM_TIMEOUT_MS = 11_000;

// ─── Context Builders ───────────────────────────────────────────────────────

/** Memformat status live sensor ESP32-S3 tanpa mengarang nilai saat sensor lepas/offline. */
export function formatLiveSensorContext(
  latest: SoilTelemetryRecord | null,
  isDeviceOnline: boolean
): string {
  if (!isDeviceOnline || !latest) {
    return "ESP32-S3 Status: Offline / Belum mengirim data real-time.";
  }

  const phText =
    latest.soil_ph !== null && latest.sensor_status?.ph !== "not_connected"
      ? String(latest.soil_ph)
      : "Sensor Not Connected";

  const moistureText =
    latest.soil_moisture !== null && latest.sensor_status?.dms !== "not_connected"
      ? `${latest.soil_moisture}%`
      : "Sensor Not Connected";

  const tempText =
    latest.soil_temperature !== null && latest.sensor_status?.temperature !== "not_connected"
      ? `${latest.soil_temperature}°C`
      : "Sensor Not Connected";

  return `ESP32-S3 Status: Online | Soil pH: ${phText} | Soil Moisture: ${moistureText} | Soil Temperature: ${tempText} | Baterai: ${latest.battery_voltage == null ? "tidak tersedia" : latest.battery_voltage + " V"}`;
}

/** Memformat ringkasan konfigurasi target tanaman aktif saat ini. */
export function formatDeviceConfigContext(cfg: SoilDeviceConfig): string {
  return `Baterai ${cfg.battery_profile}, alarm di bawah ${cfg.battery_low_alarm} V | Tanaman Aktif: ${cfg.active_crop || "Umum"} | pH Ideal: ${cfg.ph_min_alarm}-${cfg.ph_max_alarm} | Moisture Ideal: ${cfg.moisture_min_alarm}%-${cfg.moisture_max_alarm}% | Suhu Ideal: ${cfg.temp_min_alarm}°C-${cfg.temp_max_alarm}°C`;
}

/** Memformat petunjuk referensi mesin pakar lokal & spektrum warna piksel daun. */
export function formatExpertReferenceHint(
  localExpert: AgronomyExpertResult,
  leafMetrics: LeafColorMetrics | null
): string {
  const leafHint = leafMetrics
    ? ` | Rasio Warna Foto Daun: Hijau=${leafMetrics.greenPct.toFixed(0)}%, Kuning=${leafMetrics.yellowPct.toFixed(0)}%, Cokelat/Bercak=${leafMetrics.brownPct.toFixed(0)}%, Putih=${leafMetrics.whitePct.toFixed(0)}%`
    : "";

  return `Rekomendasi target=${localExpert.cropName} (pH ${localExpert.phMin}-${localExpert.phMax}, Moisture ${localExpert.moistureMin}-${localExpert.moistureMax}%, Suhu ${localExpert.tempMin}-${localExpert.tempMax}°C)${leafHint}.`;
}

// ─── Structured JSON Extraction & Cloud LLM Client ──────────────────────────

/** Mengekstrak dan memvalidasi objek JSON keputusan AI dari teks balasan LLM. */
export function extractAiDecisionJson(raw: string): AiStructuredDecision | null {
  try {
    const cleaned = raw
      .replace(/^```json\s*/i, "")
      .replace(/^```\s*/i, "")
      .replace(/```$/i, "")
      .trim();

    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start < 0 || end <= start) return null;

    const parsed = JSON.parse(cleaned.slice(start, end + 1));
    if (
      typeof parsed.should_update_crop !== "boolean" ||
      typeof parsed.reply !== "string" ||
      !parsed.reply.trim()
    ) {
      return null;
    }

    if (
      parsed.should_update_crop &&
      (!String(parsed.crop_name ?? "").trim() ||
        ["ph_min", "ph_max", "moisture_min", "moisture_max", "temp_min", "temp_max"].some(
          (k) => !Number.isFinite(parsed[k])
        ))
    )
      return null;
    return {
      should_update_crop: parsed.should_update_crop,
      crop_name: String(parsed.crop_name || "Umum"),
      ph_min: Number(parsed.ph_min ?? 6.0),
      ph_max: Number(parsed.ph_max ?? 7.0),
      moisture_min: Number(parsed.moisture_min ?? 50),
      moisture_max: Number(parsed.moisture_max ?? 75),
      temp_min: Number(parsed.temp_min ?? 20),
      temp_max: Number(parsed.temp_max ?? 30),
      reply: parsed.reply.trim(),
    };
  } catch {
    return null;
  }
}

/** Memanggil layanan Vision/Chat LLM dengan fallback aman `null` jika timeout/gagal. */
export async function callKeylessCloudAgronomist(params: {
  userMessage: string;
  history: Array<{ role: string; content: string }>;
  sensorContext: string;
  currentConfigContext: string;
  expertReferenceHint: string;
  imageBase64?: string | null;
}): Promise<AiStructuredDecision | null> {
  const {
    userMessage,
    history,
    sensorContext,
    currentConfigContext,
    expertReferenceHint,
    imageBase64,
  } = params;

  const systemPrompt = `Anda adalah Asisten AI Agronomi & Dokter Daun Tanaman pada sistem Smart Soil Monitoring IoT berbasis ESP32-S3.
Anda BISA menjawab semua konsultasi pertanian (tanaman apa saja, pupuk, hama, penyakit, olah tanah) SERTA menganalisis foto daun tanaman yang diunggah petani dengan menggabungkan kondisi sensor tanah real-time!

ATURAN WAJIB OUTPUT:
Balas HANYA dalam format JSON valid persis struktur ini:
{
  "should_update_crop": boolean,
  "crop_name": "Nama Tanaman Singkat",
  "ph_min": number,
  "ph_max": number,
  "moisture_min": number,
  "moisture_max": number,
  "temp_min": number,
  "temp_max": number,
  "reply": "Jawaban lengkap berbahasa Indonesia yang ramah & rapi (gunakan **tebal** dan daftar poin - )"
}

Ketentuan:
1. Set "should_update_crop": true HANYA jika petani menyebutkan ingin menanam/mengganti target tanaman tertentu. Jika sedang konsultasi foto daun / pupuk / hama tanaman aktif, set "should_update_crop": false.
2. Jangan pernah mengarang angka sensor jika tertulis "Sensor Not Connected" atau "Offline".

Konteks Konfigurasi Saat Ini:
${currentConfigContext}

Konteks Sensor Live ESP32-S3 Saat Ini:
${sensorContext}

Referensi Pakar & Analisis Piksel Daun:
${expertReferenceHint}`;

  const userContent = imageBase64
    ? [
        { type: "text", text: userMessage },
        { type: "image_url", image_url: { url: imageBase64 } },
      ]
    : userMessage;

  const messages = [
    { role: "system", content: systemPrompt },
    ...history.slice(-4).map((m) => ({
      role: m.role === "assistant" ? "assistant" : "user",
      content: String(m.content || "").slice(0, 700),
    })),
    { role: "user", content: userContent },
  ];

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), CLOUD_LLM_TIMEOUT_MS);

  try {
    const res = await fetch(CLOUD_LLM_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "openai",
        temperature: 0.3,
        response_format: { type: "json_object" },
        messages,
      }),
      signal: controller.signal,
    });

    if (!res.ok) return null;
    const json = await res.json();
    const content = json?.choices?.[0]?.message?.content;
    if (!content) return null;
    return extractAiDecisionJson(String(content));
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

// ─── Safe Crop Threshold Clamping ───────────────────────────────────────────

/** Membentuk payload pembaruan `soil_device_configs` dengan rentang aman yang tervalidasi. */
export function buildClampedCropConfigUpdate(
  currentCfg: SoilDeviceConfig,
  deviceId: string,
  decision: AiStructuredDecision
): SoilDeviceConfig {
  const phMin = Number(clampNumber(decision.ph_min, 3.5, 8.5).toFixed(1));
  const phMax = Number(clampNumber(Math.max(phMin + 0.3, decision.ph_max), 3.8, 9.0).toFixed(1));
  const moistMin = Math.round(clampNumber(decision.moisture_min, 15, 90));
  const moistMax = Math.round(clampNumber(Math.max(moistMin + 5, decision.moisture_max), 20, 98));
  const tempMin = Number(clampNumber(decision.temp_min, 10, 35).toFixed(1));
  const tempMax = Number(clampNumber(Math.max(tempMin + 2, decision.temp_max), 12, 40).toFixed(1));
  const cropLabel = String(decision.crop_name || "Tanaman Kustom").slice(0, 60);

  return {
    ...currentCfg,
    device_id: deviceId,
    active_crop: cropLabel,
    ph_min_alarm: phMin,
    ph_max_alarm: phMax,
    moisture_min_alarm: moistMin,
    moisture_max_alarm: moistMax,
    temp_min_alarm: tempMin,
    temp_max_alarm: tempMax,
    updated_at: new Date().toISOString(),
  };
}
