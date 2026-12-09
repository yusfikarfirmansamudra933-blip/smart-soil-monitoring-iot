"use client";

/**
 * Komponen Navigasi Layout: AppSidebar, MobileSlideOverMenu, & MobileBottomNav
 * Menyediakan navigasi responsif Desktop (Sidebar tetap) dan Mobile/Android (Drawer + Bottom Bar).
 */

import React from "react";
import { Download, LogOut, Sprout, X } from "lucide-react";

import { NavSection, SoilDeviceStatus, UserRole } from "@/lib/types";
import {
  ADMIN_NAV_ITEM,
  MOBILE_BOTTOM_NAV_ITEMS,
  NAV_ITEMS,
} from "@/components/layout/NavigationConfig";
import { SmkTeknikPalBrand } from "@/components/common/SmkTeknikPalBrand";

// ─── Props Interfaces ───────────────────────────────────────────────────────

interface AppSidebarProps {
  activeNav: NavSection;
  onSelectNav: (nav: NavSection) => void;
  deviceStatus: SoilDeviceStatus;
  unacknowledgedCount: number;
  userRole?: UserRole | null;
  userEmail?: string | null;
  onSignOut?: () => void;
}

interface MobileSlideOverMenuProps {
  isOpen: boolean;
  onClose: () => void;
  activeNav: NavSection;
  onSelectNav: (nav: NavSection) => void;
  unacknowledgedCount: number;
  onInstallPwa: () => void;
  userRole?: UserRole | null;
  userEmail?: string | null;
  onSignOut?: () => void;
}

interface MobileBottomNavProps {
  activeNav: NavSection;
  onSelectNav: (nav: NavSection) => void;
}

// ─── Desktop Sidebar Navigation ─────────────────────────────────────────────

export function AppSidebar({
  activeNav,
  onSelectNav,
  deviceStatus,
  unacknowledgedCount,
  userRole = null,
  userEmail = null,
  onSignOut,
}: AppSidebarProps) {
  const navItems =
    userRole === "owner_admin" ? [...NAV_ITEMS, ADMIN_NAV_ITEM] : NAV_ITEMS;

  return (
    <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 glass-surface text-slate-800 dark:text-slate-100 border-r border-slate-200/70 dark:border-white/5 z-30 no-print">
      {/* Brand Header */}
      <div className="p-5 border-b border-slate-200/70 dark:border-white/5 flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-emerald-600 flex items-center justify-center shadow-md shadow-emerald-600/20">
          <Sprout className="w-6 h-6 text-white" />
        </div>
        <div>
          <h1 className="font-bold text-sm tracking-wide text-slate-900 dark:text-white">
            Smart Soil IoT
          </h1>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            ESP32 • 4G LTE • Solar
          </p>
        </div>
      </div>

      {/* School & Class Identity Badge */}
      <div className="px-4 pt-3">
        <SmkTeknikPalBrand variant="sidebar" />
      </div>

      {/* Menu Section */}
      <div className="px-5 pt-5 pb-2 text-[10px] font-semibold uppercase tracking-widest text-slate-400 dark:text-slate-500">
        Menu
      </div>
      <nav className="flex-1 px-4 pb-4 space-y-1 overflow-y-auto">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeNav === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectNav(item.id)}
              className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-lg text-[13px] font-medium transition ${
                active
                  ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 ring-1 ring-inset ring-emerald-500/20"
                  : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/5 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              <span className="flex items-center gap-3">
                <Icon className="w-4 h-4" />
                {item.label}
              </span>
              {item.id === "alerts" && unacknowledgedCount > 0 && (
                <span className="px-2 py-0.5 text-[10px] rounded-full bg-rose-500 text-white font-extrabold">
                  {unacknowledgedCount}
                </span>
              )}
              {item.id === "admin" && (
                <span className="px-1.5 py-0.5 text-[9px] rounded-md bg-amber-500/15 text-amber-600 dark:text-amber-300 font-extrabold uppercase">
                  Admin
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Sidebar Hardware Summary & Account Footer */}
      <div className="p-4 m-3 rounded-xl bg-slate-100/70 dark:bg-white/[0.03] border border-slate-200/70 dark:border-white/5 space-y-2.5 text-[11px]">
        <div className="flex items-center justify-between">
          <span className="text-slate-500 dark:text-slate-400 uppercase">
            Status ESP32
          </span>
          <span
            className={`font-bold flex items-center gap-1.5 ${
              deviceStatus.esp32_status === "online"
                ? "text-emerald-600 dark:text-emerald-400"
                : "text-rose-500 dark:text-rose-400"
            }`}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-current" />
            {deviceStatus.esp32_status.toUpperCase()}
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-slate-500 dark:text-slate-400 uppercase">
            Jaringan 4G
          </span>
          <span
            className={`font-bold flex items-center gap-1.5 ${
              deviceStatus.modem_status === "connected"
                ? "text-emerald-600 dark:text-emerald-400"
                : "text-rose-500 dark:text-rose-400"
            }`}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-current" />
            {deviceStatus.modem_status.toUpperCase()}
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-slate-500 dark:text-slate-400 uppercase">
            Database
          </span>
          <span className="text-emerald-600 dark:text-emerald-400 font-mono">
            Supabase PG17
          </span>
        </div>

        {(userEmail || userRole || onSignOut) && (
          <div className="pt-2.5 border-t border-slate-200/80 dark:border-white/10 space-y-2">
            {(userEmail || userRole) && (
              <div className="flex items-center justify-between gap-2">
                <span
                  className="truncate text-[11px] font-medium text-slate-600 dark:text-slate-300"
                  title={userEmail || undefined}
                >
                  {userEmail || "Akun Terhubung"}
                </span>
                {userRole && (
                  <span
                    className={`px-1.5 py-0.5 rounded-md text-[9px] font-extrabold uppercase shrink-0 ${
                      userRole === "owner_admin"
                        ? "bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30"
                        : "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30"
                    }`}
                  >
                    {userRole === "owner_admin" ? "Owner" : "Pelanggan"}
                  </span>
                )}
              </div>
            )}
            {onSignOut && (
              <button
                type="button"
                onClick={onSignOut}
                className="w-full py-1.5 px-2.5 rounded-lg bg-slate-200/80 dark:bg-white/5 hover:bg-rose-500/15 hover:text-rose-600 dark:hover:text-rose-400 text-slate-700 dark:text-slate-300 font-bold text-[11px] flex items-center justify-center gap-1.5 transition"
              >
                <LogOut className="w-3.5 h-3.5" />
                Keluar
              </button>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}

// ─── Mobile Slide-Over Drawer ───────────────────────────────────────────────

export function MobileSlideOverMenu({
  isOpen,
  onClose,
  activeNav,
  onSelectNav,
  unacknowledgedCount,
  onInstallPwa,
  userRole = null,
  userEmail = null,
  onSignOut,
}: MobileSlideOverMenuProps) {
  if (!isOpen) return null;

  const navItems =
    userRole === "owner_admin" ? [...NAV_ITEMS, ADMIN_NAV_ITEM] : NAV_ITEMS;

  return (
    <div className="fixed inset-0 z-50 lg:hidden flex">
      <div
        className="fixed inset-0 bg-slate-950/40 backdrop-blur-sm"
        onClick={onClose}
      />
      <div className="relative w-72 max-w-full glass-surface-strong text-slate-800 dark:text-white h-full flex flex-col justify-between z-10 border-r border-slate-200/70 dark:border-white/5 overflow-y-auto">
        <div className="flex-1 p-5 flex flex-col justify-between gap-4">
          <div className="space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200/70 dark:border-white/5 pb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-emerald-600 flex items-center justify-center">
                  <Sprout className="w-5 h-5 text-white" />
                </div>
                <span className="font-semibold text-sm">Smart Soil IoT</span>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="p-1.5 rounded-lg bg-slate-100/80 dark:bg-white/5 border border-slate-200/70 dark:border-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <SmkTeknikPalBrand variant="sidebar" />

            <div className="space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onSelectNav(item.id);
                      onClose();
                    }}
                    className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-lg text-[13px] font-medium ${
                      activeNav === item.id
                        ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 ring-1 ring-inset ring-emerald-500/20"
                        : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5"
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <Icon className="w-4 h-4" />
                      {item.label}
                    </span>
                    {item.id === "alerts" && unacknowledgedCount > 0 && (
                      <span className="px-2 py-0.5 text-[10px] rounded-full bg-rose-500 text-white">
                        {unacknowledgedCount}
                      </span>
                    )}
                    {item.id === "admin" && (
                      <span className="px-1.5 py-0.5 text-[9px] rounded-md bg-amber-500/15 text-amber-600 dark:text-amber-300 font-extrabold uppercase">
                        Admin
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2.5 pt-3 border-t border-slate-200/70 dark:border-white/10">
            {(userEmail || userRole) && (
              <div className="px-3 py-2 rounded-xl bg-slate-100/80 dark:bg-white/5 flex items-center justify-between gap-2 text-[11px]">
                <span className="truncate font-medium text-slate-700 dark:text-slate-200">
                  {userEmail || "Akun Terhubung"}
                </span>
                {userRole && (
                  <span
                    className={`px-1.5 py-0.5 rounded-md text-[9px] font-extrabold uppercase shrink-0 ${
                      userRole === "owner_admin"
                        ? "bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30"
                        : "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30"
                    }`}
                  >
                    {userRole === "owner_admin" ? "Owner" : "Pelanggan"}
                  </span>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={onInstallPwa}
              className="w-full py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-bold flex items-center justify-center gap-2"
            >
              <Download className="w-4 h-4" />
              Install Aplikasi Android (PWA)
            </button>

            {onSignOut && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onSignOut();
                }}
                className="w-full py-2.5 rounded-xl bg-slate-100 dark:bg-white/5 hover:bg-rose-500/15 text-slate-700 dark:text-slate-200 hover:text-rose-600 dark:hover:text-rose-400 border border-slate-200/70 dark:border-white/10 text-xs font-bold flex items-center justify-center gap-2 transition"
              >
                <LogOut className="w-4 h-4" />
                Keluar
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Mobile Bottom Navigation Bar ───────────────────────────────────────────

export function MobileBottomNav({
  activeNav,
  onSelectNav,
}: MobileBottomNavProps) {
  return (
    <nav className="lg:hidden fixed bottom-0 inset-x-0 glass-surface-strong border-t border-slate-200/70 dark:border-white/5 px-2 py-1.5 grid grid-cols-5 gap-1 z-30 no-print">
      {MOBILE_BOTTOM_NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        const active = activeNav === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelectNav(item.id)}
            className={`flex flex-col items-center justify-center py-1.5 rounded-lg text-[10px] font-medium ${
              active
                ? "text-emerald-600 dark:text-emerald-400 bg-emerald-500/10"
                : "text-slate-500 dark:text-slate-400"
            }`}
          >
            <Icon className="w-4 h-4 mb-0.5" />
            <span className="truncate max-w-[64px]">
              {item.label.split(" ")[0]}
            </span>
          </button>
        );
      })}
    </nav>
  );
}
