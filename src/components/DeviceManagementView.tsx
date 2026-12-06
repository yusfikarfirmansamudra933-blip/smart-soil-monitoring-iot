"use client";

/**
 * Komponen Utama: DeviceManagementView
 * Menggabungkan diagnostik hardware 9 parameter, kontrol jarak jauh 2-arah + OTA,
 * konfigurasi identitas & driver sensor modular, batas pulsa/kuota Active Buzzer,
 * serta penguji endpoint HTTP REST API ESP32.
 */

import React, { useEffect, useState } from "react";
import { Bell, Save, Settings2, Sliders } from "lucide-react";

import {
  DMS_INTERFACE_OPTIONS,
  PH_INTERFACE_OPTIONS,
} from "@/lib/sensor-drivers";
import {
  DmsInterfaceMode,
  PhInterfaceMode,
  SoilDeviceConfig,
  SoilDeviceStatus,
  UserRole,
} from "@/lib/types";
import { HardwareDiagnosticsGrid } from "@/components/device/HardwareDiagnosticsGrid";
import {
  RemoteControlPanel,
  RemoteDeviceCommand,
} from "@/components/device/RemoteControlPanel";
import { TelemetryTesterCard } from "@/components/device/TelemetryTesterCard";

// ─── Props Interface ────────────────────────────────────────────────────────

interface DeviceManagementProps {
  deviceStatus: SoilDeviceStatus;
  config: SoilDeviceConfig;
  accessToken?: string | null;
  userRole?: UserRole | null;
  onSaveConfig: (
    updatedConfig: Partial<SoilDeviceConfig>,
    identity?: { name: string; location: string; firmware_version: string }
  ) => Promise<void>;
  onTriggerRefresh: () => void;
}

// ─── Component ──────────────────────────────────────────────────────────────

export function DeviceManagementView({
  deviceStatus,
  config,
  accessToken = null,
  userRole = null,
  onSaveConfig,
  onTriggerRefresh,
}: DeviceManagementProps) {
  const [identity, setIdentity] = useState({
    device_id: deviceStatus.device_id || "SOIL-001",
    name: deviceStatus.name || "Smart Soil Station #1",
    location: deviceStatus.location || "Blok A - Lahan Pertanian Utama",
    firmware_version: deviceStatus.firmware_version || "v1.2.0-esp32-4g",
  });

  const [cfg, setCfg] = useState<SoilDeviceConfig>({ ...config });
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [sendingRemoteCmd, setSendingRemoteCmd] = useState<string | null>(null);
  const [remoteCmdStatus, setRemoteCmdStatus] = useState<string | null>(null);
  const [customOtaUrl, setCustomOtaUrl] = useState("");

  useEffect(() => {
    setCfg({ ...config });
  }, [config]);

  useEffect(() => {
    setIdentity({
      device_id: deviceStatus.device_id || "SOIL-001",
      name: deviceStatus.name || "Smart Soil Station #1",
      location: deviceStatus.location || "Blok A - Lahan Pertanian Utama",
      firmware_version: deviceStatus.firmware_version || "v1.2.0-esp32-4g",
    });
  }, [
    deviceStatus.device_id,
    deviceStatus.name,
    deviceStatus.location,
    deviceStatus.firmware_version,
  ]);

  // ─── Remote Command & Config Handlers ─────────────────────────────────────

  const handleRemoteCommand = async (command: RemoteDeviceCommand) => {
    setSendingRemoteCmd(command);
    setRemoteCmdStatus(null);
    try {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (accessToken) {
        headers.Authorization = `Bearer ${accessToken}`;
      }

      const res = await fetch("/api/v1/device/command", {
        method: "POST",
        headers,
        body: JSON.stringify({
          device_id: deviceStatus.device_id || "SOIL-001",
          command,
          ...(command === "ota_update" && customOtaUrl.trim()
            ? { ota_url: customOtaUrl.trim() }
            : {}),
        }),
      });
      const json = await res.json();
      if (res.ok) {
        setRemoteCmdStatus(
          json.message || "Perintah jarak jauh berhasil dikirim."
        );
        if (typeof json.force_power_save === "boolean") {
          setCfg((prev) => ({
            ...prev,
            force_power_save: json.force_power_save,
          }));
        }
        if (typeof json.ph_cal_offset === "number") {
          setCfg((prev) => ({ ...prev, ph_cal_offset: json.ph_cal_offset }));
        }
        onTriggerRefresh();
      } else {
        setRemoteCmdStatus(
          `Gagal: ${json.error || "Gagal mengirim perintah"}`
        );
      }
    } catch (err: unknown) {
      setRemoteCmdStatus(
        `Error: ${err instanceof Error ? err.message : "Kesalahan jaringan"}`
      );
    } finally {
      setSendingRemoteCmd(null);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSaveMessage(null);
    await onSaveConfig(cfg, {
      name: identity.name,
      location: identity.location,
      firmware_version: identity.firmware_version,
    });
    setSaving(false);
    setSaveMessage(
      "Konfigurasi perangkat & driver sensor modular berhasil disimpan ke PostgreSQL!"
    );
    setTimeout(() => setSaveMessage(null), 4000);
  };

  return (
    <div className="space-y-6">
      {/* 1. 9-Item Hardware & Telemetry Status Grid */}
      <HardwareDiagnosticsGrid deviceStatus={deviceStatus} />

      {/* 2. 2-Way Remote Control Panel (Web -> ESP32-S3) */}
      <RemoteControlPanel
        firmwareVersion={deviceStatus.firmware_version}
        pendingCommand={cfg.pending_command}
        sendingRemoteCmd={sendingRemoteCmd}
        remoteCmdStatus={remoteCmdStatus}
        customOtaUrl={customOtaUrl}
        onCustomOtaUrlChange={setCustomOtaUrl}
        onSendCommand={handleRemoteCommand}
      />

      {/* 3. Configuration Form & Live Telemetry Tester */}
      <div
        className={`grid grid-cols-1 ${
          userRole === "owner_admin" ? "lg:grid-cols-3" : ""
        } gap-6`}
      >
        <form
          onSubmit={handleSave}
          className={`${
            userRole === "owner_admin" ? "lg:col-span-2" : ""
          } rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-5`}
        >
          <div className="flex items-center gap-2">
            <Settings2 className="w-5 h-5 text-emerald-500" />
            <h3 className="font-bold text-base text-slate-900 dark:text-white">
              Pengaturan Perangkat, Interval, &amp; Driver Modular Sensor
            </h3>
          </div>

          {/* Device Identity & Telemetry Intervals */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="block font-semibold mb-1">
                Nama Identitas Perangkat
              </label>
              <input
                type="text"
                value={identity.name}
                onChange={(e) =>
                  setIdentity({ ...identity, name: e.target.value })
                }
                className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
              />
            </div>

            <div>
              <label className="block font-semibold mb-1">
                Lokasi Lahan / Stasiun
              </label>
              <input
                type="text"
                value={identity.location}
                onChange={(e) =>
                  setIdentity({ ...identity, location: e.target.value })
                }
                className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
              />
            </div>

            <div>
              <label className="block font-semibold mb-1">
                Interval Pembacaan Sensor (detik)
              </label>
              <input
                type="number"
                min={5}
                max={3600}
                value={cfg.read_interval_sec}
                onChange={(e) =>
                  setCfg({ ...cfg, read_interval_sec: Number(e.target.value) })
                }
                className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
              />
            </div>

            <div>
              <label className="block font-semibold mb-1">
                Interval Pengiriman Data 4G (detik)
              </label>
              <input
                type="number"
                min={10}
                max={7200}
                value={cfg.send_interval_sec}
                onChange={(e) =>
                  setCfg({ ...cfg, send_interval_sec: Number(e.target.value) })
                }
                className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
              />
            </div>

            <div>
              <label className="block font-semibold mb-1">Zona Waktu</label>
              <select
                value={cfg.timezone}
                onChange={(e) => setCfg({ ...cfg, timezone: e.target.value })}
                className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
              >
                <option value="Asia/Jakarta">WIB (Asia/Jakarta, UTC+7)</option>
                <option value="Asia/Makassar">
                  WITA (Asia/Makassar, UTC+8)
                </option>
                <option value="Asia/Jayapura">
                  WIT (Asia/Jayapura, UTC+9)
                </option>
                <option value="UTC">UTC</option>
              </select>
            </div>

            <div>
              <label className="block font-semibold mb-1">
                Versi Firmware ESP32
              </label>
              <input
                type="text"
                value={identity.firmware_version}
                onChange={(e) =>
                  setIdentity({
                    ...identity,
                    firmware_version: e.target.value,
                  })
                }
                className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono"
              />
            </div>
          </div>

          {/* Modular Sensor Interface Selection */}
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3 text-xs">
            <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-white">
              <Sliders className="w-4 h-4 text-emerald-500" />
              Konfigurasi Driver Sensor Modular (Sesuai Pemeriksaan Datasheet)
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block font-semibold mb-1">
                  Mode Komunikasi Sensor pH Tanah
                </label>
                <select
                  value={cfg.ph_interface_mode}
                  onChange={(e) =>
                    setCfg({
                      ...cfg,
                      ph_interface_mode: e.target.value as PhInterfaceMode,
                    })
                  }
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                >
                  {PH_INTERFACE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold mb-1">
                  Mode Komunikasi Sensor DMS
                </label>
                <select
                  value={cfg.dms_interface_mode}
                  onChange={(e) =>
                    setCfg({
                      ...cfg,
                      dms_interface_mode: e.target.value as DmsInterfaceMode,
                    })
                  }
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                >
                  {DMS_INTERFACE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
              <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 space-y-2">
                <label className="block font-bold text-slate-900 dark:text-white">
                  Offset Kalibrasi pH Tanah
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    step="0.01"
                    value={cfg.ph_cal_offset ?? 0}
                    onChange={(e) =>
                      setCfg({ ...cfg, ph_cal_offset: Number(e.target.value) })
                    }
                    className="w-28 px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-emerald-500/30 font-mono"
                  />
                  <button
                    type="button"
                    disabled={sendingRemoteCmd !== null}
                    onClick={() => handleRemoteCommand("calibrate_ph_neutral")}
                    className="flex-1 px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold transition disabled:opacity-50"
                  >
                    {sendingRemoteCmd === "calibrate_ph_neutral"
                      ? "Mengkalibrasi..."
                      : "Set Tanah Ini = Netral (pH 7.0)"}
                  </button>
                </div>
                <p className="text-[11px] text-slate-500">
                  Tancapkan probe ke tanah subur/netral lembap, tunggu 1 menit,
                  lalu klik tombol hijau untuk otomatis menyetel ke pH 7.00.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="col-span-2 flex items-center gap-2">
                  <input
                    id="dms_cal_chk"
                    type="checkbox"
                    checked={cfg.dms_calibrated}
                    onChange={(e) =>
                      setCfg({ ...cfg, dms_calibrated: e.target.checked })
                    }
                    className="w-4 h-4 accent-emerald-600 rounded"
                  />
                  <label htmlFor="dms_cal_chk" className="font-semibold">
                    Aktifkan Konversi % Kelembapan Tanah
                  </label>
                </div>
                <div>
                  <label className="block font-semibold mb-1">
                    ADC Kering (0%)
                  </label>
                  <input
                    type="number"
                    value={cfg.dms_raw_dry}
                    onChange={(e) =>
                      setCfg({ ...cfg, dms_raw_dry: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">
                    ADC Basah (100%)
                  </label>
                  <input
                    type="number"
                    value={cfg.dms_raw_wet}
                    onChange={(e) =>
                      setCfg({ ...cfg, dms_raw_wet: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Modem 4G Quota / Credit & Active Buzzer Thresholds */}
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3 text-xs">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-white">
                <Bell className="w-4 h-4 text-emerald-500" />
                Atur Batas Kuota Modem 4G &amp; Active Buzzer (GPIO 21)
              </div>
              {deviceStatus.modem_quota_mb !== null &&
                deviceStatus.modem_quota_mb !== undefined && (
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
                    Sisa Kuota Saat Ini: {deviceStatus.modem_quota_mb} MB
                  </span>
                )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block font-semibold mb-1">
                  Batas Minimum Kuota Data 4G (MB)
                </label>
                <input
                  type="number"
                  min={50}
                  step={50}
                  value={cfg.modem_quota_min_mb ?? 500}
                  onChange={(e) =>
                    setCfg({
                      ...cfg,
                      modem_quota_min_mb: Number(e.target.value),
                    })
                  }
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  Active Buzzer menyala jika sisa kuota &lt;{" "}
                  {cfg.modem_quota_min_mb ?? 500} MB
                </p>
              </div>

              <div>
                <label className="block font-semibold mb-1">
                  Batas Minimum Pulsa Modem 4G (Rp)
                </label>
                <input
                  type="number"
                  min={0}
                  step={1000}
                  value={cfg.modem_credit_min_rp ?? 10000}
                  onChange={(e) =>
                    setCfg({
                      ...cfg,
                      modem_credit_min_rp: Number(e.target.value),
                    })
                  }
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  Active Buzzer menyala jika sisa pulsa &lt; Rp{" "}
                  {(cfg.modem_credit_min_rp ?? 10000).toLocaleString("id-ID")}
                </p>
              </div>
            </div>

            <label className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 cursor-pointer">
              <div>
                <div className="font-bold text-slate-900 dark:text-white">
                  Aktifkan Active Buzzer Otomatis (GPIO 21)
                </div>
                <div className="text-[11px] text-slate-500">
                  Bunyikan buzzer ESP32-S3 N16R8 otomatis saat kuota atau pulsa
                  modem 4G berada di bawah batas minimum
                </div>
              </div>
              <input
                type="checkbox"
                checked={cfg.buzzer_enabled !== false}
                onChange={(e) =>
                  setCfg({ ...cfg, buzzer_enabled: e.target.checked })
                }
                className="w-4 h-4 accent-emerald-600"
              />
            </label>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs inline-flex items-center gap-2 transition"
          >
            <Save className="w-4 h-4" />
            {saving
              ? "Menyimpan Konfigurasi..."
              : "Simpan Konfigurasi Perangkat (POST /api/v1/device/config)"}
          </button>

          {saveMessage && (
            <div className="p-3 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-xs font-semibold">
              {saveMessage}
            </div>
          )}
        </form>

        {/* Live ESP32 HTTP REST API Telemetry Injector / Tester (Owner Admin Only) */}
        {userRole === "owner_admin" && (
          <TelemetryTesterCard
            deviceId={deviceStatus.device_id}
            apiKey={deviceStatus.api_key}
            onTriggerRefresh={onTriggerRefresh}
          />
        )}
      </div>
    </div>
  );
}
