"use client";

/**
 * Komponen: EdgeAiPredictorCard
 * Menampilkan hasil komputasi On-Device Edge AI dari Core 0 ESP32-S3 (240 MHz)
 * dan Ring Buffer 8 MB Octal (OPI) PSRAM:
 * 1. Laju Evapotranspirasi / Penguapan Air Tanah (%/jam)
 * 2. Prediksi Waktu Tanah Menyentuh Batas Kering (Hours-to-Dryout)
 * 3. Deteksi Anomali Sinyal Probe & Noise Elektromagnetik (Edge Sensor Fault)
 * 4. Kapasitas Terpakai Ring Buffer 8 MB OPI PSRAM
 */

import React, { useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Cpu,
  HardDrive,
  Radio,
  Timer,
  TrendingDown,
  TrendingUp,
} from "lucide-react";

import {
  SoilDeviceConfig,
  SoilDeviceStatus,
  SoilTelemetryRecord,
} from "@/lib/types";

interface EdgeAiPredictorCardProps {
  latest: SoilTelemetryRecord | null;
  history: SoilTelemetryRecord[];
  deviceStatus: SoilDeviceStatus;
  config: SoilDeviceConfig;
  accessToken?: string | null;
}

const TOTAL_OPI_PSRAM_KB = 8192;
const MAX_PSRAM_RING_SAMPLES = 81920; // 16.384 (10Hz) + 65.536 (1Hz)

function describeAnomaly(
  status: string | null | undefined,
  rmsAdc: number | null | undefined
): {
  title: string;
  detail: string;
  tone: "emerald" | "amber" | "rose" | "sky" | "slate";
} {
  const rmsText =
    rmsAdc !== null && rmsAdc !== undefined
      ? ` (Jitter RMS: ${rmsAdc.toFixed(1)} LSB)`
      : "";

  switch (status) {
    case "normal":
      return {
        title: "Sinyal Probe Bersih & Stabil",
        detail: `Tidak ditemukan lonjakan noise maupun kontak konektor longgar${rmsText}.`,
        tone: "emerald",
      };
    case "loose_wire_noise":
      return {
        title: "Indikasi Kabel / Konektor Probe Kendor",
        detail: `Terdeteksi fluktuasi tajam pada ADC 10Hz${rmsText}. Periksa soket JST-XH pH/Moisture.`,
        tone: "rose",
      };
    case "emi_spike":
      return {
        title: "Lonjakan Interferensi Listrik (EMI)",
        detail: `Terdeteksi spike sesaat${rmsText}, diredam otomatis oleh Trimmed Median-Kalman PSRAM.`,
        tone: "amber",
      };
    case "probe_rail_fault":
      return {
        title: "Tegangan Probe Mentok Batas ADC",
        detail:
          "Sinyal berada di tepi 0V/3.3V. Pastikan kabel GND (putih) & sinyal (hitam) terpasang benar.",
        tone: "rose",
      };
    case "calibrating_window":
      return {
        title: "Mengisi Jendela Sampel 10 Hz...",
        detail:
          "Core 0 sedang mengumpulkan 200 sampel pertama di OPI PSRAM setelah boot.",
        tone: "sky",
      };
    default:
      return {
        title: "Menunggu Telemetri Edge AI",
        detail:
          "Status diagnostik probe akan tampil aktif saat ESP32-S3 mengirim data Edge AI.",
        tone: "slate",
      };
  }
}

export function EdgeAiPredictorCard({
  latest,
  history,
  deviceStatus,
  config,
  accessToken = null,
}: EdgeAiPredictorCardProps) {
  const [otaSending, setOtaSending] = useState(false);
  const [otaMessage, setOtaMessage] = useState<string | null>(null);

  const espOnline = deviceStatus.esp32_status === "online" && latest !== null;
  const hasNativeEdgeTelemetry =
    espOnline &&
    (latest?.psram_used_kb !== null && latest?.psram_used_kb !== undefined);

  // Fallback OLS dari riwayat real-time bila perangkat online tetapi masih menjalankan firmware v3.3.0
  const fallbackRegression = useMemo(() => {
    if (!espOnline || hasNativeEdgeTelemetry || history.length < 4) {
      return { slopePerHr: null as number | null, hoursToDryout: null as number | null };
    }
    const valid = history.filter(
      (r) =>
        r.soil_moisture !== null &&
        r.soil_moisture !== undefined &&
        !Number.isNaN(r.soil_moisture)
    );
    if (valid.length < 4) {
      return { slopePerHr: null, hoursToDryout: null };
    }
    const recent = valid.slice(-30);
    const t0 = new Date(recent[0].ts).getTime() / 1000;
    const spanSec =
      new Date(recent[recent.length - 1].ts).getTime() / 1000 - t0;
    if (spanSec < 20) {
      return { slopePerHr: null, hoursToDryout: null };
    }

    let sumX = 0;
    let sumY = 0;
    let sumXY = 0;
    let sumXX = 0;
    const n = recent.length;

    for (const pt of recent) {
      const x = new Date(pt.ts).getTime() / 1000 - t0;
      const y = pt.soil_moisture as number;
      sumX += x;
      sumY += y;
      sumXY += x * y;
      sumXX += x * x;
    }

    const denom = n * sumXX - sumX * sumX;
    if (Math.abs(denom) < 1e-6) {
      return { slopePerHr: 0, hoursToDryout: null };
    }

    const slopePerHr = Math.max(
      -99.9,
      Math.min(99.9, ((n * sumXY - sumX * sumY) / denom) * 3600)
    );
    const curMoist = latest?.soil_moisture ?? null;
    let hoursToDryout: number | null = null;
    if (curMoist !== null) {
      if (curMoist <= config.moisture_min_alarm) {
        hoursToDryout = 0;
      } else if (slopePerHr < -0.1) {
        hoursToDryout = Math.min(
          168,
          (curMoist - config.moisture_min_alarm) / -slopePerHr
        );
      }
    }
    return { slopePerHr, hoursToDryout };
  }, [
    espOnline,
    hasNativeEdgeTelemetry,
    history,
    latest?.soil_moisture,
    config.moisture_min_alarm,
  ]);

  const activeSlope = espOnline
    ? (latest?.edge_moisture_slope_per_hr ?? fallbackRegression.slopePerHr)
    : null;
  const activeDryoutHrs = espOnline
    ? (latest?.edge_hours_to_dryout ?? fallbackRegression.hoursToDryout)
    : null;

  const anomalyInfo = describeAnomaly(
    espOnline ? latest?.edge_anomaly_status : null,
    espOnline ? latest?.edge_noise_rms_adc : null
  );

  const psramUsedKb = espOnline ? (latest?.psram_used_kb ?? null) : null;
  const psramSamples = espOnline ? (latest?.psram_buffer_samples ?? null) : null;
  const psramPct =
    psramUsedKb !== null
      ? Math.min(100, Math.max(2, (psramUsedKb / TOTAL_OPI_PSRAM_KB) * 100))
      : 0;
  const sampleFillPct =
    psramSamples !== null
      ? Math.min(
          100,
          Math.max(1, (psramSamples / MAX_PSRAM_RING_SAMPLES) * 100)
        )
      : 0;

  const triggerEdgeAiOta = async () => {
    setOtaSending(true);
    setOtaMessage(null);
    try {
      const res = await fetch("/api/v1/device/command", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        },
        body: JSON.stringify({
          device_id: config.device_id,
          command: "ota_update",
        }),
      });
      if (res.ok) {
        setOtaMessage(
          "Perintah Wireless OTA v3.4.0 dikirim! ESP32-S3 akan mengunduh & mengaktifkan engine PSRAM dalam ~20–40 detik."
        );
      } else {
        setOtaMessage("Gagal mengirim perintah OTA, coba lagi.");
      }
    } catch {
      setOtaMessage("Gagal menghubungi server perintah OTA.");
    } finally {
      setOtaSending(false);
    }
  };

  return (
    <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="p-2.5 rounded-xl bg-violet-500/15 text-violet-500">
            <Cpu className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                ESP32-S3 On-Device Edge AI (Core 0 + 8MB OPI PSRAM)
              </h3>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${
                  hasNativeEdgeTelemetry
                    ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30"
                    : espOnline
                      ? "bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30"
                      : "bg-slate-200/70 dark:bg-slate-800 text-slate-500 border-slate-300 dark:border-slate-700"
                }`}
              >
                {hasNativeEdgeTelemetry
                  ? "SILICON EDGE AI AKTIF"
                  : espOnline
                    ? "TERSEDIA UPGRADE OTA v3.4.0"
                    : "PERANGKAT OFFLINE"}
              </span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Regresi Linier Evapotranspirasi 65.536 Sampel RAM &amp; Detektor
              Anomali Sinyal Probe 10 Hz
            </p>
          </div>
        </div>

        {espOnline && !hasNativeEdgeTelemetry && (
          <button
            type="button"
            disabled={otaSending}
            onClick={triggerEdgeAiOta}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-white transition shrink-0"
          >
            <Radio className="w-3.5 h-3.5" />
            {otaSending
              ? "Mengirim OTA..."
              : "Update Firmware v3.4.0 (Wireless OTA)"}
          </button>
        )}
      </div>

      {otaMessage && (
        <div className="p-3 rounded-xl bg-violet-500/10 border border-violet-500/30 text-xs text-violet-700 dark:text-violet-300">
          {otaMessage}
        </div>
      )}

      {/* 4 Edge AI Metrics Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {/* 1. Laju Perubahan Kelembapan (%/jam) */}
        <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 space-y-1">
          <span className="text-[11px] text-slate-500 flex items-center gap-1.5">
            {activeSlope !== null && activeSlope > 0.1 ? (
              <TrendingUp className="w-3.5 h-3.5 text-sky-500" />
            ) : (
              <TrendingDown className="w-3.5 h-3.5 text-amber-500" />
            )}
            Laju Perubahan Air Tanah
          </span>
          <span className="block text-base font-extrabold text-slate-900 dark:text-white">
            {activeSlope !== null
              ? `${activeSlope > 0 ? "+" : ""}${activeSlope.toFixed(2)} %/jam`
              : espOnline
                ? "Mengumpulkan Sampel..."
                : "Not Available"}
          </span>
          <span className="block text-[11px] text-slate-500 dark:text-slate-400">
            {activeSlope === null
              ? "Butuh ≥ 30 detik data kontinu"
              : activeSlope < -0.15
                ? "Tanah sedang menguap / mengering"
                : activeSlope > 0.25
                  ? "Terdeteksi penyiraman / resapan air"
                  : "Kelembapan tanah sangat stabil"}
          </span>
        </div>

        {/* 2. Prediksi Jam Menuju Batas Kering */}
        <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 space-y-1">
          <span className="text-[11px] text-slate-500 flex items-center gap-1.5">
            <Timer className="w-3.5 h-3.5 text-emerald-500" />
            Prediksi Menyentuh Kering (&lt;{config.moisture_min_alarm.toFixed(0)}%)
          </span>
          <span
            className={`block text-base font-extrabold ${
              activeDryoutHrs === 0
                ? "text-rose-600 dark:text-rose-400"
                : activeDryoutHrs !== null && activeDryoutHrs < 6
                  ? "text-amber-600 dark:text-amber-400"
                  : "text-slate-900 dark:text-white"
            }`}
          >
            {!espOnline
              ? "Not Available"
              : activeDryoutHrs === 0
                ? "Sudah di Bawah Batas!"
                : activeDryoutHrs !== null
                  ? `~${activeDryoutHrs.toFixed(1)} Jam Lagi`
                  : latest?.soil_moisture !== null &&
                      latest?.soil_moisture !== undefined
                    ? "Stabil (Tidak Mengering)"
                    : "Sensor Belum Aktif"}
          </span>
          <span className="block text-[11px] text-slate-500 dark:text-slate-400">
            {activeDryoutHrs === 0
              ? "Segera cek jadwal penyiraman"
              : activeDryoutHrs !== null
                ? "Estimasi regresi OLS di Core 0"
                : "Kelembapan aman di atas batas"}
          </span>
        </div>

        {/* 3. Diagnostik Anomali Probe 10 Hz */}
        <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 space-y-1">
          <span className="text-[11px] text-slate-500 flex items-center gap-1.5">
            <Activity className="w-3.5 h-3.5 text-violet-500" />
            Kesehatan Sinyal Probe (10 Hz)
          </span>
          <div className="flex items-center gap-1.5">
            {anomalyInfo.tone === "emerald" ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
            ) : anomalyInfo.tone === "rose" || anomalyInfo.tone === "amber" ? (
              <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />
            ) : null}
            <span className="text-xs font-extrabold text-slate-900 dark:text-white leading-tight">
              {anomalyInfo.title}
            </span>
          </div>
          <span className="block text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
            {anomalyInfo.detail}
          </span>
        </div>

        {/* 4. Memori 8 MB Octal PSRAM Ring Buffer */}
        <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 space-y-1.5">
          <span className="text-[11px] text-slate-500 flex items-center gap-1.5">
            <HardDrive className="w-3.5 h-3.5 text-teal-500" />
            Alokasi 8 MB OPI PSRAM
          </span>
          <span className="block text-sm font-extrabold text-slate-900 dark:text-white">
            {psramUsedKb !== null
              ? `${psramUsedKb.toLocaleString("id-ID")} KB / 8.192 KB`
              : "Menunggu v3.4.0"}
          </span>
          <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
            <div
              className="h-full rounded-full bg-violet-500"
              style={{
                width: `${psramUsedKb !== null ? Math.max(psramPct, sampleFillPct) : 0}%`,
              }}
            />
          </div>
          <span className="block text-[11px] text-slate-500 dark:text-slate-400">
            {psramSamples !== null
              ? `${psramSamples.toLocaleString("id-ID")} / 81.920 sampel di RAM`
              : "Kapasitas buffer: 1,28 MB (81.920 sampel)"}
          </span>
        </div>
      </div>
    </div>
  );
}
