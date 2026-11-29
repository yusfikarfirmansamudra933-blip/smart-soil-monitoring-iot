"use client";

/**
 * Sub-komponen Tabel Riwayat Pengukuran Lengkap dengan Paginasi & Unduh CSV
 */

import React from "react";
import { Download } from "lucide-react";

import { SoilDeviceConfig, SoilTelemetryRecord } from "@/lib/types";

// ─── Props Interface ────────────────────────────────────────────────────────

interface HistoryRecordsTableProps {
  totalCount: number;
  pagedRows: SoilTelemetryRecord[];
  page: number;
  totalPages: number;
  config: SoilDeviceConfig;
  onPageChange: (nextPage: number) => void;
  onExportCsv: () => void;
}

// ─── Component ──────────────────────────────────────────────────────────────

export function HistoryRecordsTable({
  totalCount,
  pagedRows,
  page,
  totalPages,
  config,
  onPageChange,
  onExportCsv,
}: HistoryRecordsTableProps) {
  return (
    <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="font-bold text-base text-slate-900 dark:text-white">
            Tabel Riwayat Pengukuran Lengkap ({totalCount} Baris)
          </h3>
          <p className="text-xs text-slate-500">
            Menampilkan data Perangkat Keras Nyata dari PostgreSQL
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <button
            type="button"
            onClick={onExportCsv}
            className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-semibold hover:underline"
          >
            <Download className="w-3.5 h-3.5" />
            Unduh CSV
          </button>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 uppercase tracking-wider text-[11px]">
              <th className="py-3 pr-3">Waktu</th>
              <th className="py-3 px-3">Device ID</th>
              <th className="py-3 px-3">Soil pH</th>
              <th className="py-3 px-3">Soil Moisture (DMS)</th>
              <th className="py-3 px-3">DMS Raw</th>
              <th className="py-3 px-3">Soil Temp (°C)</th>
              <th className="py-3 px-3">Battery (V)</th>
              <th className="py-3 pl-3">Status Sensor</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {pagedRows.length > 0 ? (
              pagedRows.map((row, idx) => (
                <tr
                  key={row.id || idx}
                  className="hover:bg-slate-50 dark:hover:bg-slate-800/40"
                >
                  <td className="py-3 pr-3 font-mono text-slate-600 dark:text-slate-300">
                    {new Date(row.ts).toLocaleString("id-ID")}
                  </td>
                  <td className="py-3 px-3">
                    <span className="font-semibold">{row.device_id}</span>
                  </td>
                  <td className="py-3 px-3 font-bold">
                    {row.soil_ph !== null
                      ? row.soil_ph.toFixed(2)
                      : "Sensor Not Connected"}
                  </td>
                  <td className="py-3 px-3 font-bold text-emerald-600 dark:text-emerald-400">
                    {config.dms_calibrated && row.soil_moisture !== null
                      ? `${row.soil_moisture.toFixed(1)}%`
                      : "Uncalibrated (Raw)"}
                  </td>
                  <td className="py-3 px-3 font-mono">
                    {row.soil_dms_raw !== null
                      ? row.soil_dms_raw
                      : "Not Connected"}
                  </td>
                  <td className="py-3 px-3 font-bold">
                    {row.soil_temperature !== null
                      ? `${row.soil_temperature.toFixed(1)} °C`
                      : "Sensor Not Connected"}
                  </td>
                  <td className="py-3 px-3 font-bold">
                    {row.battery_voltage !== null
                      ? `${row.battery_voltage.toFixed(2)} V`
                      : "Not Available"}
                  </td>
                  <td className="py-3 pl-3">
                    <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                      pH:{row.sensor_status?.ph} | DMS:
                      {row.sensor_status?.dms} | T:
                      {row.sensor_status?.temperature}
                    </span>
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={8} className="py-8 text-center text-slate-500">
                  Belum ada data historis pada periode waktu yang dipilih.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      <div className="flex items-center justify-between pt-2 text-xs text-slate-500">
        <span>
          Halaman {page} dari {totalPages}
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => onPageChange(Math.max(1, page - 1))}
            className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40"
          >
            Sebelumnya
          </button>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => onPageChange(Math.min(totalPages, page + 1))}
            className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40"
          >
            Berikutnya
          </button>
        </div>
      </div>
    </div>
  );
}
