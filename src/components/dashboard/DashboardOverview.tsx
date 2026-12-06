"use client";

/**
 * Komponen Tab Utama: DashboardOverview
 * Menampilkan pita status 7 indikator hardware industri, banner offline ESP32,
 * ketiga kartu sensor tanah utama, serta ringkasan energi surya & alarm terbaru.
 */

import React from "react";
import {
  AlertTriangle,
  BatteryCharging,
  Bell,
  Clock,
  Cpu,
  Radio,
  Sun,
  Thermometer,
  Zap,
} from "lucide-react";

import {
  determineChargingStatus,
  estimateBatteryPercentage,
} from "@/lib/sensor-drivers";
import {
  NavSection,
  SoilAlertRecord,
  SoilDeviceConfig,
  SoilDeviceStatus,
  SoilTelemetryRecord,
  TimeRangeOption,
} from "@/lib/types";
import { SoilMonitoringCards } from "@/components/SoilMonitoringCards";
import { ProSubscriptionGate } from "@/components/commercial/ProSubscriptionGate";
import { exportTelemetryToPdf } from "@/components/history/historyExportUtils";
import { CropCalendarHstCard } from "@/components/dashboard/CropCalendarHstCard";
import { EdgeAiPredictorCard } from "@/components/dashboard/EdgeAiPredictorCard";
import { SmartWeatherIrrigationCard } from "@/components/dashboard/SmartWeatherIrrigationCard";
import { SoilHealthScoreCard } from "@/components/dashboard/SoilHealthScoreCard";

// ─── Props Interface ────────────────────────────────────────────────────────

interface DashboardOverviewProps {
  latest: SoilTelemetryRecord | null;
  history: SoilTelemetryRecord[];
  deviceStatus: SoilDeviceStatus;
  config: SoilDeviceConfig;
  alerts: SoilAlertRecord[];
  selectedRange?: TimeRangeOption;
  isProActive?: boolean;
  userEmail?: string | null;
  proExpiresAt?: string | null;
  accessToken?: string | null;
  onSelectNav: (nav: NavSection) => void;
  onSaveConfig: (updated: Partial<SoilDeviceConfig>) => Promise<void> | void;
  onToggleDmsCalibrated: (calibrated: boolean) => void;
}

// ─── Component ──────────────────────────────────────────────────────────────

export function DashboardOverview({
  latest,
  history,
  deviceStatus,
  config,
  alerts,
  selectedRange = "24h",
  isProActive = true,
  userEmail = null,
  proExpiresAt = null,
  accessToken = null,
  onSelectNav,
  onSaveConfig,
  onToggleDmsCalibrated,
}: DashboardOverviewProps) {
  // ─── Derived Energy & Modem Buzzer Metrics ────────────────────────────────

  const batteryPct = estimateBatteryPercentage(
    latest?.battery_voltage ?? null
  );
  const chargingStatus = determineChargingStatus({
    esp32Online: deviceStatus.esp32_status === "online",
    batteryVoltage: latest?.battery_voltage ?? null,
    solarVoltage: latest?.solar_voltage ?? null,
    batteryLowThreshold: config.battery_low_alarm,
    explicitStatus: latest?.charging_status,
  });

  const modemQuotaMb =
    latest?.modem_quota_mb ?? deviceStatus.modem_quota_mb ?? null;
  const modemCreditRp =
    latest?.modem_credit_rp ?? deviceStatus.modem_credit_rp ?? null;
  const quotaMinMb = config.modem_quota_min_mb ?? 500;
  const creditMinRp = config.modem_credit_min_rp ?? 10000;
  const isModemQuotaLow =
    (modemQuotaMb !== null && modemQuotaMb < quotaMinMb) ||
    (modemCreditRp !== null && modemCreditRp < creditMinRp);
  const isBuzzerRinging = Boolean(
    latest?.buzzer_active ??
      deviceStatus.buzzer_active ??
      (config.buzzer_enabled !== false && isModemQuotaLow)
  );

  return (
    <>
      {/* ─── Live Hardware Offline Banner ─────────────────────────────────── */}
      {deviceStatus.esp32_status !== "online" && (
        <div className="rounded-2xl bg-rose-500/10 border border-rose-500/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <AlertTriangle className="w-5 h-5 text-rose-500 shrink-0" />
            <div>
              <h4 className="text-xs font-bold text-rose-600 dark:text-rose-400">
                Perangkat Keras ESP32 Belum Terhubung / Offline
              </h4>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Sesuai ketentuan sistem, data lama tidak ditampilkan
                seolah-olah real-time dan sensor yang belum terintegrasi
                menampilkan status <strong>Sensor Not Connected</strong>. Anda
                dapat menguji pengiriman data pada menu{" "}
                <strong>Device Management</strong>.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onSelectNav("device")}
            className="px-3.5 py-1.5 rounded-xl bg-slate-900 dark:bg-slate-800 hover:bg-emerald-600 text-white text-xs font-bold shrink-0 transition"
          >
            Buka Uji Telemetri ESP32
          </button>
        </div>
      )}

      {/* ─── 7 Industrial Status Indicators Bar ───────────────────────────── */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7 gap-3.5">
        {/* 1. Status ESP32 */}
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center gap-3">
          <div
            className={`p-2.5 rounded-xl ${
              deviceStatus.esp32_status === "online"
                ? "bg-emerald-500/15 text-emerald-500"
                : "bg-rose-500/15 text-rose-500"
            }`}
          >
            <Cpu className="w-5 h-5" />
          </div>
          <div>
            <span className="text-[11px] text-slate-500 block">
              Status ESP32
            </span>
            <span className="font-extrabold text-xs uppercase">
              {deviceStatus.esp32_status}
            </span>
          </div>
        </div>

        {/* 2. Status Koneksi 4G */}
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center gap-3">
          <div
            className={`p-2.5 rounded-xl ${
              deviceStatus.modem_status === "connected"
                ? "bg-emerald-500/15 text-emerald-500"
                : "bg-rose-500/15 text-rose-500"
            }`}
          >
            <Radio className="w-5 h-5" />
          </div>
          <div>
            <span className="text-[11px] text-slate-500 block">
              Koneksi Modem 4G
            </span>
            <span className="font-extrabold text-xs uppercase">
              {deviceStatus.modem_status === "connected"
                ? deviceStatus.signal_rssi !== null
                  ? `4G Online (${deviceStatus.signal_rssi} dBm)`
                  : "4G Online"
                : "Disconnected"}
            </span>
          </div>
        </div>

        {/* 3. Waktu Terakhir Menerima Data */}
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-emerald-500/15 text-emerald-500">
            <Clock className="w-5 h-5" />
          </div>
          <div>
            <span className="text-[11px] text-slate-500 block">
              Data Terakhir Diterima
            </span>
            <span className="font-bold text-xs">
              {latest?.ts
                ? new Date(latest.ts).toLocaleTimeString("id-ID", {
                    hour: "2-digit",
                    minute: "2-digit",
                    second: "2-digit",
                  })
                : "Belum Ada Data"}
            </span>
          </div>
        </div>

        {/* 4. Status Baterai 3S Li-ion */}
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-emerald-500/15 text-emerald-500">
            <BatteryCharging className="w-5 h-5" />
          </div>
          <div>
            <span className="text-[11px] text-slate-500 block">
              Baterai 3S Li-ion
            </span>
            <span className="font-extrabold text-xs">
              {latest?.battery_voltage !== null &&
              latest?.battery_voltage !== undefined
                ? `${latest.battery_voltage.toFixed(2)}V (${batteryPct ?? 0}%)`
                : "Not Available"}
            </span>
          </div>
        </div>

        {/* 5. Status Tenaga Surya */}
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-amber-500/15 text-amber-500">
            <Sun className="w-5 h-5" />
          </div>
          <div>
            <span className="text-[11px] text-slate-500 block">
              CN3791 &amp; 2× INA226
            </span>
            <span className="font-extrabold text-xs">{chargingStatus}</span>
          </div>
        </div>

        {/* 6. Sisa Kuota Modem 4G & Active Buzzer */}
        <button
          type="button"
          onClick={() => onSelectNav("device")}
          className={`p-4 rounded-2xl border flex items-center gap-3 text-left transition hover:border-emerald-500/50 ${
            isBuzzerRinging
              ? "bg-rose-500/10 border-rose-500/40"
              : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800"
          }`}
          title="Klik untuk atur batas kuota di Device Management"
        >
          <div
            className={`p-2.5 rounded-xl ${
              isBuzzerRinging
                ? "bg-rose-500/20 text-rose-500 animate-pulse"
                : "bg-emerald-500/15 text-emerald-500"
            }`}
          >
            <Bell className="w-5 h-5" />
          </div>
          <div>
            <span className="text-[11px] text-slate-500 block">
              Sisa Kuota Modem 4G
            </span>
            <span
              className={`font-extrabold text-xs ${
                isBuzzerRinging ? "text-rose-600 dark:text-rose-400" : ""
              }`}
            >
              {modemQuotaMb !== null
                ? `${modemQuotaMb} MB · ${
                    isBuzzerRinging ? "BUZZER ON" : "AMAN"
                  }`
                : "Not Available"}
            </span>
          </div>
        </button>

        {/* 7. Suhu Hardware (ESP32-S3 Internal Temp) */}
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-sky-500/15 text-sky-500">
            <Thermometer className="w-5 h-5" />
          </div>
          <div>
            <span className="text-[11px] text-slate-500 block">
              Suhu Hardware
            </span>
            <span className="font-extrabold text-xs">
              {latest?.hardware_temperature !== null &&
              latest?.hardware_temperature !== undefined
                ? `${latest.hardware_temperature.toFixed(1)} °C`
                : "Not Available"}
            </span>
          </div>
        </div>
      </div>

      {/* ─── Three Primary Soil Monitoring Cards ──────────────────────────── */}
      <SoilMonitoringCards
        latest={latest}
        history={history}
        deviceStatus={deviceStatus}
        config={config}
        onToggleDmsCalibrated={onToggleDmsCalibrated}
      />

      {/* ─── ESP32-S3 On-Device Edge AI (Core 0 + 8MB OPI PSRAM) ──────────── */}
      <ProSubscriptionGate
        isProActive={isProActive}
        featureName="Kartu Edge AI PSRAM"
        featureDescription="Analisis laju penguapan air tanah, prediksi waktu kekeringan, dan deteksi anomali kabel probe dari Core 0 + 8MB OPI PSRAM."
        deviceId={deviceStatus.device_id}
        userEmail={userEmail}
        proExpiresAt={proExpiresAt}
        variant="card"
      >
        <EdgeAiPredictorCard
          latest={latest}
          history={history}
          deviceStatus={deviceStatus}
          config={config}
          accessToken={accessToken}
        />
      </ProSubscriptionGate>

      {/* ─── Soil Health Score (0-100) + Local Weather & Smart Irrigation ─── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <SoilHealthScoreCard
          latest={latest}
          deviceStatus={deviceStatus}
          config={config}
          isProActive={isProActive}
          userEmail={userEmail}
          onPrintReport={() =>
            exportTelemetryToPdf([...history].reverse(), selectedRange, {
              config,
              deviceStatus,
              latest,
            })
          }
        />

        <SmartWeatherIrrigationCard
          latest={latest}
          deviceStatus={deviceStatus}
          config={config}
          onSaveWeatherLocation={(loc) => onSaveConfig(loc)}
        />
      </div>

      {/* ─── Crop Calendar (HST Counter) & Fertilizer Schedule Reminder ───── */}
      <ProSubscriptionGate
        isProActive={isProActive}
        featureName="Kalender Tanam HST & Jadwal Pupuk"
        featureDescription="Pelacakan Hari Setelah Tanam (HST), fase pertumbuhan komoditas, dan pengingat pemupukan/dolomit otomatis."
        deviceId={deviceStatus.device_id}
        userEmail={userEmail}
        proExpiresAt={proExpiresAt}
        variant="card"
      >
        <CropCalendarHstCard
          config={config}
          latest={latest}
          deviceStatus={deviceStatus}
          onSavePlantingDate={(planting_date) => onSaveConfig({ planting_date })}
        />
      </ProSubscriptionGate>

      {/* ─── Quick Summary Row: Energy + Recent Alerts ────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
              <Zap className="w-4 h-4 text-emerald-500" />
              Ringkasan Sistem Tenaga Surya &amp; Baterai
            </h3>
            <button
              type="button"
              onClick={() => onSelectNav("energy")}
              className="text-xs font-bold text-emerald-500 hover:underline"
            >
              Lihat Detail Energi →
            </button>
          </div>
          <div className="grid grid-cols-3 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
              <span className="text-slate-500 block">Tegangan Baterai</span>
              <span className="font-extrabold text-sm">
                {latest?.battery_voltage !== null &&
                latest?.battery_voltage !== undefined
                  ? `${latest.battery_voltage.toFixed(2)} V`
                  : "Not Available"}
              </span>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
              <span className="text-slate-500 block">Panel Surya (10Wp)</span>
              <span className="font-extrabold text-sm">
                {latest?.solar_voltage !== null &&
                latest?.solar_voltage !== undefined
                  ? `${latest.solar_voltage.toFixed(1)} V`
                  : "Not Available"}
              </span>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
              <span className="text-slate-500 block">Status Daya</span>
              <span className="font-extrabold text-sm text-emerald-500">
                {chargingStatus}
              </span>
            </div>
          </div>
        </div>

        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
              <Bell className="w-4 h-4 text-emerald-500" />
              Status Sistem Alarm &amp; Notifikasi Terbaru
            </h3>
            <button
              type="button"
              onClick={() => onSelectNav("alerts")}
              className="text-xs font-bold text-emerald-500 hover:underline"
            >
              Kelola Batas Alarm →
            </button>
          </div>
          {alerts.length > 0 ? (
            <div className="space-y-2">
              {alerts.slice(0, 2).map((al) => (
                <div
                  key={al.id}
                  className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex items-center justify-between text-xs"
                >
                  <span className="font-bold text-slate-900 dark:text-white">
                    {al.title}
                  </span>
                  <span className="font-mono text-[11px] text-emerald-500 shrink-0 ml-2">
                    {al.metric_value}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-500 py-4 text-center">
              Semua parameter berada dalam batas aman.
            </p>
          )}
        </div>
      </div>
    </>
  );
}
