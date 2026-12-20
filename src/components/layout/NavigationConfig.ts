/**
 * Konfigurasi Navigasi Utama Aplikasi Smart Soil Monitoring IoT
 * Digunakan bersama oleh Desktop Sidebar, Mobile Drawer, dan Bottom Navigation Bar.
 */

import React from "react";
import {
  Bell,
  History,
  Info,
  LayoutDashboard,
  Settings,
  ShieldCheck,
  Sparkles,
  Sprout,
  Wrench,
  Zap,
} from "lucide-react";

import { NavSection } from "@/lib/types";

// ─── Types ──────────────────────────────────────────────────────────────────

export interface NavItemConfig {
  id: NavSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

// ─── Navigation Items ───────────────────────────────────────────────────────

export const NAV_ITEMS: NavItemConfig[] = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { id: "ai", label: "Asisten AI", icon: Sparkles },
  { id: "soil", label: "Soil Monitoring", icon: Sprout },
  { id: "energy", label: "Energy Monitoring", icon: Zap },
  { id: "history", label: "Data History", icon: History },
  { id: "alerts", label: "Alerts", icon: Bell },
  { id: "device", label: "Device Management", icon: Wrench },
  { id: "settings", label: "Settings", icon: Settings },
  { id: "about", label: "Profil Proyek", icon: Info },
];

export const ADMIN_NAV_ITEM: NavItemConfig = {
  id: "admin",
  label: "Kelola Program",
  icon: ShieldCheck,
};

export const MOBILE_BOTTOM_NAV_ITEMS: NavItemConfig[] = [
  NAV_ITEMS[0],
  NAV_ITEMS[1],
  NAV_ITEMS[2],
  NAV_ITEMS[3],
  NAV_ITEMS[6],
];
