"use client";

/**
 * Komponen Utama: OwnerAdminView
 * Panel Admin Pemilik (Owner SaaS) untuk provisioning unit baru (SOIL-002, dst.),
 * generator API Key & PIN Aktivasi 6 Digit, cetak Kartu Aktivasi Pembeli (A6/PDF)
 * beserta snippet `firmware_config.h`, manajemen langganan Pro (+1/3/12 bulan),
 * dan reset kepemilikan unit pelanggan.
 */

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CalendarPlus,
  Check,
  CheckCircle2,
  Copy,
  Cpu,
  Crown,
  Eye,
  EyeOff,
  FileCode2,
  KeyRound,
  Layers,
  MapPin,
  Phone,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  UserCheck,
  UserX,
  Wifi,
  WifiOff,
  X,
} from "lucide-react";

import type { AdminDeviceSummary } from "@/lib/types";
import { AdminWaAndLeadsSection } from "@/components/admin/AdminWaAndLeadsSection";

// ─── Props & Local Types ─────────────────────────────────────────────────────

export interface OwnerAdminViewProps {
  accessToken: string;
  onDevicesChanged?: () => Promise<void> | void;
}

type StatusFilter = "all" | "online" | "claimed" | "unclaimed" | "pro";
type ExtendDays = 30 | 90 | 365;

interface FeedbackBanner {
  type: "success" | "error";
  message: string;
}

// ─── Pure Helpers ────────────────────────────────────────────────────────────

function suggestNextDeviceNumber(devices: AdminDeviceSummary[]): number {
  let maxNum = 1;
  for (const device of devices) {
    const match = /^SOIL-(\d+)$/i.exec(device.device_id.trim());
    if (match) {
      const parsed = Number.parseInt(match[1], 10);
      if (Number.isFinite(parsed) && parsed > maxNum) {
        maxNum = parsed;
      }
    }
  }
  return devices.length === 0 ? 1 : maxNum + 1;
}

function formatDeviceIdFromNumber(num: number): string {
  return `SOIL-${String(num).padStart(3, "0")}`;
}

function formatDateId(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function formatDateTimeId(iso: string | null): string {
  if (!iso) return "Belum pernah terhubung";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatRelativeTime(iso: string | null): string {
  if (!iso) return "Belum ada data";
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return "—";
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return `${diffSec} dtk lalu`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} mnt lalu`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour} jam lalu`;
  const diffDay = Math.floor(diffHour / 24);
  return `${diffDay} hari lalu`;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function buildFirmwareSnippet(device: AdminDeviceSummary): string {
  return `#define DEVICE_ID  "${device.device_id}"\n#define API_KEY    "${device.api_key}"`;
}

function buildPrintableA6Html(
  device: AdminDeviceSummary,
  includeFirmwareSnippet: boolean
): string {
  const safeId = escapeHtml(device.device_id);
  const safeName = escapeHtml(device.name || "Smart Soil Station");
  const safePin = escapeHtml(device.claim_pin || "SUDAH DIKLAIM");
  const safeApiKey = escapeHtml(device.api_key || "");
  const snippetHtml = includeFirmwareSnippet
    ? `
      <div class="tech-box">
        <div class="tech-title">Snippet Teknisi — firmware_config.h</div>
        <pre>#define DEVICE_ID  "${safeId}"\n#define API_KEY    "${safeApiKey}"</pre>
      </div>
    `
    : "";

  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <title>Kartu Aktivasi ${safeId} — Smart Soil Monitoring IoT</title>
  <style>
    @page {
      size: A6 portrait;
      margin: 8mm;
    }
    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      color: #0f172a;
      background: #ffffff;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .card {
      width: 100%;
      border: 1.5px solid #059669;
      border-radius: 10px;
      padding: 10px 11px;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .header {
      border-bottom: 1.5px solid #e2e8f0;
      padding-bottom: 6px;
    }
    .brand {
      font-size: 11px;
      font-weight: 800;
      color: #047857;
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }
    .station {
      font-size: 9.5px;
      color: #475569;
      margin-top: 2px;
    }
    .grid-codes {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 7px;
    }
    .code-box {
      background: #f8fafc;
      border: 1px solid #cbd5e1;
      border-radius: 7px;
      padding: 6px 8px;
      text-align: center;
    }
    .code-box.pin {
      background: #ecfdf5;
      border-color: #6ee7b7;
    }
    .code-label {
      font-size: 8px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: #475569;
      margin-bottom: 3px;
    }
    .code-value {
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 15px;
      font-weight: 800;
      letter-spacing: 0.08em;
      color: #0f172a;
    }
    .code-box.pin .code-value {
      color: #065f46;
      letter-spacing: 0.14em;
    }
    .guide {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 7px;
      padding: 7px 9px;
    }
    .guide-title {
      font-size: 9px;
      font-weight: 700;
      color: #0f172a;
      margin-bottom: 4px;
    }
    .guide ol {
      padding-left: 14px;
      font-size: 8.2px;
      line-height: 1.42;
      color: #334155;
    }
    .guide li + li {
      margin-top: 2.5px;
    }
    .mono {
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-weight: 700;
      color: #0f172a;
    }
    .tech-box {
      border: 1px dashed #94a3b8;
      border-radius: 7px;
      padding: 6px 8px;
      background: #f1f5f9;
    }
    .tech-title {
      font-size: 7.5px;
      font-weight: 700;
      text-transform: uppercase;
      color: #475569;
      margin-bottom: 3px;
    }
    .tech-box pre {
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 7.2px;
      line-height: 1.35;
      color: #0f172a;
      white-space: pre-wrap;
      word-break: break-all;
    }
    .footer {
      font-size: 7.5px;
      color: #64748b;
      text-align: center;
      border-top: 1px solid #e2e8f0;
      padding-top: 5px;
    }
  </style>
</head>
<body>
  <div class="card">
    <div class="header">
      <div class="brand">Smart Soil Monitoring IoT — Kartu Aktivasi Stasiun</div>
      <div class="station">${safeName}</div>
    </div>

    <div class="grid-codes">
      <div class="code-box">
        <div class="code-label">Device ID</div>
        <div class="code-value">${safeId}</div>
      </div>
      <div class="code-box pin">
        <div class="code-label">PIN Aktivasi 6 Digit</div>
        <div class="code-value">${safePin}</div>
      </div>
    </div>

    <div class="guide">
      <div class="guide-title">Panduan Singkat Aktivasi &amp; WiFi SmartSoil-Setup</div>
      <ol>
        <li>Nyalakan unit, sambungkan HP ke WiFi <span class="mono">SmartSoil-Setup</span> (buka <span class="mono">192.168.4.1</span>) bila memakai WiFi, atau pastikan kartu SIM 4G LTE terpasang.</li>
        <li>Buka web dashboard, Daftar / Masuk akun pelanggan.</li>
        <li>Klik <strong>+ Klaim Alat Baru</strong>, masukkan <span class="mono">Device ID</span> &amp; <span class="mono">PIN 6 Digit</span> di atas (otomatis bonus <strong>Paket Pro 90 Hari</strong>).</li>
      </ol>
    </div>

    ${snippetHtml}

    <div class="footer">
      Simpan kartu ini untuk aktivasi &amp; verifikasi kepemilikan stasiun.
    </div>
  </div>
  <script>
    window.addEventListener("load", function () {
      setTimeout(function () {
        window.focus();
        window.print();
      }, 180);
    });
  </script>
</body>
</html>`;
}

// ─── Main Component ──────────────────────────────────────────────────────────

export function OwnerAdminView({
  accessToken,
  onDevicesChanged,
}: OwnerAdminViewProps) {
  const [devices, setDevices] = useState<AdminDeviceSummary[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<FeedbackBanner | null>(null);

  // Generator Stok Unit Baru
  const [deviceIdInput, setDeviceIdInput] = useState<string>("");
  const [deviceIdTouched, setDeviceIdTouched] = useState<boolean>(false);
  const [stationNameInput, setStationNameInput] = useState<string>("");
  const [stationNameTouched, setStationNameTouched] = useState<boolean>(false);
  const [locationInput, setLocationInput] = useState<string>(
    "Stok Gudang / Siap Kirim"
  );
  const [creating, setCreating] = useState<boolean>(false);
  const [lastCreatedDevice, setLastCreatedDevice] =
    useState<AdminDeviceSummary | null>(null);

  // Filter & Pencarian Tabel
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");

  // Status Aksi per Device & Copy Feedback
  const [busyDeviceId, setBusyDeviceId] = useState<string | null>(null);
  const [revealedApiKeys, setRevealedApiKeys] = useState<Record<string, boolean>>(
    {}
  );
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Modal Kartu A6 & Modal Konfirmasi Reset Kepemilikan
  const [cardModalDevice, setCardModalDevice] =
    useState<AdminDeviceSummary | null>(null);
  const [includeSnippetInPrint, setIncludeSnippetInPrint] =
    useState<boolean>(true);
  const [resetTargetDevice, setResetTargetDevice] =
    useState<AdminDeviceSummary | null>(null);

  const showFeedback = useCallback(
    (type: "success" | "error", message: string) => {
      setFeedback({ type, message });
    },
    []
  );

  useEffect(() => {
    if (!feedback) return;
    const timer = setTimeout(() => setFeedback(null), 6000);
    return () => clearTimeout(timer);
  }, [feedback]);

  const handleCopy = useCallback(
    async (label: string, value: string, keyId: string) => {
      try {
        await navigator.clipboard.writeText(value);
        setCopiedKey(keyId);
        setTimeout(() => {
          setCopiedKey((prev) => (prev === keyId ? null : prev));
        }, 2000);
        showFeedback("success", `${label} berhasil disalin ke clipboard.`);
      } catch {
        showFeedback(
          "error",
          `Gagal menyalin ${label}. Salin secara manual dari kotak teks.`
        );
      }
    },
    [showFeedback]
  );

  // ─── Fetch Daftar Perangkat Admin ──────────────────────────────────────────

  const fetchDevices = useCallback(
    async (silent = false) => {
      if (!accessToken) {
        setLoading(false);
        return;
      }
      if (silent) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      try {
        const res = await fetch("/api/v1/admin/devices", {
          method: "GET",
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
          cache: "no-store",
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(
            json?.error || `Gagal memuat daftar unit admin (HTTP ${res.status})`
          );
        }
        const list: AdminDeviceSummary[] = Array.isArray(json.devices)
          ? json.devices
          : [];
        setDevices(list);
      } catch (err: unknown) {
        showFeedback(
          "error",
          err instanceof Error
            ? err.message
            : "Terjadi kesalahan saat mengambil data unit admin."
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [accessToken, showFeedback]
  );

  useEffect(() => {
    void fetchDevices(false);
  }, [fetchDevices]);

  // Auto-suggest next SOIL-XXX & Nama Stasiun saat daftar perangkat berubah
  const suggestedNextNumber = useMemo(
    () => suggestNextDeviceNumber(devices),
    [devices]
  );
  const suggestedDeviceId = useMemo(
    () => formatDeviceIdFromNumber(suggestedNextNumber),
    [suggestedNextNumber]
  );
  const suggestedStationName = useMemo(
    () => `Smart Soil Station #${suggestedNextNumber}`,
    [suggestedNextNumber]
  );

  useEffect(() => {
    if (!deviceIdTouched) {
      setDeviceIdInput(suggestedDeviceId);
    }
  }, [deviceIdTouched, suggestedDeviceId]);

  useEffect(() => {
    if (!stationNameTouched) {
      setStationNameInput(suggestedStationName);
    }
  }, [stationNameTouched, suggestedStationName]);

  // ─── KPI Metrics ───────────────────────────────────────────────────────────

  const kpi = useMemo(() => {
    const total = devices.length;
    const online = devices.filter(
      (d) => d.esp32_status === "online" && !d.is_stale
    ).length;
    const claimed = devices.filter((d) => Boolean(d.owner_user_id)).length;
    const proActive = devices.filter((d) => d.is_pro_active).length;
    return {
      total,
      online,
      claimed,
      unclaimed: total - claimed,
      proActive,
    };
  }, [devices]);

  // ─── Filtered Devices ──────────────────────────────────────────────────────

  const filteredDevices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return devices.filter((d) => {
      if (statusFilter === "online") {
        if (!(d.esp32_status === "online" && !d.is_stale)) return false;
      } else if (statusFilter === "claimed") {
        if (!d.owner_user_id) return false;
      } else if (statusFilter === "unclaimed") {
        if (d.owner_user_id) return false;
      } else if (statusFilter === "pro") {
        if (!d.is_pro_active) return false;
      }

      if (!q) return true;
      return (
        d.device_id.toLowerCase().includes(q) ||
        d.name.toLowerCase().includes(q) ||
        d.location.toLowerCase().includes(q) ||
        (d.owner_full_name ?? "").toLowerCase().includes(q) ||
        (d.owner_email ?? "").toLowerCase().includes(q) ||
        (d.owner_phone_wa ?? "").toLowerCase().includes(q)
      );
    });
  }, [devices, searchQuery, statusFilter]);

  // ─── Action Handlers ───────────────────────────────────────────────────────

  const handleCreateUnit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = stationNameInput.trim() || suggestedStationName;
    const trimmedLocation =
      locationInput.trim() || "Stok Gudang / Siap Kirim";
    const trimmedDeviceId = deviceIdInput.trim().toUpperCase();

    setCreating(true);
    try {
      const payload: {
        action: "create";
        device_id?: string;
        name: string;
        location: string;
      } = {
        action: "create",
        name: trimmedName,
        location: trimmedLocation,
      };
      if (trimmedDeviceId) {
        payload.device_id = trimmedDeviceId;
      }

      const res = await fetch("/api/v1/admin/devices", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json?.device) {
        throw new Error(
          json?.error || `Gagal membuat unit baru (HTTP ${res.status})`
        );
      }

      const created: AdminDeviceSummary = json.device;
      setLastCreatedDevice(created);
      setDeviceIdTouched(false);
      setStationNameTouched(false);
      setLocationInput("Stok Gudang / Siap Kirim");
      showFeedback(
        "success",
        `Unit ${created.device_id} berhasil dibuat dengan API Key & PIN 6 Digit (${created.claim_pin ?? "—"}).`
      );
      await fetchDevices(true);
      await onDevicesChanged?.();
    } catch (err: unknown) {
      showFeedback(
        "error",
        err instanceof Error ? err.message : "Gagal membuat unit perangkat baru."
      );
    } finally {
      setCreating(false);
    }
  };

  const handleExtendSubscription = async (
    device: AdminDeviceSummary,
    days: ExtendDays
  ) => {
    setBusyDeviceId(device.device_id);
    try {
      const res = await fetch("/api/v1/admin/devices", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          action: "extend_subscription",
          device_id: device.device_id,
          days,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          json?.error ||
            `Gagal memperpanjang langganan ${device.device_id} (HTTP ${res.status})`
        );
      }

      const updated: AdminDeviceSummary | undefined = json?.device;
      if (updated) {
        setDevices((prev) =>
          prev.map((d) => (d.device_id === updated.device_id ? updated : d))
        );
        if (lastCreatedDevice?.device_id === updated.device_id) {
          setLastCreatedDevice(updated);
        }
        if (cardModalDevice?.device_id === updated.device_id) {
          setCardModalDevice(updated);
        }
      } else {
        await fetchDevices(true);
      }

      showFeedback(
        "success",
        `Paket Pro ${device.device_id} berhasil diperpanjang +${days} hari.`
      );
      await onDevicesChanged?.();
    } catch (err: unknown) {
      showFeedback(
        "error",
        err instanceof Error
          ? err.message
          : "Gagal memperpanjang masa aktif langganan."
      );
    } finally {
      setBusyDeviceId(null);
    }
  };

  const handleConfirmResetOwnership = async () => {
    if (!resetTargetDevice) return;
    const target = resetTargetDevice;
    setBusyDeviceId(target.device_id);
    try {
      const res = await fetch("/api/v1/admin/devices", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          action: "reset_ownership",
          device_id: target.device_id,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          json?.error ||
            `Gagal mereset kepemilikan ${target.device_id} (HTTP ${res.status})`
        );
      }

      const updated: AdminDeviceSummary | undefined = json?.device;
      if (updated) {
        setDevices((prev) =>
          prev.map((d) => (d.device_id === updated.device_id ? updated : d))
        );
        if (lastCreatedDevice?.device_id === updated.device_id) {
          setLastCreatedDevice(updated);
        }
        if (cardModalDevice?.device_id === updated.device_id) {
          setCardModalDevice(updated);
        }
      } else {
        await fetchDevices(true);
      }

      setResetTargetDevice(null);
      showFeedback(
        "success",
        `Kepemilikan ${target.device_id} berhasil direset. PIN aktivasi baru siap digunakan pembeli berikutnya.`
      );
      await onDevicesChanged?.();
    } catch (err: unknown) {
      showFeedback(
        "error",
        err instanceof Error
          ? err.message
          : "Gagal mereset kepemilikan perangkat."
      );
    } finally {
      setBusyDeviceId(null);
    }
  };

  const handlePrintA6Card = (device: AdminDeviceSummary) => {
    const html = buildPrintableA6Html(device, includeSnippetInPrint);
    const printWin = window.open(
      "",
      "_blank",
      "noopener,noreferrer,width=520,height=740"
    );
    if (printWin) {
      printWin.document.open();
      printWin.document.write(html);
      printWin.document.close();
      return;
    }
    // Fallback bila popup diblokir browser
    window.print();
  };

  const toggleRevealApiKey = (deviceId: string) => {
    setRevealedApiKeys((prev) => ({
      ...prev,
      [deviceId]: !prev[deviceId],
    }));
  };

  // ─── Render ────────────────────────────────────────────────────────────────

  return (
    <div className="space-y-6">
      {/* Header Panel Owner Admin */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold uppercase tracking-wider">
            <ShieldCheck className="w-3.5 h-3.5" />
            Owner Admin &amp; Provisioning Console
          </div>
          <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
            Manajemen Stok Unit, Pelanggan, &amp; Langganan Pro
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Buat unit baru sebelum pengiriman, generate API Key &amp; PIN 6
            Digit, cetak Kartu Aktivasi A6, dan kelola masa aktif paket
            pelanggan.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void fetchDevices(true)}
          disabled={refreshing || loading}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 transition disabled:opacity-50"
        >
          <RefreshCw
            className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`}
          />
          Muat Ulang Data
        </button>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          role="status"
          className={`rounded-2xl border px-4 py-3 text-xs font-medium flex items-center justify-between gap-3 ${
            feedback.type === "success"
              ? "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200"
              : "bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200"
          }`}
        >
          <div className="flex items-center gap-2.5">
            {feedback.type === "success" ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600 dark:text-rose-400" />
            )}
            <span>{feedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="p-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/10"
            aria-label="Tutup notifikasi"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* 1. KPI Summary Bar */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Total Unit Alat
            </span>
            <Layers className="w-4 h-4 text-sky-500" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-slate-900 dark:text-white">
            {loading ? "…" : kpi.total}
          </div>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            {kpi.unclaimed} unit siap kirim / belum diklaim
          </p>
        </div>

        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Unit Online
            </span>
            <Wifi className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-emerald-600 dark:text-emerald-400">
            {loading ? "…" : kpi.online}
          </div>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            ESP32-S3 aktif &amp; data segar
          </p>
        </div>

        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Unit Terklaim Pelanggan
            </span>
            <UserCheck className="w-4 h-4 text-indigo-500" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-slate-900 dark:text-white">
            {loading ? "…" : kpi.claimed}
          </div>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            Terhubung ke akun pelanggan
          </p>
        </div>

        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Unit Pro Aktif
            </span>
            <Crown className="w-4 h-4 text-amber-500" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-amber-600 dark:text-amber-400">
            {loading ? "…" : kpi.proActive}
          </div>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            AI Advisor &amp; ekspor penuh aktif
          </p>
        </div>
      </div>

      {/* 2. Generator Stok Unit Baru */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-base text-slate-900 dark:text-white">
                Generator Stok Unit Baru (Provisioning Pabrik)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Otomatis membuat{" "}
                <span className="font-mono font-semibold">api_key</span> untuk
                firmware ESP32-S3 dan{" "}
                <span className="font-mono font-semibold">PIN 6 Digit</span>{" "}
                untuk kartu aktivasi pembeli.
              </p>
            </div>
          </div>
          <span className="text-[11px] font-mono px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 self-start sm:self-auto">
            Saran Berikutnya: {suggestedDeviceId}
          </span>
        </div>

        <form onSubmit={handleCreateUnit} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Device ID (Opsional / Otomatis)
              </label>
              <input
                type="text"
                value={deviceIdInput}
                onChange={(e) => {
                  setDeviceIdTouched(true);
                  setDeviceIdInput(e.target.value.toUpperCase());
                }}
                placeholder={suggestedDeviceId}
                className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white font-mono uppercase focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
              />
              <p className="mt-1 text-[11px] text-slate-400">
                Kosongkan untuk auto-generate ID berikutnya.
              </p>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Nama Stasiun <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                value={stationNameInput}
                onChange={(e) => {
                  setStationNameTouched(true);
                  setStationNameInput(e.target.value);
                }}
                placeholder={suggestedStationName}
                className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Lokasi Awal <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                value={locationInput}
                onChange={(e) => setLocationInput(e.target.value)}
                placeholder="Stok Gudang / Siap Kirim"
                className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="submit"
              disabled={creating || !accessToken}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition disabled:opacity-50"
            >
              <Plus className="w-4 h-4" />
              {creating
                ? "Membuat Unit & Kredensial…"
                : "Buat Unit Baru & Generate API Key + PIN 6 Digit"}
            </button>
          </div>
        </form>

        {/* Highlight Kredensial Unit Baru Dibuat */}
        {lastCreatedDevice && (
          <div className="rounded-xl border border-emerald-300 dark:border-emerald-700/70 bg-emerald-50/70 dark:bg-emerald-950/30 p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-emerald-800 dark:text-emerald-200">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                Unit Baru Siap Diprogram &amp; Dikemas:{" "}
                <span className="font-mono px-2 py-0.5 rounded bg-emerald-600 text-white">
                  {lastCreatedDevice.device_id}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setCardModalDevice(lastCreatedDevice)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition self-start sm:self-auto"
              >
                <Printer className="w-3.5 h-3.5" />
                Cetak Kartu Aktivasi Pembeli (A6/PDF)
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800/60 p-3 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    PIN Aktivasi 6 Digit
                  </div>
                  <div className="font-mono text-base font-extrabold tracking-widest text-emerald-700 dark:text-emerald-300 mt-0.5">
                    {lastCreatedDevice.claim_pin ?? "—"}
                  </div>
                </div>
                {lastCreatedDevice.claim_pin && (
                  <button
                    type="button"
                    onClick={() =>
                      void handleCopy(
                        "PIN Aktivasi",
                        lastCreatedDevice.claim_pin!,
                        `new-pin-${lastCreatedDevice.device_id}`
                      )
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-semibold shrink-0"
                  >
                    {copiedKey === `new-pin-${lastCreatedDevice.device_id}` ? (
                      <Check className="w-3.5 h-3.5 text-emerald-500" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    Salin PIN
                  </button>
                )}
              </div>

              <div className="rounded-xl bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800/60 p-3 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    API Key Firmware ESP32-S3
                  </div>
                  <div className="font-mono text-xs font-semibold text-slate-800 dark:text-slate-200 truncate mt-0.5">
                    {lastCreatedDevice.api_key}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    void handleCopy(
                      "API Key",
                      lastCreatedDevice.api_key,
                      `new-api-${lastCreatedDevice.device_id}`
                    )
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-semibold shrink-0"
                >
                  {copiedKey === `new-api-${lastCreatedDevice.device_id}` ? (
                    <Check className="w-3.5 h-3.5 text-emerald-500" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  Salin Key
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 3. Tabel Daftar Semua Perangkat & Pelanggan */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div>
            <h3 className="font-bold text-base text-slate-900 dark:text-white">
              Daftar Seluruh Unit &amp; Pelanggan ({filteredDevices.length} /{" "}
              {devices.length})
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Pantau status hardware, klaim pelanggan, PIN aktivasi, dan
              perpanjang paket Pro secara instan.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            {/* Quick Filter Pills */}
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
              {(
                [
                  { id: "all", label: "Semua" },
                  { id: "online", label: "Online" },
                  { id: "claimed", label: "Terklaim" },
                  { id: "unclaimed", label: "Belum Diklaim" },
                  { id: "pro", label: "Pro Aktif" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`px-2.5 py-1.5 rounded-lg border transition ${
                    statusFilter === tab.id
                      ? "bg-emerald-600 text-white border-emerald-600"
                      : "bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Search Box */}
            <div className="relative min-w-[230px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari Device ID, nama, atau email..."
                className="w-full pl-8 pr-8 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  aria-label="Hapus pencarian"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 uppercase tracking-wider text-[11px]">
                <th className="py-3 pr-3">Device ID &amp; Nama</th>
                <th className="py-3 px-3">Pelanggan</th>
                <th className="py-3 px-3">Status Hardware</th>
                <th className="py-3 px-3">Langganan</th>
                <th className="py-3 px-3">PIN 6 Digit</th>
                <th className="py-3 pl-3 text-right">Aksi Cepat</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {loading ? (
                <tr>
                  <td
                    colSpan={6}
                    className="py-10 text-center text-slate-500 dark:text-slate-400"
                  >
                    Memuat daftar perangkat &amp; data pelanggan…
                  </td>
                </tr>
              ) : filteredDevices.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="py-10 text-center text-slate-500 dark:text-slate-400"
                  >
                    {devices.length === 0
                      ? "Belum ada unit perangkat terdaftar. Gunakan form di atas untuk membuat unit baru."
                      : "Tidak ada unit yang cocok dengan filter pencarian."}
                  </td>
                </tr>
              ) : (
                filteredDevices.map((device) => {
                  const isOnline =
                    device.esp32_status === "online" && !device.is_stale;
                  const isBusy = busyDeviceId === device.device_id;
                  const apiRevealed = Boolean(
                    revealedApiKeys[device.device_id]
                  );

                  return (
                    <tr
                      key={device.device_id}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 align-top"
                    >
                      {/* Kolom 1: Device ID, Nama, Lokasi, API Key */}
                      <td className="py-3.5 pr-3 min-w-[210px]">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono font-bold px-2 py-0.5 rounded-md bg-slate-900 dark:bg-slate-700 text-white text-[11px]">
                            {device.device_id}
                          </span>
                          <span className="font-semibold text-slate-900 dark:text-white">
                            {device.name}
                          </span>
                        </div>
                        <div className="mt-1 flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                          <MapPin className="w-3 h-3 shrink-0" />
                          <span className="truncate max-w-[200px]">
                            {device.location}
                          </span>
                        </div>
                        <div className="mt-1.5 flex items-center gap-1.5 text-[10px] text-slate-500 dark:text-slate-400">
                          <KeyRound className="w-3 h-3 shrink-0 text-slate-400" />
                          <span className="font-mono">
                            {apiRevealed
                              ? device.api_key
                              : `${device.api_key.slice(0, 10)}••••••`}
                          </span>
                          <button
                            type="button"
                            onClick={() => toggleRevealApiKey(device.device_id)}
                            className="p-0.5 rounded hover:bg-slate-200 dark:hover:bg-slate-700"
                            title={
                              apiRevealed
                                ? "Sembunyikan API Key"
                                : "Tampilkan API Key"
                            }
                          >
                            {apiRevealed ? (
                              <EyeOff className="w-3 h-3" />
                            ) : (
                              <Eye className="w-3 h-3" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void handleCopy(
                                `API Key ${device.device_id}`,
                                device.api_key,
                                `row-api-${device.device_id}`
                              )
                            }
                            className="p-0.5 rounded hover:bg-slate-200 dark:hover:bg-slate-700"
                            title="Salin API Key"
                          >
                            {copiedKey === `row-api-${device.device_id}` ? (
                              <Check className="w-3 h-3 text-emerald-500" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                          </button>
                        </div>
                      </td>

                      {/* Kolom 2: Pelanggan */}
                      <td className="py-3.5 px-3 min-w-[180px]">
                        {device.owner_user_id ? (
                          <div className="space-y-0.5">
                            <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                              <UserCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                              <span>
                                {device.owner_full_name || "Pelanggan Aktif"}
                              </span>
                            </div>
                            {device.owner_email && (
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 break-all">
                                {device.owner_email}
                              </div>
                            )}
                            {device.owner_phone_wa && (
                              <div className="inline-flex items-center gap-1 text-[11px] text-emerald-600 dark:text-emerald-400 font-mono">
                                <Phone className="w-3 h-3" />
                                {device.owner_phone_wa}
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/20">
                            <UserX className="w-3 h-3" />
                            Belum Diklaim
                          </span>
                        )}
                      </td>

                      {/* Kolom 3: Status Hardware */}
                      <td className="py-3.5 px-3 min-w-[165px]">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold ${
                              isOnline
                                ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                                : "bg-slate-200/80 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                            }`}
                          >
                            {isOnline ? (
                              <Wifi className="w-3 h-3" />
                            ) : (
                              <WifiOff className="w-3 h-3" />
                            )}
                            {isOnline ? "Online" : "Offline"}
                          </span>
                          {device.is_stale && device.last_seen && (
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-300">
                              Stale
                            </span>
                          )}
                        </div>
                        <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                          {formatRelativeTime(device.last_seen)}
                        </div>
                        <div className="text-[10px] text-slate-400 dark:text-slate-500">
                          {formatDateTimeId(device.last_seen)}
                        </div>
                        <div className="mt-1 inline-flex items-center gap-1 text-[10px] font-mono text-slate-400">
                          <Cpu className="w-3 h-3" />
                          {device.firmware_version || "v1.0.0"} · 4G:{" "}
                          {device.modem_status}
                        </div>
                      </td>

                      {/* Kolom 4: Status Langganan */}
                      <td className="py-3.5 px-3 min-w-[150px]">
                        <div className="flex items-center gap-1.5">
                          {device.is_pro_active ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                              <Crown className="w-3 h-3" />
                              PRO AKTIF
                            </span>
                          ) : (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold bg-slate-200/70 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                              BASIC
                            </span>
                          )}
                        </div>
                        <div className="mt-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                          {device.is_pro_active
                            ? `Sisa ${device.days_remaining} hari`
                            : "Tidak aktif (0 hari)"}
                        </div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400">
                          Exp: {formatDateId(device.pro_expires_at)}
                        </div>
                      </td>

                      {/* Kolom 5: PIN 6 Digit */}
                      <td className="py-3.5 px-3 min-w-[130px]">
                        {device.claim_pin ? (
                          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                            <span className="font-mono font-extrabold tracking-widest text-slate-900 dark:text-white">
                              {device.claim_pin}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                void handleCopy(
                                  `PIN ${device.device_id}`,
                                  device.claim_pin!,
                                  `row-pin-${device.device_id}`
                                )
                              }
                              className="p-0.5 rounded hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-300"
                              title="Salin PIN 6 Digit"
                            >
                              {copiedKey === `row-pin-${device.device_id}` ? (
                                <Check className="w-3.5 h-3.5 text-emerald-500" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        ) : (
                          <span className="text-[11px] text-slate-400 italic">
                            Terklaim
                          </span>
                        )}
                      </td>

                      {/* Kolom 6: Aksi Cepat */}
                      <td className="py-3.5 pl-3 min-w-[260px]">
                        <div className="flex flex-wrap justify-end gap-1.5">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              void handleExtendSubscription(device, 30)
                            }
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20 transition disabled:opacity-50"
                            title="Perpanjang Paket Pro +30 Hari"
                          >
                            <CalendarPlus className="w-3 h-3" />
                            +1 Bulan
                          </button>

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              void handleExtendSubscription(device, 90)
                            }
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20 transition disabled:opacity-50"
                            title="Perpanjang Paket Pro +90 Hari"
                          >
                            +3 Bulan
                          </button>

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              void handleExtendSubscription(device, 365)
                            }
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/20 transition disabled:opacity-50"
                            title="Perpanjang Paket Pro +365 Hari"
                          >
                            +1 Tahun
                          </button>

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setCardModalDevice(device)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold bg-sky-500/10 hover:bg-sky-500/20 text-sky-700 dark:text-sky-300 border border-sky-500/20 transition disabled:opacity-50"
                            title="Buka Kartu Aktivasi A6 & snippet firmware_config.h"
                          >
                            <Printer className="w-3 h-3" />
                            Kartu A6
                          </button>

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setResetTargetDevice(device)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold bg-rose-500/10 hover:bg-rose-500/20 text-rose-700 dark:text-rose-300 border border-rose-500/20 transition disabled:opacity-50"
                            title="Lepas kepemilikan pelanggan & buat PIN aktivasi baru"
                          >
                            <RotateCcw className="w-3 h-3" />
                            Reset Kepemilikan
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 3b. Pengaturan Notifikasi WhatsApp Pendaftar Baru & Tabel Leads */}
      <AdminWaAndLeadsSection accessToken={accessToken} />

      {/* 4. Modal Preview & Cetak Kartu Aktivasi A6 + Snippet firmware_config.h */}
      {cardModalDevice && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="a6-card-modal-title"
        >
          <div className="w-full max-w-2xl rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden my-auto">
            {/* Modal Header */}
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <div>
                <h3
                  id="a6-card-modal-title"
                  className="font-bold text-base text-slate-900 dark:text-white flex items-center gap-2"
                >
                  <Printer className="w-4 h-4 text-emerald-500" />
                  Kartu Aktivasi Pembeli (A6 / 105×148 mm) &amp; Flashing
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Cetak kartu untuk diselipkan ke dalam paket pengiriman unit{" "}
                  <span className="font-mono font-bold">
                    {cardModalDevice.device_id}
                  </span>
                  .
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCardModalDevice(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="Tutup modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-5 grid grid-cols-1 md:grid-cols-2 gap-5 items-start">
              {/* Preview Visual Kartu A6 */}
              <div className="rounded-xl border-2 border-emerald-500/80 bg-white text-slate-900 p-4 shadow-sm space-y-3">
                <div className="border-b border-slate-200 pb-2">
                  <div className="text-[11px] font-extrabold uppercase tracking-wide text-emerald-700">
                    Smart Soil Monitoring IoT — Kartu Aktivasi Stasiun
                  </div>
                  <div className="text-[11px] text-slate-600 mt-0.5">
                    {cardModalDevice.name}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div className="rounded-lg bg-slate-50 border border-slate-200 p-2.5 text-center">
                    <div className="text-[9px] font-bold uppercase tracking-wider text-slate-500">
                      Device ID
                    </div>
                    <div className="mt-1 font-mono text-base font-extrabold text-slate-900">
                      {cardModalDevice.device_id}
                    </div>
                  </div>

                  <div className="rounded-lg bg-emerald-50 border border-emerald-300 p-2.5 text-center">
                    <div className="text-[9px] font-bold uppercase tracking-wider text-emerald-700">
                      PIN Aktivasi 6 Digit
                    </div>
                    <div className="mt-1 font-mono text-base font-extrabold tracking-widest text-emerald-800">
                      {cardModalDevice.claim_pin ?? "TERKLAIM"}
                    </div>
                  </div>
                </div>

                <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 space-y-1.5">
                  <div className="text-[11px] font-bold text-slate-900">
                    Panduan Singkat Aktivasi &amp; WiFi SmartSoil-Setup
                  </div>
                  <ol className="list-decimal pl-4 text-[10.5px] leading-relaxed text-slate-700 space-y-1">
                    <li>
                      Nyalakan unit, sambungkan HP ke WiFi{" "}
                      <span className="font-mono font-bold text-slate-900">
                        SmartSoil-Setup
                      </span>{" "}
                      (buka{" "}
                      <span className="font-mono font-bold text-slate-900">
                        192.168.4.1
                      </span>
                      ) bila memakai WiFi, atau pastikan kartu SIM 4G LTE
                      terpasang.
                    </li>
                    <li>
                      Buka web dashboard, Daftar / Masuk akun pelanggan.
                    </li>
                    <li>
                      Klik <strong>+ Klaim Alat Baru</strong>, masukkan{" "}
                      <span className="font-mono font-bold">Device ID</span>{" "}
                      &amp;{" "}
                      <span className="font-mono font-bold">PIN 6 Digit</span>{" "}
                      di atas (otomatis bonus <strong>Paket Pro 90 Hari</strong>
                      ).
                    </li>
                  </ol>
                </div>

                {!cardModalDevice.claim_pin && (
                  <p className="text-[10.5px] text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
                    Unit ini sudah diklaim pelanggan. Gunakan{" "}
                    <strong>Reset Kepemilikan</strong> bila ingin menerbitkan
                    PIN 6 Digit baru.
                  </p>
                )}
              </div>

              {/* Panel Teknisi: Snippet firmware_config.h & Opsi Cetak */}
              <div className="space-y-4 text-xs">
                <div className="rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <FileCode2 className="w-4 h-4 text-sky-500" />
                      Snippet <span className="font-mono">firmware_config.h</span>
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        void handleCopy(
                          "Snippet firmware_config.h",
                          buildFirmwareSnippet(cardModalDevice),
                          `snippet-${cardModalDevice.device_id}`
                        )
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-200/80 hover:bg-slate-300/80 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-800 dark:text-slate-100 font-semibold text-[11px]"
                    >
                      {copiedKey === `snippet-${cardModalDevice.device_id}` ? (
                        <Check className="w-3 h-3 text-emerald-500" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                      Salin Snippet
                    </button>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Tempelkan konfigurasi di bawah ini saat flashing ESP32-S3
                    sebelum unit dikirim ke pembeli:
                  </p>
                  <pre className="p-3 rounded-lg bg-slate-900 text-emerald-300 font-mono text-[11px] overflow-x-auto leading-relaxed">
                    {buildFirmwareSnippet(cardModalDevice)}
                  </pre>
                </div>

                <label className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeSnippetInPrint}
                    onChange={(e) => setIncludeSnippetInPrint(e.target.checked)}
                    className="mt-0.5 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                  />
                  <span className="text-[11px] text-slate-600 dark:text-slate-300 leading-snug">
                    Sertakan kotak snippet{" "}
                    <span className="font-mono font-semibold">
                      firmware_config.h
                    </span>{" "}
                    pada cetakan A6 (matikan bila kartu hanya untuk pembeli akhir
                    tanpa API Key).
                  </span>
                </label>

                <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setCardModalDevice(null)}
                    className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    Tutup
                  </button>
                  <button
                    type="button"
                    onClick={() => handlePrintA6Card(cardModalDevice)}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold shadow-sm transition"
                  >
                    <Printer className="w-4 h-4" />
                    Cetak / Simpan PDF (A6)
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 5. Modal Konfirmasi Reset Kepemilikan */}
      {resetTargetDevice && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="reset-ownership-title"
        >
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl p-5 space-y-4">
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400 shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3
                  id="reset-ownership-title"
                  className="font-bold text-base text-slate-900 dark:text-white"
                >
                  Konfirmasi Reset Kepemilikan
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  Anda akan melepas kepemilikan unit{" "}
                  <span className="font-mono font-bold text-slate-900 dark:text-white">
                    {resetTargetDevice.device_id}
                  </span>{" "}
                  {resetTargetDevice.owner_email
                    ? `dari pelanggan ${resetTargetDevice.owner_full_name || resetTargetDevice.owner_email} (${resetTargetDevice.owner_email})`
                    : "(saat ini belum diklaim)"}
                  . PIN aktivasi 6 digit baru akan dibuat otomatis sehingga unit
                  dapat diklaim ulang.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={busyDeviceId === resetTargetDevice.device_id}
                onClick={() => setResetTargetDevice(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={busyDeviceId === resetTargetDevice.device_id}
                onClick={() => void handleConfirmResetOwnership()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white shadow-sm disabled:opacity-50"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                {busyDeviceId === resetTargetDevice.device_id
                  ? "Mereset…"
                  : "Ya, Reset Kepemilikan"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default OwnerAdminView;
