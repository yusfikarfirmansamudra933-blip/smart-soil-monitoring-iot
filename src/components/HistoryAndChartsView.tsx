"use client";

/**
 * Komponen Utama: HistoryAndChartsView
 * Menampilkan filter rentang waktu & tanggal, ekspor CSV/PDF, 4 grafik interaktif Recharts,
 * serta tabel riwayat pengukuran lengkap dari PostgreSQL.
 */

import React, { useMemo, useState } from "react";
import {
  Calendar,
  FileSpreadsheet,
  FileText,
  Filter,
  History,
  RefreshCw,
} from "lucide-react";

import {
  SoilDeviceConfig,
  SoilTelemetryRecord,
  TimeRangeOption,
} from "@/lib/types";
import { HistoryChartsGrid } from "@/components/history/HistoryChartsGrid";
import { HistoryRecordsTable } from "@/components/history/HistoryRecordsTable";
import {
  exportTelemetryToCsv,
  exportTelemetryToPdf,
  METRIC_FILTER_TABS,
  MetricFilterKey,
  TIME_RANGES,
} from "@/components/history/historyExportUtils";

// ─── Props Interface ────────────────────────────────────────────────────────

interface HistoryViewProps {
  history: SoilTelemetryRecord[];
  selectedRange: TimeRangeOption;
  onSelectRange: (range: TimeRangeOption) => void;
  config: SoilDeviceConfig;
  latest?: SoilTelemetryRecord | null;
  onRefresh: () => void;
}

const PAGE_SIZE = 10;

// ─── Component ──────────────────────────────────────────────────────────────

export function HistoryAndChartsView({
  history,
  selectedRange,
  onSelectRange,
  config,
  latest,
  onRefresh,
}: HistoryViewProps) {
  const [startDate, setStartDate] = useState<string>("");
  const [endDate, setEndDate] = useState<string>("");
  const [activeMetric, setActiveMetric] = useState<MetricFilterKey>("all");
  const [page, setPage] = useState(1);

  // ─── Filtered & Memoized Datasets ─────────────────────────────────────────

  const filteredRecords = useMemo(() => {
    return history.filter((item) => {
      const t = new Date(item.ts).getTime();
      if (startDate) {
        const s = new Date(startDate).getTime();
        if (t < s) return false;
      }
      if (endDate) {
        const e = new Date(endDate).getTime() + 86399000;
        if (t > e) return false;
      }
      return true;
    });
  }, [history, startDate, endDate]);

  const chartData = useMemo(() => {
    return filteredRecords.map((item) => ({
      time: new Date(item.ts).toLocaleString("id-ID", {
        day: "2-digit",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      }),
      soil_ph: item.soil_ph,
      soil_moisture: config.dms_calibrated
        ? item.soil_moisture
        : item.soil_dms_raw,
      soil_dms_raw: item.soil_dms_raw,
      soil_temperature: item.soil_temperature,
      battery_voltage: item.battery_voltage,
    }));
  }, [filteredRecords, config.dms_calibrated]);

  const reversedTable = useMemo(
    () => [...filteredRecords].reverse(),
    [filteredRecords]
  );
  const totalPages = Math.max(1, Math.ceil(reversedTable.length / PAGE_SIZE));
  const pagedRows = reversedTable.slice(
    (page - 1) * PAGE_SIZE,
    page * PAGE_SIZE
  );

  // ─── Export Actions ───────────────────────────────────────────────────────

  const handleExportCSV = () => {
    exportTelemetryToCsv(reversedTable, selectedRange);
  };

  const handleExportPDF = () => {
    exportTelemetryToPdf(reversedTable, selectedRange, {
      config,
      latest: latest ?? reversedTable[0] ?? null,
    });
  };

  return (
    <div className="space-y-6">
      {/* Controls & Time Range Bar */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <History className="w-6 h-6 text-emerald-500" />
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                  Grafik Interaktif &amp; Riwayat Data Historis
                </h2>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Soil pH • Soil Moisture DMS • Soil Temperature • Battery Voltage
              </p>
            </div>
          </div>

          {/* Time Range Buttons: 1h, 6h, 24h, 7d, 30d */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1 border border-slate-200 dark:border-slate-700">
              {TIME_RANGES.map((r) => (
                <button
                  key={r.value}
                  type="button"
                  onClick={() => {
                    onSelectRange(r.value);
                    setPage(1);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                    selectedRange === r.value
                      ? "bg-emerald-600 text-white shadow-sm"
                      : "text-slate-600 dark:text-slate-300 hover:text-emerald-500"
                  }`}
                >
                  {r.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={onRefresh}
              className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-emerald-500 text-slate-600 dark:text-slate-300 transition"
              title="Muat Ulang Data"
            >
              <RefreshCw className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={handleExportCSV}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white transition shadow-sm"
            >
              <FileSpreadsheet className="w-4 h-4" />
              Export CSV
            </button>

            <button
              type="button"
              onClick={handleExportPDF}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 text-white dark:bg-slate-700 dark:hover:bg-slate-600 transition shadow-sm"
            >
              <FileText className="w-4 h-4" />
              Laporan Kesehatan PDF
            </button>
          </div>
        </div>

        {/* Date Filter & Metric Filter */}
        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <span className="inline-flex items-center gap-1.5 font-semibold text-slate-600 dark:text-slate-300">
              <Calendar className="w-4 h-4 text-emerald-500" />
              Filter Tanggal:
            </span>
            <input
              type="date"
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value);
                setPage(1);
              }}
              className="px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
            />
            <span className="text-slate-400">s/d</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => {
                setEndDate(e.target.value);
                setPage(1);
              }}
              className="px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
            />
            {(startDate || endDate) && (
              <button
                type="button"
                onClick={() => {
                  setStartDate("");
                  setEndDate("");
                }}
                className="text-xs text-rose-500 hover:underline font-semibold"
              >
                Reset Tanggal
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <Filter className="w-3.5 h-3.5 text-emerald-500 mr-1" />
            {METRIC_FILTER_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveMetric(tab.id)}
                className={`px-2.5 py-1 rounded-lg font-semibold transition ${
                  activeMetric === tab.id
                    ? "bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border border-emerald-500/40"
                    : "text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Interactive Charts Grid */}
      <HistoryChartsGrid
        chartData={chartData}
        activeMetric={activeMetric}
        selectedRange={selectedRange}
        config={config}
      />

      {/* History Data Table */}
      <HistoryRecordsTable
        totalCount={reversedTable.length}
        pagedRows={pagedRows}
        page={page}
        totalPages={totalPages}
        config={config}
        onPageChange={setPage}
        onExportCsv={handleExportCSV}
      />
    </div>
  );
}
