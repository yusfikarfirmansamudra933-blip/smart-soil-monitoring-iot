"use client";

/**
 * Sub-komponen Grid 4 Grafik Interaktif Riwayat Pengukuran (Recharts LineChart)
 * Menampilkan Soil pH, Soil Moisture DMS, Soil Temperature DS18B20, dan Battery Voltage.
 */

import React from "react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { SoilDeviceConfig, TimeRangeOption } from "@/lib/types";
import {
  HistoryChartPoint,
  MetricFilterKey,
} from "@/components/history/historyExportUtils";

// ─── Props Interface ────────────────────────────────────────────────────────

interface HistoryChartsGridProps {
  chartData: HistoryChartPoint[];
  activeMetric: MetricFilterKey;
  selectedRange: TimeRangeOption;
  config: SoilDeviceConfig;
}

const TOOLTIP_STYLE = {
  backgroundColor: "#202c3d",
  borderColor: "#3a4a61",
  color: "#f8fafc",
  borderRadius: "8px",
};

// ─── Component ──────────────────────────────────────────────────────────────

export function HistoryChartsGrid({
  chartData,
  activeMetric,
  selectedRange,
  config,
}: HistoryChartsGridProps) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      {/* 1. Soil pH Chart */}
      {(activeMetric === "all" || activeMetric === "ph") && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-sm text-slate-900 dark:text-white">
              1. Grafik Perubahan Soil pH ({selectedRange})
            </h3>
            <span className="text-xs text-emerald-500 font-semibold">
              Rentang Normal: {config.ph_min_alarm} – {config.ph_max_alarm} pH
            </span>
          </div>
          <div className="h-64 w-full">
            {chartData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData}>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="#3a4a61"
                    opacity={0.2}
                  />
                  <XAxis
                    dataKey="time"
                    tick={{ fontSize: 10 }}
                    stroke="#62758f"
                  />
                  <YAxis
                    domain={[4, 9]}
                    tick={{ fontSize: 11 }}
                    stroke="#62758f"
                  />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Legend />
                  <Line
                    type="monotone"
                    dataKey="soil_ph"
                    name="Soil pH"
                    stroke="#3383f5"
                    strokeWidth={2}
                    dot={false}
                    isAnimationActive={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-slate-500">
                Tidak ada data historis pada rentang ini.
              </div>
            )}
          </div>
        </div>
      )}

      {/* 2. Soil Moisture DMS Chart */}
      {(activeMetric === "all" || activeMetric === "moisture") && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-sm text-slate-900 dark:text-white">
              2. Grafik Perubahan Soil Moisture DMS ({selectedRange})
            </h3>
            <span className="text-xs text-emerald-500 font-semibold">
              {config.dms_calibrated
                ? "Terukur dalam % Kelembapan"
                : "Nilai Mentah (Raw DMS)"}
            </span>
          </div>
          <div className="h-64 w-full">
            {chartData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData}>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="#3a4a61"
                    opacity={0.2}
                  />
                  <XAxis
                    dataKey="time"
                    tick={{ fontSize: 10 }}
                    stroke="#62758f"
                  />
                  <YAxis tick={{ fontSize: 11 }} stroke="#62758f" />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Legend />
                  <Line
                    type="monotone"
                    dataKey="soil_moisture"
                    name={
                      config.dms_calibrated
                        ? "Soil Moisture DMS (%)"
                        : "Soil DMS (Raw)"
                    }
                    stroke="#1f66e0"
                    strokeWidth={2}
                    dot={false}
                    isAnimationActive={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-slate-500">
                Tidak ada data historis pada rentang ini.
              </div>
            )}
          </div>
        </div>
      )}

      {/* 3. Soil Temperature DS18B20 Chart */}
      {(activeMetric === "all" || activeMetric === "temp") && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-sm text-slate-900 dark:text-white">
              3. Grafik Perubahan Soil Temperature DS18B20 ({selectedRange})
            </h3>
            <span className="text-xs text-emerald-500 font-semibold">
              Satuan: °C
            </span>
          </div>
          <div className="h-64 w-full">
            {chartData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData}>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="#3a4a61"
                    opacity={0.2}
                  />
                  <XAxis
                    dataKey="time"
                    tick={{ fontSize: 10 }}
                    stroke="#62758f"
                  />
                  <YAxis
                    domain={[15, 40]}
                    tick={{ fontSize: 11 }}
                    stroke="#62758f"
                  />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Legend />
                  <Line
                    type="monotone"
                    dataKey="soil_temperature"
                    name="Soil Temperature (°C)"
                    stroke="#59a2fb"
                    strokeWidth={2}
                    dot={false}
                    isAnimationActive={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-slate-500">
                Tidak ada data historis pada rentang ini.
              </div>
            )}
          </div>
        </div>
      )}

      {/* 4. Battery Voltage Chart */}
      {(activeMetric === "all" || activeMetric === "battery") && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-sm text-slate-900 dark:text-white">
              4. Grafik Perubahan Battery Voltage 12V ({selectedRange})
            </h3>
            <span className="text-xs text-emerald-500 font-semibold">
              Baterai 12V 7Ah
            </span>
          </div>
          <div className="h-64 w-full">
            {chartData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData}>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="#3a4a61"
                    opacity={0.2}
                  />
                  <XAxis
                    dataKey="time"
                    tick={{ fontSize: 10 }}
                    stroke="#62758f"
                  />
                  <YAxis
                    domain={[10.5, 14.5]}
                    tick={{ fontSize: 11 }}
                    stroke="#62758f"
                  />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Legend />
                  <Line
                    type="monotone"
                    dataKey="battery_voltage"
                    name="Battery Voltage (V)"
                    stroke="#3383f5"
                    strokeWidth={2}
                    dot={false}
                    isAnimationActive={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-slate-500">
                Tidak ada data historis pada rentang ini.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
