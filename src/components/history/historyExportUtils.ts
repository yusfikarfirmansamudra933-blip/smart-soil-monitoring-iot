/**
 * Utilitas Filter & Ekspor Laporan Riwayat Telemetri & Kesehatan Lahan (CSV & A4 Print/PDF)
 * Dilengkapi proteksi CSV formula injection, HTML entity escaping, statistik min/rata-rata/maks,
 * evaluasi Skor Kesehatan Lahan (0–100), serta ringkasan Kalender Tanam (HST).
 */

import { DEFAULT_CONFIG } from "@/lib/default-config";
import { computeCropHstSchedule, computeSoilHealthScore } from "@/lib/soil-health-and-hst";
import {
  SoilDeviceConfig,
  SoilDeviceStatus,
  SoilTelemetryRecord,
  TimeRangeOption,
} from "@/lib/types";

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

export interface PdfReportContext {
  config?: SoilDeviceConfig;
  deviceStatus?: SoilDeviceStatus;
  latest?: SoilTelemetryRecord | null;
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

// ─── Sanitization & Math Helpers ────────────────────────────────────────────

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

function summarizeNumericSeries(
  values: (number | null | undefined)[],
  decimals = 2,
  unit = ""
): { min: string; avg: string; max: string; avgNum: number | null } {
  const valid = values.filter((v): v is number => typeof v === "number" && !Number.isNaN(v));
  if (valid.length === 0) {
    return { min: "N/A", avg: "N/A", max: "N/A", avgNum: null };
  }
  const minVal = Math.min(...valid);
  const maxVal = Math.max(...valid);
  const avgVal = valid.reduce((a, b) => a + b, 0) / valid.length;
  const suffix = unit ? ` ${unit}` : "";
  return {
    min: `${minVal.toFixed(decimals)}${suffix}`,
    avg: `${avgVal.toFixed(decimals)}${suffix}`,
    max: `${maxVal.toFixed(decimals)}${suffix}`,
    avgNum: avgVal,
  };
}

// ─── Export Handlers ────────────────────────────────────────────────────────

export function csvPage(records: SoilTelemetryRecord[], first: boolean) {
  const headers = [
    "Timestamp",
    "Device ID",
    "Mode",
    "Soil pH",
    "Soil Moisture (%)",
    "Soil DMS Raw",
    "Soil Temperature (C)",
    "Battery Voltage (V)",
    "Solar Voltage (V)",
    "Solar Power (W)",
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
    r.solar_voltage ?? "",
    r.solar_power ?? "",
    sanitizeCsvCell(r.sensor_status?.ph ?? ""),
    sanitizeCsvCell(r.sensor_status?.dms ?? ""),
    sanitizeCsvCell(r.sensor_status?.temperature ?? ""),
  ]);

  return (
    (first ? headers.join(",") + "\r\n" : "") +
    rows.map((row) => row.join(",")).join("\r\n") +
    "\r\n"
  );
}
export function exportTelemetryToCsv(parts: BlobPart[], selectedRange: TimeRangeOption) {
  const encodedUri = URL.createObjectURL(new Blob(parts, { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.setAttribute("href", encodedUri);
  link.setAttribute("download", `smart-soil-telemetry-LIVE-${selectedRange}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(encodedUri), 60000);
}

/**
 * Mencetak / Menyimpan Laporan Kesehatan Lahan & Riwayat Telemetri (.PDF A4 Siap Sidang).
 */
export function exportTelemetryToPdf(
  records: SoilTelemetryRecord[],
  selectedRange: TimeRangeOption,
  ctx?: PdfReportContext
): void {
  const printWin = window.open("", "_blank", "width=1024,height=780");
  if (!printWin) {
    window.print();
    return;
  }

  const cfg = ctx?.config ?? DEFAULT_CONFIG;
  const latestRec = ctx?.latest ?? records[0] ?? null;
  const devStatus: SoilDeviceStatus = ctx?.deviceStatus ?? {
    device_id: cfg.device_id,
    name: "Smart Soil Station #1",
    location: cfg.weather_location_name || "Lahan Pertanian Utama",
    firmware_version: "v3.3.0-esp32s3-realtime",
    esp32_status: latestRec ? "online" : "offline",
    modem_status: latestRec ? "connected" : "disconnected",
    signal_rssi: null,
    sensor_ph_status: latestRec?.sensor_status?.ph ?? "not_connected",
    sensor_dms_status: latestRec?.sensor_status?.dms ?? "not_connected",
    sensor_temp_status: latestRec?.sensor_status?.temperature ?? "not_connected",
    uptime_seconds: 0,
    last_seen: latestRec?.ts ?? null,
  };

  const health = computeSoilHealthScore({
    latest: latestRec,
    deviceStatus: devStatus,
    config: cfg,
  });

  const hst = computeCropHstSchedule({
    plantingDate: cfg.planting_date,
    activeCrop: cfg.active_crop,
    latestPh: latestRec?.soil_ph ?? null,
    phMinAlarm: cfg.ph_min_alarm,
    esp32Online: devStatus.esp32_status === "online",
  });

  const phStats = summarizeNumericSeries(
    records.map((r) => r.soil_ph),
    2,
    "pH"
  );
  const moistStats = summarizeNumericSeries(
    records.map((r) => r.soil_moisture),
    1,
    "%"
  );
  const tempStats = summarizeNumericSeries(
    records.map((r) => r.soil_temperature),
    1,
    "°C"
  );
  const battStats = summarizeNumericSeries(
    records.map((r) => r.battery_voltage),
    2,
    "V"
  );
  const solarPowerStats = summarizeNumericSeries(
    records.map((r) => r.solar_power),
    2,
    "W"
  );

  // Rekomendasi agronomi berdasarkan statistik rata-rata & HST
  const recommendations: string[] = [];
  if (phStats.avgNum !== null && phStats.avgNum < cfg.ph_min_alarm) {
    recommendations.push(
      `Rata-rata pH tanah (${phStats.avg}) berada di bawah target ideal (${cfg.ph_min_alarm.toFixed(1)}–${cfg.ph_max_alarm.toFixed(1)}). Disarankan penaburan Kapur Pertanian / Dolomit 25–40 gram per lubang tanam.`
    );
  } else if (phStats.avgNum !== null && phStats.avgNum > cfg.ph_max_alarm) {
    recommendations.push(
      `Rata-rata pH tanah (${phStats.avg}) cenderung basa. Tambahkan bahan organik kompos matang atau asam humat.`
    );
  } else if (phStats.avgNum !== null) {
    recommendations.push(
      `Keseimbangan pH tanah rata-rata (${phStats.avg}) berada pada zona ideal untuk penyerapan hara ${escapeHtml(cfg.active_crop || "tanaman")}.`
    );
  }

  if (moistStats.avgNum !== null && moistStats.avgNum < cfg.moisture_min_alarm) {
    recommendations.push(
      `Rata-rata kelembapan tanah (${moistStats.avg}) tergolong kering (< ${cfg.moisture_min_alarm.toFixed(0)}%). Tingkatkan frekuensi penyiraman pagi/sore.`
    );
  } else if (moistStats.avgNum !== null && moistStats.avgNum > cfg.moisture_max_alarm) {
    recommendations.push(
      `Rata-rata kelembapan tanah (${moistStats.avg}) melebihi batas atas (${cfg.moisture_max_alarm.toFixed(0)}%). Periksa saluran drainase bedengan.`
    );
  }

  if (hst.configured && hst.nextSchedule) {
    recommendations.push(
      `Agenda Kalender Tanam (${hst.hstDays} HST — ${escapeHtml(hst.phaseBadge)}): ${escapeHtml(hst.nextSchedule.title)} (${escapeHtml(hst.nextSchedule.dueLabel)}) dengan anjuran ${escapeHtml(hst.nextSchedule.dosage)}.`
    );
  }

  if (recommendations.length === 0) {
    recommendations.push(
      "Pastikan ketiga sensor tanah dan suplai panel surya terhubung aktif untuk mendapatkan evaluasi agronomi berkelanjutan."
    );
  }

  const rowsHtml = records

    .map(
      (r) => `
        <tr>
          <td>${escapeHtml(new Date(r.ts).toLocaleString("id-ID"))}</td>
          <td>${r.soil_ph !== null ? r.soil_ph.toFixed(2) : "Not Connected"}</td>
          <td>${
            r.soil_moisture !== null
              ? r.soil_moisture.toFixed(1) + "%"
              : r.soil_dms_raw !== null
                ? "Raw: " + escapeHtml(r.soil_dms_raw)
                : "Not Connected"
          }</td>
          <td>${
            r.soil_temperature !== null ? r.soil_temperature.toFixed(1) + " °C" : "Not Connected"
          }</td>
          <td>${
            r.battery_voltage !== null ? r.battery_voltage.toFixed(2) + " V" : "Not Available"
          }</td>
          <td>${r.solar_voltage !== null ? r.solar_voltage.toFixed(1) + " V" : "Not Available"}</td>
        </tr>`
    )
    .join("");

  printWin.document.write(`
    <!DOCTYPE html>
    <html lang="id">
      <head>
        <meta charset="utf-8" />
        <title>Laporan Kesehatan Lahan — Smart Soil Monitoring IoT</title>
        <style>
          @page { size: A4 portrait; margin: 14mm; }
          * { box-sizing: border-box; }
          body { font-family: 'Segoe UI', Arial, sans-serif; color: #0f172a; margin: 0; padding: 16px; font-size: 12px; line-height: 1.45; }
          .header { border-bottom: 3px solid #059669; padding-bottom: 12px; margin-bottom: 16px; display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; }
          .title { font-size: 18px; font-weight: 800; color: #065f46; margin: 0 0 4px 0; }
          .subtitle { font-size: 11px; color: #475569; margin: 0; }
          .meta-box { text-align: right; font-size: 11px; color: #334155; }
          .badge { display: inline-block; padding: 2px 8px; background: #d1fae5; color: #065f46; border-radius: 999px; font-weight: 700; font-size: 10px; }
          .kpi-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 16px; }
          .kpi-card { border: 1px solid #cbd5e1; border-radius: 10px; padding: 10px 12px; background: #f8fafc; }
          .kpi-label { font-size: 10px; text-transform: uppercase; color: #64748b; font-weight: 700; display: block; }
          .kpi-val { font-size: 16px; font-weight: 800; color: #0f172a; margin-top: 2px; display: block; }
          .kpi-sub { font-size: 10px; color: #059669; font-weight: 600; }
          h2 { font-size: 13px; font-weight: 800; color: #0f172a; margin: 16px 0 8px 0; border-left: 4px solid #059669; padding-left: 8px; }
          table { width: 100%; border-collapse: collapse; font-size: 11px; margin-bottom: 14px; }
          th, td { border: 1px solid #cbd5e1; padding: 6px 8px; text-align: left; }
          th { background-color: #f1f5f9; font-weight: 700; color: #1e293b; }
          tr { page-break-inside: avoid; }
          .rec-box { border: 1px solid #a7f3d0; background: #ecfdf5; border-radius: 10px; padding: 10px 14px; margin-bottom: 16px; }
          .rec-box ul { margin: 4px 0 0 0; padding-left: 18px; }
          .rec-box li { margin-bottom: 4px; color: #064e3b; }
          .footer { margin-top: 18px; border-top: 1px solid #e2e8f0; padding-top: 8px; font-size: 10px; color: #64748b; display: flex; justify-content: space-between; }
        </style>
      </head>
      <body><p>Ringkasan rentang lengkap berdasarkan rata-rata per interval. Gunakan CSV untuk semua sampel mentah.</p>
        <div class="header">
          <div style="display:flex;align-items:center;gap:12px;">
            <img src="/logo-smk-teknik-pal.png" alt="Logo SMK Teknik PAL Surabaya" style="width:52px;height:52px;object-fit:contain;flex-shrink:0;" />
            <div>
              <h1 class="title">LAPORAN KESEHATAN LAHAN &amp; TELEMETRI IoT</h1>
              <p class="subtitle">Sistem Smart Soil Monitoring Berbasis ESP32-S3 N16R8 • 2× INA226 • CN3791 MPPT • Sensor Tanah Modular</p>
              <p class="subtitle" style="margin-top:2px;font-weight:700;color:#0369a1;">Karya Siswa SMK Teknik PAL Surabaya — Jurusan Teknik Otomasi Industri (Kelas XI TOI B)</p>
            </div>
          </div>
          <div class="meta-box">
            <div><span class="badge">DATA PERANGKAT NYATA</span></div>
            <div style="margin-top:4px;"><strong>Stasiun:</strong> ${escapeHtml(devStatus.name)} (${escapeHtml(cfg.device_id)})</div>
            <div><strong>Lokasi:</strong> ${escapeHtml(cfg.weather_location_name || devStatus.location)}</div>
            <div><strong>Dicetak:</strong> ${escapeHtml(new Date().toLocaleString("id-ID"))}</div>
          </div>
        </div>

        <div class="kpi-grid">
          <div class="kpi-card">
            <span class="kpi-label">Skor Kesehatan Lahan</span>
            <span class="kpi-val">${health.overallScore !== null ? `${health.overallScore} / 100` : "Belum Aktif"}</span>
            <span class="kpi-sub">${escapeHtml(health.gradeLabel)}</span>
          </div>
          <div class="kpi-card">
            <span class="kpi-label">Komoditas &amp; Umur Tanam</span>
            <span class="kpi-val">${escapeHtml(cfg.active_crop || "Umum")}</span>
            <span class="kpi-sub">${hst.configured ? `${hst.hstDays} HST (${escapeHtml(hst.phaseBadge)})` : "Tanggal tanam belum diatur"}</span>
          </div>
          <div class="kpi-card">
            <span class="kpi-label">Rentang &amp; Jumlah Sampel</span>
            <span class="kpi-val">${records.length} Interval</span>
            <span class="kpi-sub">Periode Filter: ${escapeHtml(selectedRange.toUpperCase())}</span>
          </div>
          <div class="kpi-card">
            <span class="kpi-label">Status Stasiun &amp; Surya</span>
            <span class="kpi-val">${escapeHtml(devStatus.esp32_status.toUpperCase())}</span>
            <span class="kpi-sub">Daya Surya Rata-rata: ${escapeHtml(solarPowerStats.avg)}</span>
          </div>
        </div>

        <h2>1. Ringkasan Statistik Agronomi &amp; Energi (${escapeHtml(selectedRange.toUpperCase())})</h2>
        <table>
          <thead>
            <tr>
              <th>Parameter Pengukuran</th>
              <th>Nilai Minimum</th>
              <th>Nilai Rata-Rata</th>
              <th>Nilai Maksimum</th>
              <th>Batas Ideal Komoditas</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td><strong>Soil pH (pH Tanah + DMS)</strong></td>
              <td>${escapeHtml(phStats.min)}</td>
              <td><strong>${escapeHtml(phStats.avg)}</strong></td>
              <td>${escapeHtml(phStats.max)}</td>
              <td>${cfg.ph_min_alarm.toFixed(1)} – ${cfg.ph_max_alarm.toFixed(1)} pH</td>
            </tr>
            <tr>
              <td><strong>Kelembapan Tanah Kapasitif</strong></td>
              <td>${escapeHtml(moistStats.min)}</td>
              <td><strong>${escapeHtml(moistStats.avg)}</strong></td>
              <td>${escapeHtml(moistStats.max)}</td>
              <td>${cfg.moisture_min_alarm.toFixed(0)}% – ${cfg.moisture_max_alarm.toFixed(0)}%</td>
            </tr>
            <tr>
              <td><strong>Suhu Zona Akar (DS18B20)</strong></td>
              <td>${escapeHtml(tempStats.min)}</td>
              <td><strong>${escapeHtml(tempStats.avg)}</strong></td>
              <td>${escapeHtml(tempStats.max)}</td>
              <td>${cfg.temp_min_alarm.toFixed(0)}°C – ${cfg.temp_max_alarm.toFixed(0)}°C</td>
            </tr>
            <tr>
              <td><strong>Tegangan Baterai Li-ion (INA226)</strong></td>
              <td>${escapeHtml(battStats.min)}</td>
              <td><strong>${escapeHtml(battStats.avg)}</strong></td>
              <td>${escapeHtml(battStats.max)}</td>
              <td>Profil aktif ${cfg.battery_profile} · ≥ ${cfg.battery_low_alarm.toFixed(2)} V</td>
            </tr>
          </tbody>
        </table>

        <h2>2. Evaluasi &amp; Rekomendasi Tindakan Budidaya</h2>
        <div class="rec-box">
          <ul>
            ${recommendations.map((rec) => `<li>${rec}</li>`).join("")}
          </ul>
        </div>

        <h2>3. Lampiran rata-rata seluruh interval</h2>
        <table>
          <thead>
            <tr>
              <th>Waktu Pengukuran (WIB)</th>
              <th>Soil pH</th>
              <th>Kelembapan Tanah</th>
              <th>Suhu Tanah</th>
              <th>Tegangan Baterai</th>
              <th>Tegangan Surya</th>
            </tr>
          </thead>
          <tbody>
            ${
              rowsHtml ||
              '<tr><td colspan="6" style="text-align:center;color:#64748b;">Belum ada rekaman telemetri pada rentang waktu ini.</td></tr>'
            }
          </tbody>
        </table>

        <div class="footer">
          <span>Smart Soil Monitoring IoT — Karya Siswa SMK Teknik PAL Surabaya (Jurusan TOI • Kelas XI TOI B)</span>
          <span>Firmware: ${escapeHtml(devStatus.firmware_version)} • Supabase Cloud PostgreSQL</span>
        </div>

        <script>
          window.onload = function() { window.print(); };
        </script>
      </body>
    </html>
  `);
  printWin.document.close();
}
