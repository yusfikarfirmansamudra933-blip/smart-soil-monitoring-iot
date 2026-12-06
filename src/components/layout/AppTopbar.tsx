"use client";

/**
 * Komponen Header Utama: AppTopbar
 * Menampilkan banner peringatan Offline Mode PWA, identitas stasiun, tanaman aktif,
 * tombol sinkronisasi data manual, instalasi PWA, serta pengalih Dark/Light Mode.
 */

import React from "react";
import {
  Download,
  LogOut,
  Menu,
  Moon,
  RefreshCw,
  Sun,
  WifiOff,
} from "lucide-react";

import {
  CustomerDeviceSummary,
  NavSection,
  SoilDeviceConfig,
  SoilDeviceStatus,
  UserRole,
} from "@/lib/types";
import { DeviceSwitcherAndClaimModal } from "@/components/commercial/DeviceSwitcherAndClaimModal";

// ─── Props Interface ────────────────────────────────────────────────────────

interface AppTopbarProps {
  isBrowserOffline: boolean;
  deviceStatus: SoilDeviceStatus;
  config: SoilDeviceConfig;
  unacknowledgedCount: number;
  loadingData: boolean;
  darkMode: boolean;
  devices?: CustomerDeviceSummary[];
  activeDeviceId?: string | null;
  accessToken?: string | null;
  userEmail?: string | null;
  userRole?: UserRole | null;
  isProActive?: boolean;
  onSelectDevice?: (deviceId: string) => void;
  onClaimSuccess?: (newDeviceId: string) => Promise<void> | void;
  onSignOut?: () => void;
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
  devices = [],
  activeDeviceId = null,
  accessToken = null,
  userEmail = null,
  userRole = null,
  isProActive,
  onSelectDevice,
  onClaimSuccess,
  onSignOut,
  onOpenMobileMenu,
  onSelectNav,
  onRefresh,
  onInstallPwa,
  onToggleDarkMode,
}: AppTopbarProps) {
  const showPlanBadge = userRole !== null || isProActive !== undefined;
  const planBadgeLabel =
    userRole === "owner_admin"
      ? "OWNER ADMIN"
      : isProActive
        ? "PRO AKTIF"
        : "DASAR";
  const planBadgeClass =
    userRole === "owner_admin"
      ? "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30"
      : isProActive
        ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30"
        : "bg-slate-200/80 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-300/80 dark:border-slate-700";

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
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onOpenMobileMenu}
              aria-label="Buka Menu Navigasi"
              className="relative lg:hidden p-2 rounded-lg bg-slate-100/80 dark:bg-white/5 text-slate-700 dark:text-slate-200 border border-slate-200/70 dark:border-white/10 shrink-0"
            >
              <Menu className="w-5 h-5" />
              {unacknowledgedCount > 0 && (
                <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-rose-500 ring-2 ring-white dark:ring-slate-900" />
              )}
            </button>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-semibold text-base sm:text-lg text-slate-900 dark:text-white truncate">
                  Smart Soil Monitoring IoT
                </h2>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
                  LIVE HARDWARE
                </span>
                {showPlanBadge && (
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${planBadgeClass}`}
                    title={userEmail || undefined}
                  >
                    {planBadgeLabel}
                  </span>
                )}
                {activeDeviceId && (
                  <button
                    type="button"
                    onClick={() => onSelectNav("ai")}
                    className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-sky-500/15 text-sky-600 dark:text-sky-400 border border-sky-500/30 hover:bg-sky-500/25 transition"
                    title="Klik untuk ubah tanaman via Asisten AI"
                  >
                    Tanaman: {config.active_crop || "Umum"}
                  </button>
                )}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 hidden sm:block truncate">
                {activeDeviceId
                  ? `${deviceStatus.name} • ${deviceStatus.location}`
                  : userEmail
                    ? `Akun aktif: ${userEmail} — Klaim alat untuk mulai memantau`
                    : `${deviceStatus.name} • ${deviceStatus.location}`}
              </p>
            </div>
          </div>

          {/* Right Controls: Device Switcher, Sync, PWA Install, Theme, Logout */}
          <div className="flex flex-wrap items-center gap-2">
            {accessToken && onSelectDevice && onClaimSuccess && (
              <DeviceSwitcherAndClaimModal
                devices={devices}
                activeDeviceId={activeDeviceId}
                accessToken={accessToken}
                onSelectDevice={onSelectDevice}
                onClaimSuccess={onClaimSuccess}
              />
            )}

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

            {onSignOut && (
              <button
                type="button"
                onClick={onSignOut}
                className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-rose-500/15 hover:text-rose-600 dark:hover:text-rose-400 text-slate-700 dark:text-slate-200 text-xs font-bold border border-slate-200 dark:border-slate-700 transition"
                title={userEmail ? `Keluar (${userEmail})` : "Keluar"}
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden md:inline">Keluar</span>
              </button>
            )}
          </div>
        </div>
      </header>
    </>
  );
}
