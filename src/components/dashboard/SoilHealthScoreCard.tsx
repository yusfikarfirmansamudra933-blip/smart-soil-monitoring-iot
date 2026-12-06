"use client";

/**
 * Komponen: SoilHealthScoreCard
 * Menampilkan Skor Kesehatan Lahan Terpadu (0–100) dengan gauge radial SVG
 * serta rincian 4 indikator utama (pH, Kelembapan, Suhu Tanah, & Daya Baterai).
 * Tanpa mode publik (khusus dashboard pemilik).
 */

import React, { useMemo, useState } from "react";
import { Activity, CheckCircle2, FileText, Lock, ShieldAlert } from "lucide-react";

import { computeSoilHealthScore, HealthSubStatus } from "@/lib/soil-health-and-hst";
import {
  SoilDeviceConfig,
  SoilDeviceStatus,
  SoilTelemetryRecord,
} from "@/lib/types";
import { ProSubscriptionGate } from "@/components/commercial/ProSubscriptionGate";

interface SoilHealthScoreCardProps {
  latest: SoilTelemetryRecord | null;
  deviceStatus: SoilDeviceStatus;
  config: SoilDeviceConfig;
  onPrintReport: () => void;
  isProActive?: boolean;
  userEmail?: string | null;
}

function getBadgeStyle(status: HealthSubStatus): string {
  switch (status) {
    case "optimal":
      return "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30";
    case "good":
      return "bg-teal-500/15 text-teal-600 dark:text-teal-400 border-teal-500/30";
    case "warning":
      return "bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30";
    case "critical":
      return "bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30";
    default:
      return "bg-slate-200/70 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-slate-300 dark:border-slate-700";
  }
}

function getBarColor(status: HealthSubStatus): string {
  switch (status) {
    case "optimal":
      return "bg-emerald-500";
    case "good":
      return "bg-teal-500";
    case "warning":
      return "bg-amber-500";
    case "critical":
      return "bg-rose-500";
    default:
      return "bg-slate-300 dark:bg-slate-700";
  }
}

export function SoilHealthScoreCard({
  latest,
  deviceStatus,
  config,
  onPrintReport,
  isProActive = true,
  userEmail = null,
}: SoilHealthScoreCardProps) {
  const [showPdfGate, setShowPdfGate] = useState(false);

  const health = useMemo(
    () => computeSoilHealthScore({ latest, deviceStatus, config }),
    [latest, deviceStatus, config]
  );

  const radius = 50;
  const circumference = 2 * Math.PI * radius;
  const pct = health.overallScore ?? 0;
  const dashOffset = circumference - (pct / 100) * circumference;

  const strokeColor =
    health.grade === "optimal"
      ? "#10b981"
      : health.grade === "good"
        ? "#14b8a6"
        : health.grade === "warning"
          ? "#f59e0b"
          : health.grade === "critical"
            ? "#f43f5e"
            : "#64748b";

  const handlePrintClick = () => {
    if (isProActive === false) {
      setShowPdfGate((prev) => !prev);
      return;
    }
    onPrintReport();
  };

  return (
    <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 flex flex-col justify-between gap-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-xl bg-emerald-500/15 text-emerald-500">
            <Activity className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-bold text-sm text-slate-900 dark:text-white">
              Indeks Skor Kesehatan Lahan (0–100)
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Komoditas Aktif:{" "}
              <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                {config.active_crop || "Umum"}
              </span>
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handlePrintClick}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-white transition ${
            isProActive === false
              ? "bg-amber-600 hover:bg-amber-500"
              : "bg-slate-900 hover:bg-emerald-600 dark:bg-slate-800 dark:hover:bg-emerald-600"
          }`}
          title={
            isProActive === false
              ? "Cetak Laporan PDF tersedia pada Paket Pro"
              : "Cetak atau Simpan Laporan Kesehatan Lahan (PDF)"
          }
        >
          {isProActive === false ? (
            <Lock className="w-3.5 h-3.5" />
          ) : (
            <FileText className="w-3.5 h-3.5" />
          )}
          Cetak Laporan PDF
        </button>
      </div>

      {isProActive === false && showPdfGate && (
        <ProSubscriptionGate
          isProActive={false}
          featureName="Cetak Laporan Kesehatan PDF"
          featureDescription="Laporan PDF A4 lengkap dengan skor kesehatan lahan, statistik sensor, dan rekomendasi agronomi tersedia di Paket Pro."
          deviceId={deviceStatus.device_id}
          userEmail={userEmail}
          variant="inline"
        >
          <span />
        </ProSubscriptionGate>
      )}

      {/* Gauge + Summary */}
      <div className="flex flex-col sm:flex-row items-center gap-5 bg-slate-50 dark:bg-slate-800/40 rounded-2xl p-4 border border-slate-100 dark:border-slate-800">
        <div className="relative w-28 h-28 shrink-0 flex items-center justify-center">
          <svg className="w-28 h-28 -rotate-90" viewBox="0 0 120 120">
            <circle
              cx="60"
              cy="60"
              r={radius}
              strokeWidth="10"
              fill="transparent"
              className="stroke-slate-200 dark:stroke-slate-700"
            />
            {health.available && (
              <circle
                cx="60"
                cy="60"
                r={radius}
                strokeWidth="10"
                strokeLinecap="round"
                fill="transparent"
                stroke={strokeColor}
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
              />
            )}
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
            <span className="text-2xl font-extrabold text-slate-900 dark:text-white leading-none">
              {health.overallScore !== null ? health.overallScore : "—"}
            </span>
            <span className="text-[10px] font-semibold text-slate-500 mt-0.5">
              / 100
            </span>
          </div>
        </div>

        <div className="space-y-1.5 text-center sm:text-left flex-1">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold border bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700">
            {health.available && (health.grade === "optimal" || health.grade === "good") ? (
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
            ) : (
              <ShieldAlert className="w-3.5 h-3.5 text-amber-500" />
            )}
            <span>{health.gradeLabel}</span>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            {health.summaryAdvice}
          </p>
          <p className="text-[11px] text-slate-400">
            {health.available
              ? `Dihitung real-time dari ${health.connectedSensorCount}/3 sensor tanah aktif`
              : "Nilai otomatis tampil begitu ESP32-S3 mengirim telemetri"}
          </p>
        </div>
      </div>

      {/* 4 Sub-score Breakdown */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {health.subScores.map((item) => (
          <div
            key={item.key}
            className="p-3 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900/60 space-y-1.5"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-700 dark:text-slate-200 truncate">
                {item.label}
              </span>
              <span
                className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold border shrink-0 ${getBadgeStyle(
                  item.status
                )}`}
              >
                {item.score !== null ? `${item.score}/100` : "N/A"}
              </span>
            </div>

            <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div
                className={`h-full rounded-full ${getBarColor(item.status)}`}
                style={{ width: `${item.score ?? 0}%` }}
              />
            </div>

            <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                {item.valueLabel}
              </span>
              <span>Target: {item.targetLabel}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
