"use client";

/**
 * Sub-komponen Kontrol Jarak Jauh 2-Arah (Web → ESP32-S3) & Wireless OTA Firmware Update
 */

import React from "react";
import { Power, Radio, RotateCcw, Volume2 } from "lucide-react";

// ─── Types ──────────────────────────────────────────────────────────────────

export type RemoteDeviceCommand =
  | "ring_buzzer"
  | "reset_energy"
  | "reboot_mcu"
  | "toggle_power_save"
  | "ota_update"
  | "calibrate_ph_neutral";

interface RemoteControlPanelProps {
  firmwareVersion: string;
  pendingCommand?: string | null;
  sendingRemoteCmd: string | null;
  remoteCmdStatus: string | null;
  customOtaUrl: string;
  onCustomOtaUrlChange: (url: string) => void;
  onSendCommand: (command: RemoteDeviceCommand) => void;
}

// ─── Component ──────────────────────────────────────────────────────────────

export function RemoteControlPanel({
  firmwareVersion,
  pendingCommand,
  sendingRemoteCmd,
  remoteCmdStatus,
  customOtaUrl,
  onCustomOtaUrlChange,
  onSendCommand,
}: RemoteControlPanelProps) {
  return (
    <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <Radio className="w-5 h-5 text-emerald-500" />
          <div>
            <h3 className="font-bold text-base text-slate-900 dark:text-white">
              Kontrol Jarak Jauh 2-Arah (Web → ESP32-S3)
            </h3>
            <p className="text-xs text-slate-500">
              Perintah dieksekusi otomatis oleh ESP32-S3 pada siklus telemetri
              berikutnya (~2 detik) tanpa perlu kabel USB
            </p>
          </div>
        </div>
        {pendingCommand && (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30">
            Menunggu Eksekusi: {pendingCommand}
          </span>
        )}
      </div>

      {/* Action Buttons */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
        <button
          type="button"
          disabled={sendingRemoteCmd !== null}
          onClick={() => onSendCommand("ring_buzzer")}
          className="p-3.5 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 text-left transition flex items-start gap-3 disabled:opacity-50"
        >
          <Volume2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
          <div>
            <span className="font-bold text-slate-900 dark:text-white block">
              {sendingRemoteCmd === "ring_buzzer"
                ? "Mengirim..."
                : "Tes Bunyikan Buzzer"}
            </span>
            <span className="text-[11px] text-slate-500">
              Bunyikan Active Buzzer 3× untuk cek posisi alat di kebun
            </span>
          </div>
        </button>

        <button
          type="button"
          disabled={sendingRemoteCmd !== null}
          onClick={() => onSendCommand("reset_energy")}
          className="p-3.5 rounded-xl bg-sky-500/10 hover:bg-sky-500/20 border border-sky-500/30 text-left transition flex items-start gap-3 disabled:opacity-50"
        >
          <RotateCcw className="w-5 h-5 text-sky-600 dark:text-sky-400 shrink-0 mt-0.5" />
          <div>
            <span className="font-bold text-slate-900 dark:text-white block">
              {sendingRemoteCmd === "reset_energy"
                ? "Mengirim..."
                : "Reset Meteran Energi (Wh)"}
            </span>
            <span className="text-[11px] text-slate-500">
              Nolkan akumulasi Wh Panel Surya &amp; Baterai di NVS
            </span>
          </div>
        </button>

        <button
          type="button"
          disabled={sendingRemoteCmd !== null}
          onClick={() => onSendCommand("reboot_mcu")}
          className="p-3.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-left transition flex items-start gap-3 disabled:opacity-50"
        >
          <Power className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
          <div>
            <span className="font-bold text-slate-900 dark:text-white block">
              {sendingRemoteCmd === "reboot_mcu"
                ? "Merestart..."
                : "Restart ESP32-S3"}
            </span>
            <span className="text-[11px] text-slate-500">
              Muat ulang mikrokontroler jarak jauh tanpa ke lahan
            </span>
          </div>
        </button>
      </div>

      {/* Wireless Cloud & Local OTA Firmware Update Box */}
      <div className="p-4 rounded-xl bg-indigo-500/10 border border-indigo-500/30 space-y-3 text-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <span className="font-bold text-slate-900 dark:text-white block text-sm">
              Wireless OTA Firmware Update (Tanpa Kabel USB)
            </span>
            <span className="text-[11px] text-slate-500">
              1-Klik tarik firmware terbaru dari Cloud HTTPS Vercel, atau upload
              file <code className="font-mono">.bin</code> lokal via WiFi di{" "}
              <code className="font-mono">http://smartsoil.local</code> /{" "}
              <code className="font-mono">http://192.168.4.1</code>
            </span>
          </div>
          <span className="font-mono text-[11px] px-2.5 py-1 rounded-lg bg-slate-900/10 dark:bg-white/10 text-slate-700 dark:text-slate-200 shrink-0">
            Aktif: {firmwareVersion}
          </span>
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="url"
            value={customOtaUrl}
            onChange={(e) => onCustomOtaUrlChange(e.target.value)}
            placeholder="Kosongkan untuk pakai firmware terbaru bawaan (/firmware/esp32s3-latest.bin) atau isi URL .bin kustom"
            className="flex-1 px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-indigo-500/30 text-xs"
          />
          <button
            type="button"
            disabled={sendingRemoteCmd !== null}
            onClick={() => onSendCommand("ota_update")}
            className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-bold transition shrink-0 disabled:opacity-50"
          >
            {sendingRemoteCmd === "ota_update"
              ? "Mengirim OTA..."
              : "Update Firmware via OTA"}
          </button>
        </div>
      </div>

      {remoteCmdStatus && (
        <div className="px-3.5 py-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs font-medium text-emerald-700 dark:text-emerald-300">
          {remoteCmdStatus}
        </div>
      )}
    </div>
  );
}
