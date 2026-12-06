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
  Lock,
  RefreshCw,
} from "lucide-react";

import {
  SoilDeviceConfig,
  SoilTelemetryRecord,
  TimeRangeOption,
} from "@/lib/types";
import { HistoryChartsGrid } from "@/components/history/HistoryChartsGrid";
import { HistoryRecordsTable } from "@/components/history/HistoryRecordsTable";
import { ProSubscriptionGate } from "@/components/commercial/ProSubscriptionGate";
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
  isProActive?: boolean;
  userEmail?: string | null;
  proExpiresAt?: string | null;
}

const PAGE_SIZE = 10;
const ONE_DAY_MS = 24 * 60 * 60 * 1000;

// ─── Component ──────────────────────────────────────────────────────────────

export function HistoryAndChartsView({
  history,
  selectedRange,
  onSelectRange,
  config,
  latest,
  onRefresh,
  isProActive = true,
  userEmail = null,
  proExpiresAt = null,
}: HistoryViewProps) {
  const [startDate, setStartDate] = useState<string>("");
  const [endDate, setEndDate] = useState<string>("");
  const [activeMetric, setActiveMetric] = useState<MetricFilterKey>("all");
  const [page, setPage] = useState(1);
  const [showPdfGate, setShowPdfGate] = useState(false);

  const isExceeding24h = useMemo(() => {
    if (selectedRange === "7d" || selectedRange === "30d") return true;
    if (startDate) {
      const startMs = Date.parse(startDate);
      if (!Number.isNaN(startMs)) {
        const endMs = endDate ? Date.parse(endDate) + 86399000 : Date.now();
        if (
          !Number.isNaN(endMs) &&
          (endMs - startMs > ONE_DAY_MS || Date.now() - startMs > ONE_DAY_MS)
        ) {
          return true;
        }
      }
    }
    return false;
  }, [selectedRange, startDate, endDate]);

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
    if (isProActive === false) {
      setShowPdfGate((prev) => !prev);
      return;
    }
    exportTelemetryToCsv(reversedTable, selectedRange);
  };

  const handleExportPDF = () => {
    if (isProActive === false) {
      setShowPdfGate((prev) => !prev);
      return;
    }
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
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold text-white transition shadow-sm ${
                isProActive === false
                  ? "bg-amber-600 hover:bg-amber-500"
                  : "bg-emerald-600 hover:bg-emerald-500"
              }`}
            >
              {isProActive === false ? (
                <Lock className="w-4 h-4" />
              ) : (
                <FileSpreadsheet className="w-4 h-4" />
              )}
              Export CSV
            </button>

            <button
              type="button"
              onClick={handleExportPDF}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold text-white transition shadow-sm ${
                isProActive === false
                  ? "bg-amber-600 hover:bg-amber-500"
                  : "bg-slate-800 hover:bg-slate-700 dark:bg-slate-700 dark:hover:bg-slate-600"
              }`}
            >
              {isProActive === false ? (
                <Lock className="w-4 h-4" />
              ) : (
                <FileText className="w-4 h-4" />
              )}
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

      {/* Pro Gate Panel for CSV & PDF Export */}
      {isProActive === false && showPdfGate && (
        <ProSubscriptionGate
          isProActive={false}
          featureName="Ekspor CSV & Cetak Laporan Kesehatan PDF"
          featureDescription="Ekspor data telemetri ke spreadsheet CSV dan Laporan Kesehatan Lahan PDF siap cetak (statistik min/rata-rata/maks, evaluasi pH, dan log telemetri) tersedia pada Paket Pro."
          deviceId={config.device_id}
          userEmail={userEmail}
          proExpiresAt={proExpiresAt}
          variant="card"
        >
          <span />
        </ProSubscriptionGate>
      )}

      {/* Interactive Charts Grid & History Data Table (Gated if > 24h on Basic Plan) */}
      <ProSubscriptionGate
        isProActive={isProActive !== false || !isExceeding24h}
        featureName="Riwayat Grafik & Data > 24 Jam"
        featureDescription="Riwayat telemetri 7 hari hingga 30 hari serta rentang tanggal lebih dari 24 jam tersedia pada Paket Pro. Data & grafik 1h / 6h / 24h tetap dapat diakses gratis."
        deviceId={config.device_id}
        userEmail={userEmail}
        proExpiresAt={proExpiresAt}
        variant="card"
      >
        <HistoryChartsGrid
          chartData={chartData}
          activeMetric={activeMetric}
          selectedRange={selectedRange}
          config={config}
        />

        <HistoryRecordsTable
          totalCount={reversedTable.length}
          pagedRows={pagedRows}
          page={page}
          totalPages={totalPages}
          config={config}
          onPageChange={setPage}
          onExportCsv={handleExportCSV}
        />
      </ProSubscriptionGate>
    </div>
  );
}
