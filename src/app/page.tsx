"use client";

/**
 * Orkestrator Utama Aplikasi Commercial SaaS: Smart Soil Monitoring IoT
 * Mengelola siklus autentikasi Supabase, landing page publik, klaim & pemilih stasiun,
 * gerbang fitur Paket Pro, panel Owner Admin, serta telemetri real-time multi-tenant.
 */

import React, { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import type { Session } from "@supabase/supabase-js";
import { Cpu, KeyRound, Loader2, ShieldCheck, Sparkles, Sprout } from "lucide-react";

import {
  fetchMyProfile,
  getCurrentSession,
  onAuthStateChange,
  signOut,
} from "@/lib/auth-client";
import { isDeviceProActive } from "@/lib/commercial-utils";
import {
  CustomerDeviceSummary,
  NavSection,
  SoilUserProfile,
  TimeRangeOption,
} from "@/lib/types";
import { useAppEnvironment } from "@/hooks/useAppEnvironment";
import { useSoilTelemetry } from "@/hooks/useSoilTelemetry";
import AuthModalOrView from "@/components/auth/AuthModalOrView";
import { DeviceSwitcherAndClaimModal } from "@/components/commercial/DeviceSwitcherAndClaimModal";
import { LandingPageView } from "@/components/commercial/LandingPageView";
import { ProSubscriptionGate } from "@/components/commercial/ProSubscriptionGate";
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
const OwnerAdminView = dynamic(() =>
  import("@/components/admin/OwnerAdminView").then((m) => m.OwnerAdminView)
);

const ACTIVE_DEVICE_STORAGE_KEY = "smart_soil_active_device";

// ─── Main Application Shell ─────────────────────────────────────────────────

export default function SmartSoilMonitoringApp() {
  const [activeNav, setActiveNav] = useState<NavSection>("dashboard");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [selectedRange, setSelectedRange] = useState<TimeRangeOption>("24h");

  // Multi-Tenant Auth, Profile & Devices State
  const [authChecked, setAuthChecked] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<SoilUserProfile | null>(null);
  const [myDevices, setMyDevices] = useState<CustomerDeviceSummary[]>([]);
  const [devicesLoaded, setDevicesLoaded] = useState(false);
  const [activeDeviceId, setActiveDeviceId] = useState<string | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalTab, setAuthModalTab] = useState<"login" | "register">(
    "login"
  );

  const activeDeviceIdRef = useRef<string | null>(activeDeviceId);
  activeDeviceIdRef.current = activeDeviceId;

  // Environment, Theme & PWA Lifecycle
  const {
    darkMode,
    toggleDarkMode,
    isBrowserOffline,
    canInstallPwa,
    handleInstallPwa,
  } = useAppEnvironment();

  // ─── Resolve Active Device Based on Role & Owned Devices ──────────────────

  const resolveSelectedDeviceId = useCallback(
    (
      devicesList: CustomerDeviceSummary[],
      role: SoilUserProfile["role"] | undefined,
      preferredId?: string | null
    ): string | null => {
      const persistedId =
        typeof window !== "undefined"
          ? window.localStorage.getItem(ACTIVE_DEVICE_STORAGE_KEY)
          : null;

      if (role === "owner_admin") {
        if (preferredId) return preferredId;
        const current = activeDeviceIdRef.current;
        if (
          current &&
          (devicesList.length === 0 ||
            devicesList.some((d) => d.device_id === current))
        ) {
          return current;
        }
        if (
          persistedId &&
          devicesList.some((d) => d.device_id === persistedId)
        ) {
          return persistedId;
        }
        return devicesList[0]?.device_id || "SOIL-001";
      }

      // Customer role: NEVER fall back to SOIL-001 if devicesList is empty
      if (devicesList.length === 0) {
        return null;
      }
      if (
        preferredId &&
        devicesList.some((d) => d.device_id === preferredId)
      ) {
        return preferredId;
      }
      const current = activeDeviceIdRef.current;
      if (current && devicesList.some((d) => d.device_id === current)) {
        return current;
      }
      if (
        persistedId &&
        devicesList.some((d) => d.device_id === persistedId)
      ) {
        return persistedId;
      }
      return devicesList[0].device_id;
    },
    []
  );

  // ─── Fetch Profile & Owned Devices ────────────────────────────────────────

  const refreshMyDevices = useCallback(
    async (preferredDeviceId?: string, overrideToken?: string | null) => {
      const token = overrideToken ?? session?.access_token;
      if (!token) {
        setProfile(null);
        setMyDevices([]);
        setActiveDeviceId(null);
        setDevicesLoaded(false);
        return;
      }

      try {
        const res = await fetch("/api/v1/devices/my-list", {
          method: "GET",
          headers: {
            Authorization: `Bearer ${token}`,
          },
          cache: "no-store",
        });

        if (res.ok) {
          const json = (await res.json()) as {
            devices?: CustomerDeviceSummary[];
            profile?: SoilUserProfile | null;
          };
          const fetchedDevices = Array.isArray(json.devices)
            ? json.devices
            : [];
          const resolvedProfile = json.profile ?? (await fetchMyProfile());

          setProfile(resolvedProfile);
          setMyDevices(fetchedDevices);

          const nextId = resolveSelectedDeviceId(
            fetchedDevices,
            resolvedProfile?.role,
            preferredDeviceId
          );
          setActiveDeviceId(nextId);
          if (typeof window !== "undefined") {
            if (nextId) {
              window.localStorage.setItem(ACTIVE_DEVICE_STORAGE_KEY, nextId);
            } else {
              window.localStorage.removeItem(ACTIVE_DEVICE_STORAGE_KEY);
            }
          }
          setDevicesLoaded(true);
          return;
        }
      } catch {
        // Fallback to direct profile fetch on transient network errors
      }

      const fallbackProfile = await fetchMyProfile();
      setProfile(fallbackProfile);
      if (fallbackProfile?.role === "owner_admin") {
        setActiveDeviceId((prev) => prev || "SOIL-001");
      } else {
        setActiveDeviceId(null);
      }
      setDevicesLoaded(true);
    },
    [session?.access_token, resolveSelectedDeviceId]
  );

  // ─── Initial Session Restore & Auth State Subscription ────────────────────

  useEffect(() => {
    let active = true;

    const initAuth = async () => {
      const currentSession = await getCurrentSession();
      if (!active) return;
      setSession(currentSession);
      setAuthChecked(true);
      if (currentSession?.access_token) {
        await refreshMyDevices(undefined, currentSession.access_token);
      } else {
        setDevicesLoaded(true);
      }
    };

    void initAuth();

    const unsubscribe = onAuthStateChange((event, nextSession) => {
      if (!active) return;
      setSession(nextSession);
      setAuthChecked(true);

      if (event === "SIGNED_OUT" || !nextSession) {
        setProfile(null);
        setMyDevices([]);
        setActiveDeviceId(null);
        setDevicesLoaded(true);
        setActiveNav("dashboard");
        if (typeof window !== "undefined") {
          window.localStorage.removeItem(ACTIVE_DEVICE_STORAGE_KEY);
        }
        return;
      }

      if (
        event === "SIGNED_IN" ||
        event === "TOKEN_REFRESHED" ||
        event === "USER_UPDATED"
      ) {
        void refreshMyDevices(undefined, nextSession.access_token);
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [refreshMyDevices]);

  // ─── Live Hardware Telemetry, Config & Alerts (Multi-Tenant JWT) ──────────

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
  } = useSoilTelemetry({
    selectedRange,
    activeNav,
    activeDeviceId,
    accessToken: session?.access_token ?? null,
  });

  // ─── UI Action Handlers ───────────────────────────────────────────────────

  const handleSelectDevice = useCallback((deviceId: string) => {
    setActiveDeviceId(deviceId);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(ACTIVE_DEVICE_STORAGE_KEY, deviceId);
    }
  }, []);

  const handleClaimSuccess = useCallback(
    async (newDeviceId: string) => {
      await refreshMyDevices(newDeviceId);
      setActiveNav("dashboard");
    },
    [refreshMyDevices]
  );

  const handleSignOut = useCallback(async () => {
    await signOut();
    setSession(null);
    setProfile(null);
    setMyDevices([]);
    setActiveDeviceId(null);
    setDevicesLoaded(true);
    setActiveNav("dashboard");
    setAuthModalOpen(false);
    if (typeof window !== "undefined") {
      window.localStorage.removeItem(ACTIVE_DEVICE_STORAGE_KEY);
    }
  }, []);

  const handleOpenAuth = useCallback((tab?: "login" | "register") => {
    setAuthModalTab(tab || "login");
    setAuthModalOpen(true);
  }, []);

  // ─── 1. Initial Auth Check Loading State ──────────────────────────────────

  if (!authChecked) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 text-slate-700 dark:text-slate-200 px-4">
        <div className="w-12 h-12 rounded-2xl bg-emerald-600 flex items-center justify-center shadow-lg shadow-emerald-600/25">
          <Sprout className="w-6 h-6 text-white" />
        </div>
        <div className="flex items-center gap-2 text-sm font-semibold">
          <Loader2 className="w-4 h-4 animate-spin text-emerald-500" />
          <span>Memeriksa sesi akun Smart Soil IoT...</span>
        </div>
      </div>
    );
  }

  // ─── 2. Unauthenticated Commercial Landing Page + Auth Modal ──────────────

  if (!session) {
    return (
      <>
        <LandingPageView
          onOpenAuth={handleOpenAuth}
          darkMode={darkMode}
          onToggleDarkMode={toggleDarkMode}
        />

        {authModalOpen && (
          <AuthModalOrView
            isModal={true}
            initialTab={authModalTab}
            onClose={() => setAuthModalOpen(false)}
            onAuthSuccess={(newSession) => {
              setSession(newSession);
              setAuthModalOpen(false);
              setDevicesLoaded(false);
              void refreshMyDevices(undefined, newSession.access_token);
            }}
          />
        )}
      </>
    );
  }

  // ─── 3. Authenticated Workspace Calculations ──────────────────────────────

  const userEmail = session.user?.email ?? null;
  const userRole = profile?.role ?? "customer";
  const activeDeviceSummary =
    myDevices.find((d) => d.device_id === activeDeviceId) ?? null;
  const isProActive = isDeviceProActive(activeDeviceSummary, profile?.role);
  const proExpiresAt = activeDeviceSummary?.pro_expires_at ?? null;

  const isCustomerWithoutDevice =
    devicesLoaded &&
    userRole !== "owner_admin" &&
    myDevices.length === 0;

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-transparent text-slate-900 dark:text-slate-100">
      {/* Desktop Sidebar Navigation */}
      <AppSidebar
        activeNav={activeNav}
        onSelectNav={setActiveNav}
        deviceStatus={activeDeviceStatus}
        unacknowledgedCount={unacknowledgedCount}
        userRole={userRole}
        userEmail={userEmail}
        onSignOut={handleSignOut}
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
          devices={myDevices}
          activeDeviceId={activeDeviceId}
          accessToken={session.access_token}
          userEmail={userEmail}
          userRole={userRole}
          isProActive={isProActive}
          onSelectDevice={handleSelectDevice}
          onClaimSuccess={handleClaimSuccess}
          onSignOut={handleSignOut}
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
          userRole={userRole}
          userEmail={userEmail}
          onSignOut={handleSignOut}
        />

        {/* Active Section Workspace */}
        <main className="flex-1 px-4 lg:px-8 py-6 space-y-6 max-w-7xl w-full mx-auto">
          {!devicesLoaded ? (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-10 flex flex-col items-center justify-center gap-3 text-center">
              <Loader2 className="w-6 h-6 animate-spin text-emerald-500" />
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                Memuat daftar stasiun Smart Soil Anda...
              </p>
            </div>
          ) : activeNav === "admin" && userRole === "owner_admin" ? (
            <OwnerAdminView
              accessToken={session.access_token}
              onDevicesChanged={() => refreshMyDevices()}
            />
          ) : activeNav === "settings" ? (
            <SettingsView
              darkMode={darkMode}
              onToggleDarkMode={toggleDarkMode}
              canInstallPwa={canInstallPwa}
              onInstallPwa={handleInstallPwa}
            />
          ) : activeNav === "about" ? (
            <AboutProjectView />
          ) : isCustomerWithoutDevice ? (
            /* Welcome & Claim First Station Empty-State for New Customers */
            <div className="max-w-2xl mx-auto my-4 sm:my-8 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 sm:p-8 space-y-6 text-center">
              <div className="mx-auto w-14 h-14 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-500">
                <Cpu className="w-7 h-7" />
              </div>

              <div className="space-y-2">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-extrabold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                  <Sparkles className="w-3.5 h-3.5" />
                  BONUS PAKET PRO 90 HARI SAAT AKTIVASI
                </div>
                <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white">
                  Selamat Datang! Klaim Alat Smart Soil Anda
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 max-w-lg mx-auto leading-relaxed">
                  Akun Anda (<strong>{userEmail}</strong>) belum terhubung dengan
                  unit stasiun IoT. Siapkan stiker <strong>Device ID</strong>{" "}
                  (misalnya <code className="font-mono font-bold">SOIL-002</code>)
                  dan <strong>PIN Aktivasi 6 Digit</strong> yang ada pada unit
                  perangkat keras Anda.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-left text-xs">
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 flex items-start gap-2.5">
                  <KeyRound className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold text-slate-900 dark:text-white">
                      1. Masukkan Device ID &amp; PIN
                    </p>
                    <p className="text-slate-500 dark:text-slate-400 mt-0.5">
                      Klik tombol di bawah untuk menautkan unit ke akun Anda
                      secara aman.
                    </p>
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 flex items-start gap-2.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold text-slate-900 dark:text-white">
                      2. Pantau Sensor Live &amp; AI
                    </p>
                    <p className="text-slate-500 dark:text-slate-400 mt-0.5">
                      Langsung lihat pH, kelembapan, suhu DS18B20, 2× INA226, dan
                      Asisten AI Agronomi.
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex justify-center pt-1">
                <DeviceSwitcherAndClaimModal
                  devices={myDevices}
                  activeDeviceId={activeDeviceId}
                  accessToken={session.access_token}
                  onSelectDevice={handleSelectDevice}
                  onClaimSuccess={handleClaimSuccess}
                />
              </div>
            </div>
          ) : (
            <>
              {(activeNav === "dashboard" || activeNav === "admin") && (
                <DashboardOverview
                  latest={activeLatest}
                  history={activeHistory}
                  deviceStatus={activeDeviceStatus}
                  config={config}
                  alerts={activeAlerts}
                  selectedRange={selectedRange}
                  isProActive={isProActive}
                  userEmail={userEmail}
                  proExpiresAt={proExpiresAt}
                  accessToken={session.access_token}
                  onSelectNav={setActiveNav}
                  onSaveConfig={(updated) => handleSaveConfig(updated)}
                  onToggleDmsCalibrated={(cal) =>
                    handleSaveConfig({ dms_calibrated: cal })
                  }
                />
              )}

              {activeNav === "ai" && (
                <ProSubscriptionGate
                  isProActive={isProActive}
                  featureName="Asisten AI Agronomi & Dokter Daun"
                  featureDescription="Konsultasi AI agronomi 24 jam, diagnosis foto daun otomatis, dan auto-kalibrasi target tanaman."
                  deviceId={activeDeviceId}
                  userEmail={userEmail}
                  proExpiresAt={proExpiresAt}
                  variant="page"
                >
                  <AiCropAdvisorView
                    key={activeDeviceId || "no-device"}
                    config={config}
                    latest={activeLatest}
                    deviceStatus={activeDeviceStatus}
                    accessToken={session.access_token}
                    onConfigUpdated={(newCfg) => setConfig(newCfg)}
                  />
                </ProSubscriptionGate>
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
                  isProActive={isProActive}
                  userEmail={userEmail}
                  proExpiresAt={proExpiresAt}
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
                  key={activeDeviceId || "no-device"}
                  deviceStatus={activeDeviceStatus}
                  config={config}
                  accessToken={session.access_token}
                  userRole={userRole}
                  onSaveConfig={handleSaveConfig}
                  onTriggerRefresh={fetchHardwareData}
                />
              )}
            </>
          )}
        </main>

        {/* Mobile Bottom Quick Navigation */}
        <MobileBottomNav activeNav={activeNav} onSelectNav={setActiveNav} />
      </div>
    </div>
  );
}
