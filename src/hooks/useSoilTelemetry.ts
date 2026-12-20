"use client";

/**
 * Custom Hook: useSoilTelemetry
 * Mengelola state telemetri perangkat keras nyata (is_demo: false), status ESP32-S3,
 * langganan Supabase Realtime + fallback anti-freeze per perangkat aktif,
 * konfigurasi perangkat, dan alarm dengan autentikasi JWT multi-tenant.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { getAuthBrowserClient } from "@/lib/auth-client";
import { effectiveBatteryConfig } from "@/lib/battery";
import { DEFAULT_CONFIG } from "@/lib/default-config";
import { freshnessMs } from "@/lib/freshness";
import { DEFAULT_DEVICE_ID } from "@/lib/supabase";
import {
  NavSection,
  SoilAlertRecord,
  SoilDeviceConfig,
  SoilDeviceStatus,
  SoilTelemetryRecord,
  TimeRangeOption,
} from "@/lib/types";

// ─── Helpers ────────────────────────────────────────────────────────────────

const CLIENT_MIN_STALE_MS = 30_000;

function isClientTimestampStale(
  isoTs: string | null | undefined,
  maxAgeMs = CLIENT_MIN_STALE_MS
): boolean {
  if (!isoTs) return true;
  const parsed = new Date(isoTs).getTime();
  if (!Number.isFinite(parsed) || parsed <= 0) return true;
  return Date.now() - parsed > maxAgeMs;
}

function createInitialDeviceStatus(deviceId: string): SoilDeviceStatus {
  return {
    device_id: deviceId,
    name: `Smart Soil Station (${deviceId})`,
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
}

// ─── Types ──────────────────────────────────────────────────────────────────

export interface DeviceIdentityInput {
  name: string;
  location: string;
  firmware_version: string;
}

interface UseSoilTelemetryOptions {
  selectedRange: TimeRangeOption;
  activeNav: NavSection;
  activeDeviceId?: string | null;
  accessToken?: string | null;
}

// ─── Hook Implementation ────────────────────────────────────────────────────

export function useSoilTelemetry({
  selectedRange,
  activeNav,
  activeDeviceId = DEFAULT_DEVICE_ID,
  accessToken = null,
}: UseSoilTelemetryOptions) {
  const targetDeviceId = activeDeviceId || "";

  const [config, setConfig] = useState<SoilDeviceConfig>(() => ({
    ...DEFAULT_CONFIG,
    device_id: targetDeviceId || DEFAULT_DEVICE_ID,
  }));
  const [liveLatest, setLiveLatest] = useState<SoilTelemetryRecord | null>(null);
  const [liveHistory, setLiveHistory] = useState<SoilTelemetryRecord[]>([]);
  const [liveDeviceStatus, setLiveDeviceStatus] = useState<SoilDeviceStatus>(() =>
    createInitialDeviceStatus(targetDeviceId || DEFAULT_DEVICE_ID)
  );
  const [liveAlerts, setLiveAlerts] = useState<SoilAlertRecord[]>([]);
  const [loadingData, setLoadingData] = useState(false);

  const maxAge = useRef(30000);
  maxAge.current = freshnessMs(config.send_interval_sec);
  const activeDeviceRef = useRef<string>(targetDeviceId);
  activeDeviceRef.current = targetDeviceId;

  // Reset state immediately when activeDeviceId changes or auth is cleared
  useEffect(() => {
    setLiveLatest(null);
    setLiveHistory([]);
    setLiveAlerts([]);
    setLiveDeviceStatus(createInitialDeviceStatus(targetDeviceId || DEFAULT_DEVICE_ID));
    setConfig({
      ...DEFAULT_CONFIG,
      device_id: targetDeviceId || DEFAULT_DEVICE_ID,
    });
    if (!accessToken || !targetDeviceId) {
      setLoadingData(false);
    }
  }, [targetDeviceId, accessToken]);

  // ─── REST API & Supabase Initial / Manual Sync ────────────────────────────

  const fetchHardwareData = useCallback(async () => {
    if (!accessToken || !targetDeviceId) {
      setLoadingData(false);
      return;
    }

    const requestDeviceId = targetDeviceId;
    setLoadingData(true);

    try {
      const authHeaders = {
        Authorization: `Bearer ${accessToken}`,
      };
      const authClient = getAuthBrowserClient();
      const historyLimit = activeNav === "history" ? 200 : 60;
      const encodedId = encodeURIComponent(requestDeviceId);

      const [latestRes, historyRes, statusRes, configRes, alertsRes] = await Promise.all([
        fetch(`/api/v1/telemetry/latest?device_id=${encodedId}&is_demo=false`, {
          headers: authHeaders,
        }),
        fetch(
          `/api/v1/telemetry/history?device_id=${encodedId}&range=${selectedRange}&limit=${historyLimit}&is_demo=false`,
          { headers: authHeaders }
        ),
        fetch(`/api/v1/device/status?device_id=${encodedId}`, {
          headers: authHeaders,
        }),
        fetch(`/api/v1/device/config?device_id=${encodedId}`, {
          headers: authHeaders,
        }),
        authClient
          .from("soil_alerts")
          .select("*")
          .eq("device_id", requestDeviceId)
          .eq("is_demo", false)
          .order("ts", { ascending: false })
          .limit(20),
      ]);

      // Ignore stale responses if the user switched devices while fetching
      if (activeDeviceRef.current !== requestDeviceId) {
        return;
      }

      if (latestRes.ok) {
        const latestJson = await latestRes.json();
        const row = latestJson.telemetry as SoilTelemetryRecord | null;
        if (!latestJson.is_stale && row) {
          setLiveLatest(row);
        } else {
          setLiveLatest(null);
        }
      }

      if (historyRes.ok) {
        const histJson = await historyRes.json();
        setLiveHistory(histJson.records || []);
      } else if (historyRes.status === 403) {
        setLiveHistory([]);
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
      if (activeDeviceRef.current === requestDeviceId) {
        setLoadingData(false);
      }
    }
  }, [selectedRange, activeNav, targetDeviceId, accessToken]);

  useEffect(() => {
    fetchHardwareData();
  }, [fetchHardwareData]);

  // ─── Supabase Realtime Stream & Anti-Freeze Fallback ──────────────────────

  useEffect(() => {
    if (!accessToken || !targetDeviceId) {
      return;
    }

    const authClient = getAuthBrowserClient();
    authClient.realtime.setAuth(accessToken);

    let lastRealtimeMs = Date.now();
    const channelName = `soil-realtime-${targetDeviceId}`;

    const channel = authClient
      .channel(channelName)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "soil_telemetry",
          filter: `device_id=eq.${targetDeviceId}`,
        },
        (payload) => {
          const newRow = payload.new as SoilTelemetryRecord;
          if (
            !newRow.is_demo &&
            newRow.device_id === targetDeviceId &&
            !isClientTimestampStale(newRow.ts, maxAge.current)
          ) {
            lastRealtimeMs = Date.now();
            setLiveLatest(newRow);
            setLiveHistory((prev) => [...prev.slice(-119), newRow]);
            setLiveDeviceStatus((prev) => ({
              ...prev,
              esp32_status: "online",
              modem_status: "connected",
              last_seen: newRow.ts,
              is_stale: false,
              sensor_ph_status: newRow.sensor_status?.ph || prev.sensor_ph_status,
              sensor_dms_status: newRow.sensor_status?.dms || prev.sensor_dms_status,
              sensor_temp_status: newRow.sensor_status?.temperature || prev.sensor_temp_status,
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
          filter: `device_id=eq.${targetDeviceId}`,
        },
        (payload) => {
          const d = payload.new as Partial<SoilDeviceStatus>;
          if (d.device_id === targetDeviceId) {
            setLiveDeviceStatus((prev) => {
              const nextLastSeen = d.last_seen !== undefined ? d.last_seen : prev.last_seen;
              const stale = isClientTimestampStale(nextLastSeen, maxAge.current);
              return {
                ...prev,
                ...(d.name !== undefined ? { name: d.name } : {}),
                ...(d.location !== undefined ? { location: d.location } : {}),
                ...(d.firmware_version !== undefined
                  ? { firmware_version: d.firmware_version }
                  : {}),
                esp32_status: stale ? "offline" : (d.esp32_status ?? prev.esp32_status),
                modem_status: stale ? "disconnected" : (d.modem_status ?? prev.modem_status),
                ...(d.signal_rssi !== undefined
                  ? { signal_rssi: stale ? null : d.signal_rssi }
                  : {}),
                ...(d.modem_quota_mb !== undefined ? { modem_quota_mb: d.modem_quota_mb } : {}),
                ...(d.modem_credit_rp !== undefined ? { modem_credit_rp: d.modem_credit_rp } : {}),
                ...(d.buzzer_active !== undefined
                  ? { buzzer_active: stale ? false : d.buzzer_active }
                  : {}),
                ...(d.sensor_ph_status !== undefined
                  ? { sensor_ph_status: d.sensor_ph_status }
                  : {}),
                ...(d.sensor_dms_status !== undefined
                  ? { sensor_dms_status: d.sensor_dms_status }
                  : {}),
                ...(d.sensor_temp_status !== undefined
                  ? { sensor_temp_status: d.sensor_temp_status }
                  : {}),
                ...(d.uptime_seconds !== undefined ? { uptime_seconds: d.uptime_seconds } : {}),
                last_seen: nextLastSeen,
                is_stale: stale,
              };
            });
          }
        }
      )
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "soil_alerts",
          filter: `device_id=eq.${targetDeviceId}`,
        },
        (payload) => {
          const newAlert = payload.new as SoilAlertRecord;
          if (!newAlert.is_demo && newAlert.device_id === targetDeviceId) {
            setLiveAlerts((prev) => {
              if (prev.some((item) => item.id === newAlert.id)) return prev;
              return [newAlert, ...prev].slice(0, 20);
            });
          }
        }
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "soil_alerts",
          filter: `device_id=eq.${targetDeviceId}`,
        },
        (payload) => {
          const updatedAlert = payload.new as SoilAlertRecord;
          if (!updatedAlert.is_demo && updatedAlert.device_id === targetDeviceId) {
            setLiveAlerts((prev) =>
              prev.map((item) => (item.id === updatedAlert.id ? updatedAlert : item))
            );
          }
        }
      )
      .subscribe();

    // Fallback ringan hanya jika tab aktif & WebSocket belum menerima paket > 4 detik
    const fallbackTimer = setInterval(async () => {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") {
        return;
      }
      if (Date.now() - lastRealtimeMs < 4000) return;

      try {
        const encodedId = encodeURIComponent(targetDeviceId);
        const res = await fetch(`/api/v1/telemetry/latest?device_id=${encodedId}&is_demo=false`, {
          cache: "no-store",
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
        });
        if (!res.ok) return;
        const json = await res.json();
        if (activeDeviceRef.current !== targetDeviceId) return;

        const latestRow = json.telemetry as SoilTelemetryRecord | null;
        const isStale =
          Boolean(json.is_stale) ||
          !latestRow ||
          isClientTimestampStale(latestRow.ts, maxAge.current);

        if (isStale || !latestRow) {
          setLiveLatest((prev) => (prev === null ? prev : null));
          setLiveDeviceStatus((prev) => {
            if (
              prev.esp32_status === "offline" &&
              prev.modem_status === "disconnected" &&
              prev.is_stale === true
            ) {
              return prev;
            }
            return {
              ...prev,
              esp32_status: "offline",
              modem_status: "disconnected",
              buzzer_active: false,
              is_stale: true,
            };
          });
          return;
        }

        setLiveLatest((prev) => {
          if (prev?.ts === latestRow.ts) return prev;
          setLiveHistory((h) =>
            h[h.length - 1]?.ts === latestRow.ts ? h : [...h.slice(-119), latestRow]
          );
          return latestRow;
        });
        setLiveDeviceStatus((prev) => ({
          ...prev,
          esp32_status: "online",
          modem_status: "connected",
          last_seen: latestRow.ts,
          is_stale: false,
          sensor_ph_status: latestRow.sensor_status?.ph || prev.sensor_ph_status,
          sensor_dms_status: latestRow.sensor_status?.dms || prev.sensor_dms_status,
          sensor_temp_status: latestRow.sensor_status?.temperature || prev.sensor_temp_status,
        }));
      } catch {
        // Abaikan jika jaringan sementara offline
      }
    }, 3500);

    const alertTimer = setInterval(async () => {
      if (document.hidden) return;
      const { data } = await authClient
        .from("soil_alerts")
        .select("*")
        .eq("device_id", targetDeviceId)
        .eq("is_demo", false)
        .order("ts", { ascending: false })
        .limit(20);
      if (data && activeDeviceRef.current === targetDeviceId) setLiveAlerts(data);
    }, 30000);
    return () => {
      clearInterval(alertTimer);
      clearInterval(fallbackTimer);
      authClient.removeChannel(channel);
    };
  }, [targetDeviceId, accessToken]);

  // ─── Actions & Mutations ──────────────────────────────────────────────────

  const handleSaveConfig = useCallback(
    async (updated: Partial<SoilDeviceConfig>, identity?: DeviceIdentityInput) => {
      if (!accessToken || !targetDeviceId) return;
      const merged = { ...config, ...updated, device_id: targetDeviceId };
      const response = await fetch("/api/v1/device/config", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          ...merged,
          device_id: targetDeviceId,
          device_identity: identity,
        }),
      });
      const result = await response.json();
      if (!response.ok || !result.config)
        throw new Error(result.error || "Gagal menyimpan konfigurasi");
      if (activeDeviceRef.current !== targetDeviceId) return;
      setConfig(result.config);
      await fetchHardwareData();
    },
    [config, fetchHardwareData, targetDeviceId, accessToken]
  );

  const handleAcknowledgeAlert = useCallback(
    async (id: number) => {
      if (!accessToken || !targetDeviceId) return;
      const authClient = getAuthBrowserClient();
      const { error } = await authClient
        .from("soil_alerts")
        .update({ acknowledged: true })
        .eq("id", id)
        .eq("device_id", targetDeviceId)
        .select("id")
        .single();
      if (error) {
        window.alert("Konfirmasi alarm gagal. Silakan coba lagi.");
        return;
      }
      await fetchHardwareData();
    },
    [fetchHardwareData, targetDeviceId, accessToken]
  );

  // ─── Derived Non-Stale Hardware Selectors ─────────────────────────────────
  // Cegah menampilkan data lama seolah-olah real-time ketika ESP32 sedang offline
  const isCurrentlyFresh =
    liveDeviceStatus.esp32_status === "online" &&
    !liveDeviceStatus.is_stale &&
    liveLatest !== null &&
    !isClientTimestampStale(liveLatest.ts, maxAge.current);
  const activeLatest = isCurrentlyFresh ? liveLatest : null;
  const activeHistory = liveHistory;
  const activeDeviceStatus = liveDeviceStatus;
  const activeAlerts = liveAlerts;
  const unacknowledgedCount = activeAlerts.filter((a) => !a.acknowledged).length;

  const reportedProfile = activeLatest?.sensor_status?.battery_profile;
  const displayConfig = useMemo(
    () => effectiveBatteryConfig(config, reportedProfile), [config, reportedProfile]
  );

  return {
    config: displayConfig,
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
