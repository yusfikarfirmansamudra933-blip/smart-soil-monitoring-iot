"use client";

/**
 * Sub-komponen Diagnostik Hardware ESP32-S3 (9 Indikator Status Perangkat & Sensor)
 */

import React from "react";
import {
  Activity,
  CheckCircle2,
  Clock,
  Cpu,
  Radio,
  Server,
  Unplug,
} from "lucide-react";

import { SoilDeviceStatus } from "@/lib/types";

// ─── Helpers ────────────────────────────────────────────────────────────────

function formatUptime(sec: number): string {
  if (!sec || sec <= 0) return "0m (Offline)";
  const d = Math.floor(sec / 86400);
  const h = Math.floor((sec % 86400) / 3600);
  const m = Math.floor((sec % 3600) / 60);
  return `${d}h ${h}j ${m}m`;
}

function StatusPill({ state }: { state: string }) {
  const isOk = state === "online" || state === "connected";
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold ${
        isOk
          ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30"
          : state === "uncalibrated"
          ? "bg-indigo-500/15 text-indigo-500 border border-indigo-500/30"
          : "bg-rose-500/15 text-rose-500 border border-rose-500/30"
      }`}
    >
      {isOk ? (
        <CheckCircle2 className="w-3.5 h-3.5" />
      ) : (
        <Unplug className="w-3.5 h-3.5" />
      )}
      {state === "not_connected"
        ? "Sensor Not Connected"
        : state.toUpperCase()}
    </span>
  );
}

// ─── Component ──────────────────────────────────────────────────────────────

interface HardwareDiagnosticsGridProps {
  deviceStatus: SoilDeviceStatus;
}

export function HardwareDiagnosticsGrid({
  deviceStatus,
}: HardwareDiagnosticsGridProps) {
  return (
    <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <Cpu className="w-6 h-6 text-emerald-500" />
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              Device Management &amp; Diagnostik Hardware ESP32
            </h2>
            <p className="text-xs text-slate-500">
              Status real-time mikrokontroler ESP32-S3 N16R8, ketiga sensor
              tanah modular, 2× INA226, dan modem 4G LTE
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
        <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex items-center justify-between">
          <div>
            <span className="text-slate-500 block">1. Device ID</span>
            <span className="font-mono font-bold text-sm text-slate-900 dark:text-white">
              {deviceStatus.device_id}
            </span>
          </div>
          <Server className="w-5 h-5 text-emerald-500" />
        </div>

        <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex items-center justify-between">
          <div>
            <span className="text-slate-500 block">2. Firmware Version</span>
            <span className="font-mono font-bold text-sm text-slate-900 dark:text-white">
              {deviceStatus.firmware_version}
            </span>
          </div>
          <Cpu className="w-5 h-5 text-emerald-500" />
        </div>

        <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex items-center justify-between">
          <div>
            <span className="text-slate-500 block mb-1">3. Status ESP32</span>
            <StatusPill state={deviceStatus.esp32_status} />
          </div>
          <Activity className="w-5 h-5 text-emerald-500" />
        </div>

        <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex items-center justify-between">
          <div>
            <span className="text-slate-500 block mb-1">
              4. Status Sensor pH Tanah
            </span>
            <StatusPill state={deviceStatus.sensor_ph_status} />
          </div>
        </div>

        <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex items-center justify-between">
          <div>
            <span className="text-slate-500 block mb-1">
              5. Status Sensor DMS
            </span>
            <StatusPill state={deviceStatus.sensor_dms_status} />
          </div>
        </div>

        <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex items-center justify-between">
          <div>
            <span className="text-slate-500 block mb-1">
              6. Status DS18B20 Waterproof
            </span>
            <StatusPill state={deviceStatus.sensor_temp_status} />
          </div>
        </div>

        <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex items-center justify-between">
          <div>
            <span className="text-slate-500 block mb-1">
              7. Status Modem 4G LTE
            </span>
            <StatusPill state={deviceStatus.modem_status} />
          </div>
          <Radio className="w-5 h-5 text-emerald-500" />
        </div>

        <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex items-center justify-between">
          <div>
            <span className="text-slate-500 block">8. Last Seen</span>
            <span className="font-mono font-bold text-slate-900 dark:text-white">
              {deviceStatus.last_seen
                ? new Date(deviceStatus.last_seen).toLocaleString("id-ID")
                : "Belum Pernah Terhubung"}
            </span>
          </div>
          <Clock className="w-5 h-5 text-emerald-500" />
        </div>

        <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex items-center justify-between">
          <div>
            <span className="text-slate-500 block">9. Uptime Sistem</span>
            <span className="font-mono font-bold text-sm text-slate-900 dark:text-white">
              {formatUptime(deviceStatus.uptime_seconds)}
            </span>
          </div>
          <Clock className="w-5 h-5 text-emerald-500" />
        </div>
      </div>
    </div>
  );
}
