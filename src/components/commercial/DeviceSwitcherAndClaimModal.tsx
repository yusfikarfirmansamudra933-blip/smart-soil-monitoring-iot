"use client";

/**
 * Komponen: DeviceSwitcherAndClaimModal
 * Menyediakan dropdown pemilih stasiun Smart Soil IoT milik pelanggan
 * (lengkap dengan indikator online/offline, badge Paket Pro/Dasar & sisa hari)
 * serta modal dialog "+ Klaim Alat Baru" menggunakan Device ID + PIN 6 digit.
 */

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronDown,
  Cpu,
  KeyRound,
  Loader2,
  MapPin,
  Plus,
  Sparkles,
  X,
} from "lucide-react";

import { isDeviceProActive } from "@/lib/commercial-utils";
import type { CustomerDeviceSummary } from "@/lib/types";

interface DeviceSwitcherAndClaimModalProps {
  devices: CustomerDeviceSummary[];
  activeDeviceId: string | null;
  accessToken: string;
  onSelectDevice: (deviceId: string) => void;
  onClaimSuccess: (newDeviceId: string) => Promise<void> | void;
  compact?: boolean;
}

export function DeviceSwitcherAndClaimModal({
  devices,
  activeDeviceId,
  accessToken,
  onSelectDevice,
  onClaimSuccess,
  compact = false,
}: DeviceSwitcherAndClaimModalProps) {
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [claimModalOpen, setClaimModalOpen] = useState(false);

  const [deviceIdInput, setDeviceIdInput] = useState("");
  const [claimPinInput, setClaimPinInput] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const dropdownRef = useRef<HTMLDivElement | null>(null);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const activeDevice = useMemo(() => {
    if (!devices.length) return null;
    return (
      devices.find((d) => d.device_id === activeDeviceId) ?? devices[0] ?? null
    );
  }, [devices, activeDeviceId]);

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(e.target as Node)
      ) {
        setDropdownOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setDropdownOpen(false);
        if (!submitting) {
          setClaimModalOpen(false);
        }
      }
    };
    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [submitting]);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) {
        clearTimeout(closeTimerRef.current);
      }
    };
  }, []);

  const openClaimModal = () => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    setDropdownOpen(false);
    setDeviceIdInput("");
    setClaimPinInput("");
    setErrorMessage(null);
    setSuccessMessage(null);
    setClaimModalOpen(true);
  };

  const closeClaimModal = () => {
    if (submitting) return;
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    setClaimModalOpen(false);
  };

  const handleClaimSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const normalizedId = deviceIdInput.trim().toUpperCase();
    const normalizedPin = claimPinInput.replace(/\D/g, "").slice(0, 6);

    if (!normalizedId) {
      setErrorMessage("Masukkan Device ID stasiun terlebih dahulu (misal: SOIL-002).");
      return;
    }
    if (!/^[A-Za-z0-9_-]{1,32}$/.test(normalizedId)) {
      setErrorMessage(
        "Format Device ID tidak valid. Gunakan huruf, angka, '-' atau '_' (1–32 karakter)."
      );
      return;
    }
    if (!/^[0-9]{6}$/.test(normalizedPin)) {
      setErrorMessage("PIN Aktivasi wajib terdiri dari tepat 6 digit angka.");
      return;
    }
    if (!accessToken) {
      setErrorMessage("Sesi login Anda belum siap atau sudah kedaluwarsa. Silakan masuk ulang.");
      return;
    }

    setSubmitting(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const res = await fetch("/api/v1/devices/claim", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          device_id: normalizedId,
          claim_pin: normalizedPin,
        }),
      });

      let payload: Record<string, unknown> = {};
      try {
        payload = (await res.json()) as Record<string, unknown>;
      } catch {
        payload = {};
      }

      if (!res.ok) {
        const apiMsg =
          (typeof payload.message === "string" && payload.message) ||
          (typeof payload.error === "string" && payload.error) ||
          "Gagal mengklaim perangkat. Periksa kembali Device ID dan PIN 6 digit Anda.";
        setErrorMessage(apiMsg);
        return;
      }

      setSuccessMessage(
        "Alat berhasil diklaim! Paket Pro gratis 90 hari aktif."
      );
      await onClaimSuccess(normalizedId);

      closeTimerRef.current = setTimeout(() => {
        setClaimModalOpen(false);
        setSuccessMessage(null);
      }, 950);
    } catch {
      setErrorMessage(
        "Gagal terhubung ke server aktivasi. Periksa koneksi internet Anda."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const renderStatusDot = (device: CustomerDeviceSummary) => {
    const isOnline = device.esp32_status === "online" && !device.is_stale;
    const isStaleOnline = device.esp32_status === "online" && device.is_stale;
    return (
      <span
        className={`w-2 h-2 rounded-full shrink-0 ${
          isOnline
            ? "bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.7)]"
            : isStaleOnline
              ? "bg-amber-500"
              : "bg-rose-500/80"
        }`}
        title={
          isOnline
            ? "ESP32-S3 Online"
            : isStaleOnline
              ? "Data Stale / Terakhir Aktif Lama"
              : "ESP32-S3 Offline"
        }
      />
    );
  };

  const renderPlanBadge = (device: CustomerDeviceSummary) => {
    const proActive = device.is_pro_active || isDeviceProActive(device);
    if (proActive) {
      return (
        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-extrabold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 shrink-0">
          PRO
          {device.days_remaining > 0 ? ` • ${device.days_remaining} hr` : ""}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-slate-200/80 dark:bg-slate-700/80 text-slate-600 dark:text-slate-300 border border-slate-300/70 dark:border-slate-600 shrink-0">
        DASAR
      </span>
    );
  };

  return (
    <>
      {/* ─── Device Switcher Dropdown / Button ─────────────────────────────── */}
      <div ref={dropdownRef} className="relative inline-flex items-center gap-1.5">
        {devices.length === 0 ? (
          <button
            type="button"
            onClick={openClaimModal}
            className={`inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold shadow-sm transition ${
              compact ? "px-2.5 py-1.5 text-[11px]" : "px-3 py-2 text-xs"
            }`}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>+ Klaim Alat Baru</span>
          </button>
        ) : (
          <>
            <button
              type="button"
              onClick={() => setDropdownOpen((prev) => !prev)}
              aria-expanded={dropdownOpen}
              aria-haspopup="listbox"
              className={`inline-flex items-center gap-2 rounded-xl bg-slate-100/90 dark:bg-slate-800/90 hover:bg-slate-200/80 dark:hover:bg-slate-700/90 text-slate-800 dark:text-slate-100 border border-slate-200/90 dark:border-slate-700 transition max-w-full ${
                compact ? "px-2.5 py-1.5 text-xs" : "px-3 py-1.5 text-xs"
              }`}
            >
              {activeDevice && renderStatusDot(activeDevice)}
              <span className="font-extrabold tracking-tight truncate max-w-[110px] sm:max-w-[160px]">
                {activeDevice ? activeDevice.device_id : "Pilih Alat"}
              </span>
              {!compact && activeDevice?.name && (
                <span className="hidden xl:inline text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate max-w-[130px]">
                  ({activeDevice.name})
                </span>
              )}
              {activeDevice && renderPlanBadge(activeDevice)}
              <ChevronDown
                className={`w-3.5 h-3.5 text-slate-500 shrink-0 transition-transform ${
                  dropdownOpen ? "rotate-180" : ""
                }`}
              />
            </button>

            {!compact && (
              <button
                type="button"
                onClick={openClaimModal}
                title="Klaim Perangkat Baru dengan PIN 6 Digit"
                className="hidden md:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-600/15 hover:bg-emerald-600 text-emerald-700 dark:text-emerald-300 hover:text-white border border-emerald-500/30 text-[11px] font-extrabold transition"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Klaim</span>
              </button>
            )}
          </>
        )}

        {/* Dropdown Menu Popover */}
        {dropdownOpen && devices.length > 0 && (
          <div
            role="listbox"
            className="absolute left-0 sm:right-0 sm:left-auto top-full mt-2 w-72 sm:w-80 rounded-2xl glass-surface-strong border border-slate-200/90 dark:border-slate-700/90 shadow-2xl z-50 overflow-hidden"
          >
            <div className="px-3.5 py-2.5 border-b border-slate-200/70 dark:border-white/10 flex items-center justify-between">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Stasiun Terhubung ({devices.length})
              </span>
              <span className="text-[10px] text-slate-400 dark:text-slate-500">
                Pilih unit aktif
              </span>
            </div>

            <div className="max-h-64 overflow-y-auto p-1.5 space-y-1">
              {devices.map((dev) => {
                const isSelected = dev.device_id === activeDevice?.device_id;
                return (
                  <button
                    key={dev.device_id}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => {
                      onSelectDevice(dev.device_id);
                      setDropdownOpen(false);
                    }}
                    className={`w-full text-left px-3 py-2.5 rounded-xl flex items-start justify-between gap-2 transition ${
                      isSelected
                        ? "bg-emerald-500/15 border border-emerald-500/35"
                        : "hover:bg-slate-100 dark:hover:bg-white/5 border border-transparent"
                    }`}
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2">
                        {renderStatusDot(dev)}
                        <span className="font-extrabold text-xs text-slate-900 dark:text-white truncate">
                          {dev.device_id}
                        </span>
                        {renderPlanBadge(dev)}
                      </div>
                      <p className="text-[11px] font-medium text-slate-600 dark:text-slate-300 truncate pl-4">
                        {dev.name || "Stasiun Smart Soil"}
                      </p>
                      {dev.location && (
                        <p className="text-[10px] text-slate-400 dark:text-slate-500 truncate pl-4 flex items-center gap-1">
                          <MapPin className="w-2.5 h-2.5 shrink-0" />
                          {dev.location}
                        </p>
                      )}
                    </div>

                    {isSelected && (
                      <Check className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                    )}
                  </button>
                );
              })}
            </div>

            <div className="p-2 border-t border-slate-200/70 dark:border-white/10 bg-slate-50/70 dark:bg-slate-900/50">
              <button
                type="button"
                onClick={openClaimModal}
                className="w-full py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 transition"
              >
                <Plus className="w-3.5 h-3.5" />
                + Klaim Alat Baru
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ─── Modal Dialog: + Klaim Alat Baru ───────────────────────────────── */}
      {claimModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="claim-device-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeClaimModal();
          }}
        >
          <div className="w-full max-w-md rounded-2xl glass-surface-strong border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden">
            {/* Modal Header */}
            <div className="px-5 py-4 border-b border-slate-200/80 dark:border-white/10 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                  <Cpu className="w-4 h-4" />
                </div>
                <div>
                  <h3
                    id="claim-device-modal-title"
                    className="font-extrabold text-sm text-slate-900 dark:text-white"
                  >
                    Klaim Alat Smart Soil Baru
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Masukkan Device ID &amp; PIN 6 digit pada stiker unit
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeClaimModal}
                disabled={submitting}
                aria-label="Tutup modal klaim alat"
                className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-white disabled:opacity-50 transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleClaimSubmit} className="p-5 space-y-4">
              <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25 flex items-start gap-2.5 text-xs text-emerald-800 dark:text-emerald-300">
                <Sparkles className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                <span>
                  Klaim unit baru otomatis mengaktifkan{" "}
                  <strong>Paket Pro Gratis 90 Hari</strong> (Asisten AI, Dokter
                  Daun, Edge AI PSRAM, Kalender HST, &amp; Ekspor CSV/PDF).
                </span>
              </div>

              {errorMessage && (
                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 flex items-start gap-2 text-xs text-rose-700 dark:text-rose-300">
                  <AlertCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                  <span>{errorMessage}</span>
                </div>
              )}

              {successMessage && (
                <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/40 flex items-start gap-2 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                  <span>{successMessage}</span>
                </div>
              )}

              <div className="space-y-1.5">
                <label
                  htmlFor="claim-device-id"
                  className="block text-xs font-bold text-slate-700 dark:text-slate-200"
                >
                  Device ID Stasiun
                </label>
                <input
                  id="claim-device-id"
                  type="text"
                  value={deviceIdInput}
                  onChange={(e) =>
                    setDeviceIdInput(e.target.value.toUpperCase().trimStart())
                  }
                  placeholder="Contoh: SOIL-002"
                  autoComplete="off"
                  disabled={submitting || Boolean(successMessage)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-sm font-bold uppercase tracking-wide text-slate-900 dark:text-white placeholder:font-normal placeholder:normal-case placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/50 focus:border-emerald-500"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="claim-pin-input"
                  className="block text-xs font-bold text-slate-700 dark:text-slate-200"
                >
                  PIN Aktivasi 6 Digit
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="claim-pin-input"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={claimPinInput}
                    onChange={(e) =>
                      setClaimPinInput(
                        e.target.value.replace(/\D/g, "").slice(0, 6)
                      )
                    }
                    placeholder="Masukkan 6 digit angka"
                    autoComplete="off"
                    disabled={submitting || Boolean(successMessage)}
                    className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-sm font-mono font-bold tracking-[0.25em] text-slate-900 dark:text-white placeholder:tracking-normal placeholder:font-sans placeholder:font-normal placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/50 focus:border-emerald-500"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={closeClaimModal}
                  disabled={submitting}
                  className="px-4 py-2.5 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-50 transition"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting || Boolean(successMessage)}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs font-extrabold shadow-md shadow-emerald-600/20 transition"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Memverifikasi PIN...
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4" />
                      Klaim &amp; Aktifkan Alat
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
