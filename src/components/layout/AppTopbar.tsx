"use client";

/**
 * Komponen Header Utama: AppTopbar
 * Menampilkan banner peringatan Offline Mode PWA, identitas stasiun, tanaman aktif,
 * tombol sinkronisasi data manual, instalasi PWA, serta pengalih Dark/Light Mode.
 */

import React from "react";
import { Download, Menu, Moon, RefreshCw, Sun, WifiOff } from "lucide-react";

import { NavSection, SoilDeviceConfig, SoilDeviceStatus } from "@/lib/types";

// ─── Props Interface ────────────────────────────────────────────────────────

interface AppTopbarProps {
  isBrowserOffline: boolean;
  deviceStatus: SoilDeviceStatus;
  config: SoilDeviceConfig;
  unacknowledgedCount: number;
  loadingData: boolean;
  darkMode: boolean;
  onOpenMobileMenu: () => void;
  onSelectNav: (nav: NavSection) => void;
  onRefresh: () => void;
  onInstallPwa: () => void;
  onToggleDarkMode: () => void;
}

// ─── Component ──────────────────────────────────────────────────────────────

export function AppTopbar({
  isBrowserOffline,
  deviceStatus,
  config,
  unacknowledgedCount,
  loadingData,
  darkMode,
  onOpenMobileMenu,
  onSelectNav,
  onRefresh,
  onInstallPwa,
  onToggleDarkMode,
}: AppTopbarProps) {
  return (
    <>
      {/* Offline Network Warning Banner */}
      {isBrowserOffline && (
        <div className="bg-rose-600 text-white px-4 py-2.5 text-xs font-bold flex items-center justify-center gap-2">
          <WifiOff className="w-4 h-4" />
          Koneksi Internet Perangkat Anda Terputus (PWA Offline Mode). Data lama
          tidak ditampilkan sebagai real-time.
        </div>
      )}

      {/* Top Industrial Header */}
      <header className="sticky top-0 z-20 glass-surface border-b border-slate-200/70 dark:border-white/5 px-4 lg:px-8 py-3.5 no-print">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Mobile Menu Button & Title */}
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onOpenMobileMenu}
              aria-label="Buka Menu Navigasi"
              className="relative lg:hidden p-2 rounded-lg bg-slate-100/80 dark:bg-white/5 text-slate-700 dark:text-slate-200 border border-slate-200/70 dark:border-white/10"
            >
              <Menu className="w-5 h-5" />
              {unacknowledgedCount > 0 && (
                <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-rose-500 ring-2 ring-white dark:ring-slate-900" />
              )}
            </button>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-semibold text-base sm:text-lg text-slate-900 dark:text-white">
                  Smart Soil Monitoring IoT
                </h2>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
                  LIVE HARDWARE
                </span>
                <button
                  type="button"
                  onClick={() => onSelectNav("ai")}
                  className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-sky-500/15 text-sky-600 dark:text-sky-400 border border-sky-500/30 hover:bg-sky-500/25 transition"
                  title="Klik untuk ubah tanaman via Asisten AI"
                >
                  Tanaman: {config.active_crop || "Umum"}
                </button>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 hidden sm:block">
                {deviceStatus.name} • {deviceStatus.location}
              </p>
            </div>
          </div>

          {/* Right Controls: Sync, PWA Install, Theme */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onRefresh}
              className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-emerald-500/20 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 transition"
              title="Sinkronisasi Data"
            >
              <RefreshCw
                className={`w-4 h-4 ${loadingData ? "animate-spin" : ""}`}
              />
            </button>

            <button
              type="button"
              onClick={onInstallPwa}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-emerald-600 hover:text-white text-xs font-bold border border-slate-200 dark:border-slate-700 transition"
            >
              <Download className="w-3.5 h-3.5" />
              PWA
            </button>

            <button
              type="button"
              onClick={onToggleDarkMode}
              className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 transition"
              title="Ubah Dark / Light Mode"
            >
              {darkMode ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4 text-slate-700" />
              )}
            </button>
          </div>
        </div>
      </header>
    </>
  );
}
