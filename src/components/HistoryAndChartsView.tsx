"use client";

/**
 * Komponen Utama: HistoryAndChartsView
 * Menampilkan filter rentang waktu & tanggal, ekspor CSV/PDF, 4 grafik interaktif Recharts,
 * serta tabel riwayat pengukuran lengkap dari PostgreSQL.
 */

import React, { useMemo, useState, useEffect } from "react";
import { Calendar, FileSpreadsheet, FileText, Filter, History, RefreshCw } from "lucide-react";

import { SoilDeviceConfig, SoilTelemetryRecord, TimeRangeOption } from "@/lib/types";
import { HistoryChartsGrid } from "@/components/history/HistoryChartsGrid";
import { HistoryRecordsTable } from "@/components/history/HistoryRecordsTable";
import {
  csvPage,
  exportTelemetryToCsv,
  exportTelemetryToPdf,
  METRIC_FILTER_TABS,
  MetricFilterKey,
  TIME_RANGES,
} from "@/components/history/historyExportUtils";

// ─── Props Interface ────────────────────────────────────────────────────────

interface HistoryViewProps {
  accessToken: string;
  selectedRange: TimeRangeOption;
  onSelectRange: (range: TimeRangeOption) => void;
  config: SoilDeviceConfig;
  latest?: SoilTelemetryRecord | null;
  onRefresh: () => void;
}

const PAGE_SIZE = 10;
const ONE_DAY_MS = 24 * 60 * 60 * 1000;

// ─── Component ──────────────────────────────────────────────────────────────

export function HistoryAndChartsView({
  accessToken,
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

  const [filteredRecords, setRecords] = useState<SoilTelemetryRecord[]>([]);
  const [pagedRows, setRows] = useState<SoilTelemetryRecord[]>([]);
  const [totalCount, setCount] = useState(0);
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(() => Date.now());
  const [exporting, setExporting] = useState(false);
  const deviceId = config.device_id;
  const query = useMemo(() => {
    const q = new URLSearchParams({ device_id: deviceId, range: selectedRange });
    let tz = config.timezone || "Asia/Jakarta";
    try {
      new Intl.DateTimeFormat("id-ID", { timeZone: tz });
    } catch {
      tz = "Asia/Jakarta";
    }
    const midnight = (date: string, extra: number) => {
      const stamp = Date.parse(date + "T00:00:00Z") + extra * ONE_DAY_MS;
      const parts = new Intl.DateTimeFormat("en-GB", {
        timeZone: tz,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hourCycle: "h23",
        hour: "2-digit",
        minute: "2-digit",
      }).formatToParts(stamp);
      const fields = Object.fromEntries(parts.map((p) => [p.type, Number(p.value)]));
      return (
        2 * stamp - Date.UTC(fields.year, fields.month - 1, fields.day, fields.hour, fields.minute)
      );
    };
    if (startDate) q.set("start", new Date(midnight(startDate, 0)).toISOString());
    if (endDate) q.set("end", new Date(midnight(endDate, 1) - 1).toISOString());
    else q.set("end", new Date(refresh).toISOString());
    return "/api/v1/telemetry/history?" + q;
  }, [deviceId, selectedRange, startDate, endDate, config.timezone, refresh]);
  useEffect(() => {
    const controller = new AbortController();
    setError("");
    setRows([]);
    setRecords([]);
    setCount(0);
    const load = async (params: string) => {
      const res = await fetch(query + params, {
        headers: { Authorization: "Bearer " + accessToken },
        signal: controller.signal,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || data.error);
      return data;
    };
    Promise.all([
      load("&mode=summary"),
      load("&limit=" + PAGE_SIZE + "&offset=" + (page - 1) * PAGE_SIZE),
    ])
      .then(([summary, raw]) => {
        if (!controller.signal.aborted) {
          setRecords(summary.records);
          setCount(summary.count);
          setRows(raw.records.reverse());
        }
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(e.message);
      });
    return () => controller.abort();
  }, [query, page, accessToken, refresh]);
  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
  const chartData = useMemo(() => {
    return filteredRecords.map((item) => ({
      time: new Date(item.ts).toLocaleString("id-ID", {
        day: "2-digit",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      }),
      soil_ph: item.soil_ph,
      soil_moisture: config.dms_calibrated ? item.soil_moisture : item.soil_dms_raw,
      soil_dms_raw: item.soil_dms_raw,
      soil_temperature: item.soil_temperature,
      battery_voltage: item.battery_voltage,
    }));
  }, [filteredRecords, config.dms_calibrated]);

  const handleExportCSV = async () => {
    if (exporting) return;
    setExporting(true);
    setError("");
    try {
      const parts: Blob[] = [];
      let offset = 0;
      while (offset < totalCount) {
        const res = await fetch(query + "&mode=export&limit=500&offset=" + offset, {
          headers: { Authorization: "Bearer " + accessToken },
        });
        if (!res.ok) throw new Error("Ekspor gagal. Coba lagi.");
        const { records } = await res.json();
        if (!records.length) throw new Error("Riwayat berubah. Segarkan lalu ulangi ekspor.");
        parts.push(new Blob([csvPage(records.reverse(), offset === 0)]));
        offset += records.length;
      }
      exportTelemetryToCsv(parts, selectedRange);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Ekspor gagal");
    } finally {
      setExporting(false);
    }
  };

  const handleExportPDF = () => {
    exportTelemetryToPdf([...filteredRecords].reverse(), selectedRange, {
      config,
      latest: latest ?? filteredRecords.at(-1) ?? null,
    });
  };

  return (
    <div className="space-y-6">
      {error && (
        <p role="alert" className="text-red-600">
          {error}
        </p>
      )}
      <p className="text-sm">
        {exporting
          ? "Menyiapkan CSV…"
          : totalCount +
            " sampel. Grafik dan PDF menampilkan rata-rata per interval. Tabel dan CSV berisi sampel asli."}
      </p>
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
                    setRefresh(Date.now());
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
              onClick={() => {
                onRefresh();
                setRefresh(Date.now());
              }}
              className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-emerald-500 text-slate-600 dark:text-slate-300 transition"
              title="Muat Ulang Data"
            >
              <RefreshCw className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={handleExportCSV}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold text-white transition shadow-sm ${"bg-emerald-600 hover:bg-emerald-500"}`}
            >
              <FileSpreadsheet className="w-4 h-4" />
              Export CSV
            </button>

            <button
              type="button"
              onClick={handleExportPDF}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold text-white transition shadow-sm ${"bg-slate-800 hover:bg-slate-700 dark:bg-slate-700 dark:hover:bg-slate-600"}`}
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
                  setPage(1);
                  setRefresh(Date.now());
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

      <HistoryChartsGrid
        chartData={chartData}
        activeMetric={activeMetric}
        selectedRange={selectedRange}
        config={config}
      />

      <HistoryRecordsTable
        totalCount={totalCount}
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
