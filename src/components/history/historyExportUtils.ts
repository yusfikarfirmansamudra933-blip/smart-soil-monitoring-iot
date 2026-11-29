/**
 * Utilitas Filter & Ekspor Laporan Riwayat Telemetri (CSV & Print/PDF)
 * Dilengkapi proteksi CSV formula injection dan HTML entity escaping.
 */

import { SoilTelemetryRecord, TimeRangeOption } from "@/lib/types";

// ─── Types & Constants ──────────────────────────────────────────────────────

export type MetricFilterKey = "all" | "ph" | "moisture" | "temp" | "battery";

export interface HistoryChartPoint {
  time: string;
  soil_ph: number | null;
  soil_moisture: number | null;
  soil_dms_raw: number | null;
  soil_temperature: number | null;
  battery_voltage: number | null;
}

export const TIME_RANGES: { value: TimeRangeOption; label: string }[] = [
  { value: "1h", label: "1 Jam" },
  { value: "6h", label: "6 Jam" },
  { value: "24h", label: "24 Jam" },
  { value: "7d", label: "7 Hari" },
  { value: "30d", label: "30 Hari" },
];

export const METRIC_FILTER_TABS: { id: MetricFilterKey; label: string }[] = [
  { id: "all", label: "Semua Grafik (4)" },
  { id: "ph", label: "Soil pH" },
  { id: "moisture", label: "Soil Moisture DMS" },
  { id: "temp", label: "Soil Temperature" },
  { id: "battery", label: "Battery Voltage" },
];

// ─── Sanitization Helpers ───────────────────────────────────────────────────

function sanitizeCsvCell(val: unknown): string {
  const str = String(val ?? "");
  if (/^[=+\-@\t\r]/.test(str)) {
    return `'${str}`;
  }
  return str.includes(",") ? `"${str.replace(/"/g, '""')}"` : str;
}

function escapeHtml(val: unknown): string {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// ─── Export Handlers ────────────────────────────────────────────────────────

export function exportTelemetryToCsv(
  records: SoilTelemetryRecord[],
  selectedRange: TimeRangeOption
): void {
  const headers = [
    "Timestamp",
    "Device ID",
    "Mode",
    "Soil pH",
    "Soil Moisture (%)",
    "Soil DMS Raw",
    "Soil Temperature (C)",
    "Battery Voltage (V)",
    "Status Sensor pH",
    "Status Sensor DMS",
    "Status Sensor Temp",
  ];

  const rows = records.map((r) => [
    sanitizeCsvCell(r.ts),
    sanitizeCsvCell(r.device_id),
    "HARDWARE",
    r.soil_ph ?? "",
    r.soil_moisture ?? "",
    r.soil_dms_raw ?? "",
    r.soil_temperature ?? "",
    r.battery_voltage ?? "",
    sanitizeCsvCell(r.sensor_status?.ph ?? ""),
    sanitizeCsvCell(r.sensor_status?.dms ?? ""),
    sanitizeCsvCell(r.sensor_status?.temperature ?? ""),
  ]);

  const csvContent =
    "data:text/csv;charset=utf-8," +
    [headers.join(","), ...rows.map((e) => e.join(","))].join("\n");

  const encodedUri = encodeURI(csvContent);
  const link = document.createElement("a");
  link.setAttribute("href", encodedUri);
  link.setAttribute(
    "download",
    `smart-soil-telemetry-LIVE-${selectedRange}.csv`
  );
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export function exportTelemetryToPdf(
  records: SoilTelemetryRecord[],
  selectedRange: TimeRangeOption
): void {
  const printWin = window.open("", "_blank", "width=960,height=720");
  if (!printWin) {
    window.print();
    return;
  }

  const rowsHtml = records
    .slice(0, 50)
    .map(
      (r) => `
        <tr>
          <td>${escapeHtml(new Date(r.ts).toLocaleString("id-ID"))}</td>
          <td>${escapeHtml(r.device_id)}</td>
          <td>${r.soil_ph !== null ? r.soil_ph.toFixed(2) : "Not Connected"}</td>
          <td>${
            r.soil_moisture !== null
              ? r.soil_moisture.toFixed(1) + "%"
              : r.soil_dms_raw !== null
              ? "Raw: " + escapeHtml(r.soil_dms_raw)
              : "Not Connected"
          }</td>
          <td>${
            r.soil_temperature !== null
              ? r.soil_temperature.toFixed(1) + " °C"
              : "Not Connected"
          }</td>
          <td>${
            r.battery_voltage !== null
              ? r.battery_voltage.toFixed(2) + " V"
              : "Not Available"
          }</td>
        </tr>`
    )
    .join("");

  printWin.document.write(`
    <!DOCTYPE html>
    <html>
      <head>
        <title>Laporan Riwayat Smart Soil Monitoring IoT</title>
        <style>
          body { font-family: Arial, sans-serif; color: #0f172a; padding: 24px; }
          h1 { color: #1f66e0; margin-bottom: 4px; }
          p { color: #475569; font-size: 13px; margin-top: 0; }
          table { width: 100%; border-collapse: collapse; margin-top: 16px; font-size: 12px; }
          th, td { border: 1px solid #cbd5e1; padding: 8px 10px; text-align: left; }
          th { background-color: #f1f5f9; font-weight: bold; }
          .badge { display: inline-block; padding: 2px 8px; background: #fef3c7; color: #b45309; border-radius: 4px; font-weight: bold; }
        </style>
      </head>
      <body>
        <h1>Smart Soil Monitoring IoT — Laporan Riwayat Pengukuran</h1>
        <p>Rentang Waktu: ${selectedRange.toUpperCase()} | Mode Data: <span class="badge">LIVE HARDWARE</span> | Dicetak: ${new Date().toLocaleString("id-ID")}</p>
        <table>
          <thead>
            <tr>
              <th>Waktu Pengukuran</th>
              <th>Device ID</th>
              <th>Soil pH</th>
              <th>Soil Moisture (DMS)</th>
              <th>Soil Temperature</th>
              <th>Battery Voltage</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml}
          </tbody>
        </table>
        <script>
          window.onload = function() { window.print(); };
        </script>
      </body>
    </html>
  `);
  printWin.document.close();
}
