"use client";

/**
 * Komponen: CropCalendarHstCard
 * Menampilkan penghitung umur tanaman HST (Hari Setelah Tanam), fase pertumbuhan,
 * serta pengingat jadwal pemupukan/dolomit yang tersimpan ke Supabase.
 */

import React, { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock,
  Sprout,
} from "lucide-react";

import { computeCropHstSchedule } from "@/lib/soil-health-and-hst";
import {
  SoilDeviceConfig,
  SoilDeviceStatus,
  SoilTelemetryRecord,
} from "@/lib/types";

interface CropCalendarHstCardProps {
  config: SoilDeviceConfig;
  latest: SoilTelemetryRecord | null;
  deviceStatus: SoilDeviceStatus;
  onSavePlantingDate: (plantingDate: string | null) => Promise<void> | void;
}

export function CropCalendarHstCard({
  config,
  latest,
  deviceStatus,
  onSavePlantingDate,
}: CropCalendarHstCardProps) {
  const [dateInput, setDateInput] = useState<string>(
    config.planting_date || ""
  );
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setDateInput(config.planting_date || "");
  }, [config.planting_date]);

  const hst = useMemo(
    () =>
      computeCropHstSchedule({
        plantingDate: config.planting_date,
        activeCrop: config.active_crop,
        latestPh: latest?.soil_ph ?? null,
        phMinAlarm: config.ph_min_alarm,
        esp32Online: deviceStatus.esp32_status === "online",
      }),
    [
      config.planting_date,
      config.active_crop,
      config.ph_min_alarm,
      latest?.soil_ph,
      deviceStatus.esp32_status,
    ]
  );

  const handleApplyDate = async (newDate: string | null) => {
    setSaving(true);
    try {
      await onSavePlantingDate(newDate);
    } finally {
      setSaving(false);
    }
  };

  const todayIso = new Date().toISOString().slice(0, 10);

  return (
    <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
      {/* Header + Date Selector */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-xl bg-emerald-500/15 text-emerald-500">
            <CalendarDays className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-bold text-sm text-slate-900 dark:text-white">
              Kalender Tanam (HST) &amp; Pengingat Pupuk
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {hst.cropName} • Estimasi Siklus Panen ~{hst.estimatedHarvestHst}{" "}
              HST
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            max={todayIso}
            value={dateInput}
            onChange={(e) => setDateInput(e.target.value)}
            className="px-2.5 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-medium"
            aria-label="Tanggal Mulai Tanam"
          />
          <button
            type="button"
            disabled={saving || !dateInput}
            onClick={() => handleApplyDate(dateInput || null)}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white transition"
          >
            <Check className="w-3.5 h-3.5" />
            {saving ? "Menyimpan..." : "Simpan Tanam"}
          </button>
        </div>
      </div>

      {/* HST Banner */}
      {!hst.configured ? (
        <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-dashed border-slate-300 dark:border-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <p className="text-xs font-bold text-slate-800 dark:text-slate-200">
              Tanggal Mulai Tanam Belum Diatur
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {hst.phaseDescription}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setDateInput(todayIso);
              handleApplyDate(todayIso);
            }}
            className="px-3 py-1.5 rounded-xl text-xs font-bold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/25 shrink-0 transition"
          >
            Set Tanam Hari Ini (1 HST)
          </button>
        </div>
      ) : (
        <>
          <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-baseline gap-2">
                <span className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400">
                  {hst.hstDays} HST
                </span>
                <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  • {hst.phaseBadge}
                </span>
              </div>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border border-emerald-500/30">
                {hst.daysToHarvest && hst.daysToHarvest > 0
                  ? `Estimasi Panen ${hst.daysToHarvest} Hari Lagi`
                  : "Memasuki Periode Panen"}
              </span>
            </div>

            <div className="w-full h-2 rounded-full bg-white/80 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full rounded-full bg-emerald-500"
                style={{ width: `${hst.progressPct}%` }}
              />
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-300">
              {hst.phaseDescription}
            </p>
          </div>

          {/* Next Fertilizer Reminder */}
          {hst.nextSchedule && (
            <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-start gap-3">
              <Sprout className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
              <div className="text-xs space-y-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-extrabold text-slate-900 dark:text-white">
                    Jadwal Pupuk Terdekat: {hst.nextSchedule.title}
                  </span>
                  <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-500/20 text-amber-700 dark:text-amber-300">
                    {hst.nextSchedule.dueLabel}
                  </span>
                </div>
                <p className="text-slate-600 dark:text-slate-300">
                  <strong>Takaran Anjuran:</strong> {hst.nextSchedule.dosage}
                </p>
              </div>
            </div>
          )}

          {/* Live Acidic pH Alert inside Fertilizer Schedule */}
          {hst.livePhWarning && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 flex items-start gap-2.5 text-xs text-rose-700 dark:text-rose-300">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-500" />
              <span>{hst.livePhWarning}</span>
            </div>
          )}

          {/* Milestone Timeline */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {hst.milestones.map((m) => (
              <div
                key={m.id}
                className={`p-2.5 rounded-xl border text-xs flex items-start gap-2.5 ${
                  m.state === "current"
                    ? "border-emerald-500/50 bg-emerald-500/5"
                    : m.state === "completed"
                      ? "border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/30 opacity-80"
                      : "border-slate-200 dark:border-slate-800"
                }`}
              >
                {m.state === "completed" ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                ) : (
                  <Clock
                    className={`w-4 h-4 shrink-0 mt-0.5 ${
                      m.state === "current"
                        ? "text-emerald-500"
                        : "text-slate-400"
                    }`}
                  />
                )}
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="font-extrabold text-[10px] px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                      {m.hstRangeLabel}
                    </span>
                    <span className="font-bold text-slate-800 dark:text-slate-200 truncate">
                      {m.title}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-2">
                    {m.dosage}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
