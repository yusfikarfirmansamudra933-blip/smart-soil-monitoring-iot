"use client";

/**
 * Sub-komponen Header Ringkasan Target Tanaman & Pembacaan Sensor Live
 * Digunakan pada halaman Asisten AI & Dokter Daun.
 */

import React from "react";
import {
  Droplets,
  FlaskConical,
  Sparkles,
  Thermometer,
  Volume2,
  VolumeX,
} from "lucide-react";

import { SoilDeviceConfig } from "@/lib/types";

// ─── Props Interface ────────────────────────────────────────────────────────

interface CropTargetSummaryHeaderProps {
  activeCropLabel: string;
  config: SoilDeviceConfig;
  autoSpeak: boolean;
  onToggleAutoSpeak: () => void;
  livePh: number | null;
  liveMoist: number | null;
  liveTemp: number | null;
}

// ─── Component ──────────────────────────────────────────────────────────────

export function CropTargetSummaryHeader({
  activeCropLabel,
  config,
  autoSpeak,
  onToggleAutoSpeak,
  livePh,
  liveMoist,
  liveTemp,
}: CropTargetSummaryHeaderProps) {
  return (
    <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-emerald-500/15 text-emerald-500 border border-emerald-500/20">
            <Sparkles className="w-6 h-6" />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              Asisten AI &amp; Dokter Daun
            </h2>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
              Tanaman: {activeCropLabel}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={onToggleAutoSpeak}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
            autoSpeak
              ? "bg-emerald-600 text-white border-emerald-500"
              : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700"
          }`}
        >
          {autoSpeak ? (
            <Volume2 className="w-4 h-4" />
          ) : (
            <VolumeX className="w-4 h-4" />
          )}
          {autoSpeak ? "Suara AI: ON" : "Suara AI: OFF"}
        </button>
      </div>

      {/* 3 Target Ideal vs Live Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 flex items-center justify-between">
          <div>
            <span className="text-[11px] text-slate-500 block">
              Target pH Ideal
            </span>
            <span className="text-lg font-extrabold text-slate-900 dark:text-white">
              {config.ph_min_alarm.toFixed(1)} –{" "}
              {config.ph_max_alarm.toFixed(1)}
            </span>
            <span className="text-[11px] text-emerald-500 block font-semibold">
              Live:{" "}
              {livePh !== null ? `${livePh.toFixed(2)} pH` : "Not Connected"}
            </span>
          </div>
          <FlaskConical className="w-5 h-5 text-emerald-500" />
        </div>

        <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 flex items-center justify-between">
          <div>
            <span className="text-[11px] text-slate-500 block">
              Target Soil Moisture
            </span>
            <span className="text-lg font-extrabold text-slate-900 dark:text-white">
              {config.moisture_min_alarm}% – {config.moisture_max_alarm}%
            </span>
            <span className="text-[11px] text-emerald-500 block font-semibold">
              Live:{" "}
              {liveMoist !== null
                ? `${liveMoist.toFixed(1)}%`
                : "Not Connected"}
            </span>
          </div>
          <Droplets className="w-5 h-5 text-sky-500" />
        </div>

        <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 flex items-center justify-between">
          <div>
            <span className="text-[11px] text-slate-500 block">
              Target Suhu Tanah
            </span>
            <span className="text-lg font-extrabold text-slate-900 dark:text-white">
              {config.temp_min_alarm}°C – {config.temp_max_alarm}°C
            </span>
            <span className="text-[11px] text-emerald-500 block font-semibold">
              Live:{" "}
              {liveTemp !== null
                ? `${liveTemp.toFixed(1)} °C`
                : "Not Connected"}
            </span>
          </div>
          <Thermometer className="w-5 h-5 text-amber-500" />
        </div>
      </div>
    </div>
  );
}
