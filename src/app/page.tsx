"use client";

/**
 * Orkestrator Utama Aplikasi: Smart Soil Monitoring IoT
 * Mengoordinasikan navigasi 9 menu, state telemetri real-time (is_demo: false),
 * tema Dark/Light Mode, status offline PWA, dan pemuatan dinamis antar-modul tampilan.
 */

import React, { useState } from "react";
import dynamic from "next/dynamic";

import { NavSection, TimeRangeOption } from "@/lib/types";
import { useAppEnvironment } from "@/hooks/useAppEnvironment";
import { useSoilTelemetry } from "@/hooks/useSoilTelemetry";
import { DashboardOverview } from "@/components/dashboard/DashboardOverview";
import {
  AppSidebar,
  MobileBottomNav,
  MobileSlideOverMenu,
} from "@/components/layout/AppSidebar";
import { AppTopbar } from "@/components/layout/AppTopbar";
import { SoilMonitoringCards } from "@/components/SoilMonitoringCards";

// ─── Lazy-Loaded Feature Views ──────────────────────────────────────────────

const AiCropAdvisorView = dynamic(() =>
  import("@/components/AiCropAdvisorView").then((m) => m.AiCropAdvisorView)
);
const EnergyMonitoringView = dynamic(() =>
  import("@/components/EnergyMonitoringView").then(
    (m) => m.EnergyMonitoringView
  )
);
const HistoryAndChartsView = dynamic(() =>
  import("@/components/HistoryAndChartsView").then(
    (m) => m.HistoryAndChartsView
  )
);
const AlertsView = dynamic(() =>
  import("@/components/AlertsView").then((m) => m.AlertsView)
);
const DeviceManagementView = dynamic(() =>
  import("@/components/DeviceManagementView").then(
    (m) => m.DeviceManagementView
  )
);
const SettingsView = dynamic(() =>
  import("@/components/SettingsAndAboutView").then((m) => m.SettingsView)
);
const AboutProjectView = dynamic(() =>
  import("@/components/SettingsAndAboutView").then((m) => m.AboutProjectView)
);

// ─── Main Application Shell ─────────────────────────────────────────────────

export default function SmartSoilMonitoringApp() {
  const [activeNav, setActiveNav] = useState<NavSection>("dashboard");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [selectedRange, setSelectedRange] = useState<TimeRangeOption>("24h");

  // Environment, Theme & PWA Lifecycle
  const {
    darkMode,
    toggleDarkMode,
    isBrowserOffline,
    canInstallPwa,
    handleInstallPwa,
  } = useAppEnvironment();

  // Live Hardware Telemetry, Config & Alerts (is_demo: false)
  const {
    config,
    setConfig,
    activeLatest,
    activeHistory,
    activeDeviceStatus,
    activeAlerts,
    unacknowledgedCount,
    loadingData,
    fetchHardwareData,
    handleSaveConfig,
    handleAcknowledgeAlert,
  } = useSoilTelemetry({ selectedRange, activeNav });

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-transparent text-slate-900 dark:text-slate-100">
      {/* Desktop Sidebar Navigation */}
      <AppSidebar
        activeNav={activeNav}
        onSelectNav={setActiveNav}
        deviceStatus={activeDeviceStatus}
        unacknowledgedCount={unacknowledgedCount}
      />

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-h-screen pb-20 lg:pb-8">
        {/* Offline Banner & Sticky Industrial Header */}
        <AppTopbar
          isBrowserOffline={isBrowserOffline}
          deviceStatus={activeDeviceStatus}
          config={config}
          unacknowledgedCount={unacknowledgedCount}
          loadingData={loadingData}
          darkMode={darkMode}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onSelectNav={setActiveNav}
          onRefresh={fetchHardwareData}
          onInstallPwa={handleInstallPwa}
          onToggleDarkMode={toggleDarkMode}
        />

        {/* Mobile Slide-Over Drawer */}
        <MobileSlideOverMenu
          isOpen={mobileMenuOpen}
          onClose={() => setMobileMenuOpen(false)}
          activeNav={activeNav}
          onSelectNav={setActiveNav}
          unacknowledgedCount={unacknowledgedCount}
          onInstallPwa={handleInstallPwa}
        />

        {/* Active Section Workspace */}
        <main className="flex-1 px-4 lg:px-8 py-6 space-y-6 max-w-7xl w-full mx-auto">
          {activeNav === "dashboard" && (
            <DashboardOverview
              latest={activeLatest}
              history={activeHistory}
              deviceStatus={activeDeviceStatus}
              config={config}
              alerts={activeAlerts}
              selectedRange={selectedRange}
              onSelectNav={setActiveNav}
              onSaveConfig={(updated) => handleSaveConfig(updated)}
              onToggleDmsCalibrated={(cal) =>
                handleSaveConfig({ dms_calibrated: cal })
              }
            />
          )}

          {activeNav === "ai" && (
            <AiCropAdvisorView
              config={config}
              latest={activeLatest}
              deviceStatus={activeDeviceStatus}
              onConfigUpdated={(newCfg) => setConfig(newCfg)}
            />
          )}

          {activeNav === "soil" && (
            <SoilMonitoringCards
              latest={activeLatest}
              history={activeHistory}
              deviceStatus={activeDeviceStatus}
              config={config}
              detailedView={true}
              onToggleDmsCalibrated={(cal) =>
                handleSaveConfig({ dms_calibrated: cal })
              }
            />
          )}

          {activeNav === "energy" && (
            <EnergyMonitoringView
              latest={activeLatest}
              history={activeHistory}
              deviceStatus={activeDeviceStatus}
              config={config}
            />
          )}

          {activeNav === "history" && (
            <HistoryAndChartsView
              history={activeHistory}
              selectedRange={selectedRange}
              onSelectRange={setSelectedRange}
              config={config}
              latest={activeLatest}
              onRefresh={fetchHardwareData}
            />
          )}

          {activeNav === "alerts" && (
            <AlertsView
              alerts={activeAlerts}
              config={config}
              deviceStatus={activeDeviceStatus}
              latest={activeLatest}
              onAcknowledgeAlert={handleAcknowledgeAlert}
              onSaveThresholds={(updated) => handleSaveConfig(updated)}
            />
          )}

          {activeNav === "device" && (
            <DeviceManagementView
              deviceStatus={activeDeviceStatus}
              config={config}
              onSaveConfig={handleSaveConfig}
              onTriggerRefresh={fetchHardwareData}
            />
          )}

          {activeNav === "settings" && (
            <SettingsView
              darkMode={darkMode}
              onToggleDarkMode={toggleDarkMode}
              canInstallPwa={canInstallPwa}
              onInstallPwa={handleInstallPwa}
            />
          )}

          {activeNav === "about" && <AboutProjectView />}
        </main>

        {/* Mobile Bottom Quick Navigation */}
        <MobileBottomNav activeNav={activeNav} onSelectNav={setActiveNav} />
      </div>
    </div>
  );
}
