"use client";

/**
 * Custom Hook: useSoilTelemetry
 * Mengelola state telemetri perangkat keras nyata (is_demo: false), status ESP32-S3,
 * langganan Supabase Realtime + fallback anti-freeze, konfigurasi perangkat, dan alarm.
 */

import { useCallback, useEffect, useState } from "react";

import { DEFAULT_CONFIG } from "@/lib/default-config";
import { DEFAULT_DEVICE_ID, supabase } from "@/lib/supabase";
import {
  NavSection,
  SoilAlertRecord,
  SoilDeviceConfig,
  SoilDeviceStatus,
  SoilTelemetryRecord,
  TimeRangeOption,
} from "@/lib/types";

// ─── Constants ──────────────────────────────────────────────────────────────

const INITIAL_DEVICE_STATUS: SoilDeviceStatus = {
  device_id: DEFAULT_DEVICE_ID,
  name: "Smart Soil Station #1",
  location: "Blok A - Lahan Pertanian Utama",
  firmware_version: "v3.2.0-esp32s3-ota",
  esp32_status: "offline",
  modem_status: "disconnected",
  signal_rssi: null,
  sensor_ph_status: "not_connected",
  sensor_dms_status: "not_connected",
  sensor_temp_status: "not_connected",
  uptime_seconds: 0,
  last_seen: null,
  is_stale: true,
};

// ─── Types ──────────────────────────────────────────────────────────────────

export interface DeviceIdentityInput {
  name: string;
  location: string;
  firmware_version: string;
}

interface UseSoilTelemetryOptions {
  selectedRange: TimeRangeOption;
  activeNav: NavSection;
}

// ─── Hook Implementation ────────────────────────────────────────────────────

export function useSoilTelemetry({
  selectedRange,
  activeNav,
}: UseSoilTelemetryOptions) {
  const [config, setConfig] = useState<SoilDeviceConfig>(DEFAULT_CONFIG);
  const [liveLatest, setLiveLatest] = useState<SoilTelemetryRecord | null>(
    null
  );
  const [liveHistory, setLiveHistory] = useState<SoilTelemetryRecord[]>([]);
  const [liveDeviceStatus, setLiveDeviceStatus] = useState<SoilDeviceStatus>(
    INITIAL_DEVICE_STATUS
  );
  const [liveAlerts, setLiveAlerts] = useState<SoilAlertRecord[]>([]);
  const [loadingData, setLoadingData] = useState(false);

  // ─── REST API & Supabase Initial / Manual Sync ────────────────────────────

  const fetchHardwareData = useCallback(async () => {
    setLoadingData(true);
    try {
      const historyLimit = activeNav === "history" ? 200 : 60;
      const [latestRes, historyRes, statusRes, configRes, alertsRes] =
        await Promise.all([
          fetch(
            `/api/v1/telemetry/latest?device_id=${DEFAULT_DEVICE_ID}&is_demo=false`
          ),
          fetch(
            `/api/v1/telemetry/history?device_id=${DEFAULT_DEVICE_ID}&range=${selectedRange}&limit=${historyLimit}&is_demo=false`
          ),
          fetch(`/api/v1/device/status?device_id=${DEFAULT_DEVICE_ID}`),
          fetch(`/api/v1/device/config?device_id=${DEFAULT_DEVICE_ID}`),
          supabase
            .from("soil_alerts")
            .select("*")
            .eq("device_id", DEFAULT_DEVICE_ID)
            .eq("is_demo", false)
            .order("ts", { ascending: false })
            .limit(20),
        ]);

      if (latestRes.ok) {
        const latestJson = await latestRes.json();
        setLiveLatest(latestJson.telemetry || null);
      }

      if (historyRes.ok) {
        const histJson = await historyRes.json();
        setLiveHistory(histJson.records || []);
      }

      if (statusRes.ok) {
        const statusJson = await statusRes.json();
        setLiveDeviceStatus(statusJson);
      }

      if (configRes.ok) {
        const cfgJson = await configRes.json();
        if (cfgJson.config) {
          setConfig(cfgJson.config);
        }
      }

      if (alertsRes.data) {
        setLiveAlerts(alertsRes.data as SoilAlertRecord[]);
      }
    } catch {
      // Ditangani oleh banner status offline browser
    } finally {
      setLoadingData(false);
    }
  }, [selectedRange, activeNav]);

  useEffect(() => {
    fetchHardwareData();
  }, [fetchHardwareData]);

  // ─── Supabase Realtime Stream & Anti-Freeze Fallback ──────────────────────

  useEffect(() => {
    let lastRealtimeMs = Date.now();

    const channel = supabase
      .channel("soil-realtime-stream")
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "soil_telemetry",
        },
        (payload) => {
          const newRow = payload.new as SoilTelemetryRecord;
          if (!newRow.is_demo && newRow.device_id === DEFAULT_DEVICE_ID) {
            lastRealtimeMs = Date.now();
            setLiveLatest(newRow);
            setLiveHistory((prev) => [...prev.slice(-119), newRow]);
            setLiveDeviceStatus((prev) => ({
              ...prev,
              esp32_status: "online",
              modem_status: "connected",
              last_seen: newRow.ts,
              is_stale: false,
              sensor_ph_status:
                newRow.sensor_status?.ph || prev.sensor_ph_status,
              sensor_dms_status:
                newRow.sensor_status?.dms || prev.sensor_dms_status,
              sensor_temp_status:
                newRow.sensor_status?.temperature || prev.sensor_temp_status,
              modem_quota_mb: newRow.modem_quota_mb ?? prev.modem_quota_mb,
              modem_credit_rp: newRow.modem_credit_rp ?? prev.modem_credit_rp,
              buzzer_active: newRow.buzzer_active ?? prev.buzzer_active,
            }));
          }
        }
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "soil_devices",
        },
        (payload) => {
          const d = payload.new as Partial<SoilDeviceStatus>;
          if (d.device_id === DEFAULT_DEVICE_ID) {
            setLiveDeviceStatus((prev) => ({
              ...prev,
              ...d,
              is_stale: false,
            }));
          }
        }
      )
      .subscribe();

    // Fallback ringan hanya jika tab aktif & WebSocket belum menerima paket > 4 detik
    const fallbackTimer = setInterval(async () => {
      if (
        typeof document !== "undefined" &&
        document.visibilityState !== "visible"
      ) {
        return;
      }
      if (Date.now() - lastRealtimeMs < 4000) return;

      try {
        const res = await fetch(
          `/api/v1/telemetry/latest?device_id=${DEFAULT_DEVICE_ID}&is_demo=false`,
          { cache: "no-store" }
        );
        if (!res.ok) return;
        const json = await res.json();
        const latestRow = json.telemetry as SoilTelemetryRecord | null;
        if (!latestRow) return;

        setLiveLatest((prev) => {
          if (prev?.ts === latestRow.ts) return prev;
          setLiveHistory((h) =>
            h[h.length - 1]?.ts === latestRow.ts
              ? h
              : [...h.slice(-119), latestRow]
          );
          return latestRow;
        });
        setLiveDeviceStatus((prev) => ({
          ...prev,
          esp32_status: "online",
          modem_status: "connected",
          last_seen: latestRow.ts,
          is_stale: false,
          sensor_ph_status:
            latestRow.sensor_status?.ph || prev.sensor_ph_status,
          sensor_dms_status:
            latestRow.sensor_status?.dms || prev.sensor_dms_status,
          sensor_temp_status:
            latestRow.sensor_status?.temperature || prev.sensor_temp_status,
        }));
      } catch {
        // Abaikan jika jaringan sementara offline
      }
    }, 3500);

    return () => {
      clearInterval(fallbackTimer);
      supabase.removeChannel(channel);
    };
  }, []);

  // ─── Actions & Mutations ──────────────────────────────────────────────────

  const handleSaveConfig = useCallback(
    async (
      updated: Partial<SoilDeviceConfig>,
      identity?: DeviceIdentityInput
    ) => {
      const merged = { ...config, ...updated };
      setConfig(merged);
      await fetch("/api/v1/device/config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...merged,
          device_id: DEFAULT_DEVICE_ID,
          device_identity: identity,
        }),
      });
      await fetchHardwareData();
    },
    [config, fetchHardwareData]
  );

  const handleAcknowledgeAlert = useCallback(
    async (id: number) => {
      await supabase
        .from("soil_alerts")
        .update({ acknowledged: true })
        .eq("id", id);
      await fetchHardwareData();
    },
    [fetchHardwareData]
  );

  // ─── Derived Non-Stale Hardware Selectors ─────────────────────────────────
  // Cegah menampilkan data lama seolah-olah real-time ketika ESP32 sedang offline
  const activeLatest =
    liveDeviceStatus.esp32_status === "online" ? liveLatest : null;
  const activeHistory = liveHistory;
  const activeDeviceStatus = liveDeviceStatus;
  const activeAlerts = liveAlerts;
  const unacknowledgedCount = activeAlerts.filter(
    (a) => !a.acknowledged
  ).length;

  return {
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
  };
}
