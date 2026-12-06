"use client";

/**
 * Sub-komponen Penguji Endpoint HTTP REST API Telemetri ESP32 (POST /api/v1/telemetry)
 * Mengirim paket JSON nyata (is_demo: false) dengan X-API-Key ke PostgreSQL.
 */

import React, { useEffect, useState } from "react";
import { Key, Send } from "lucide-react";

// ─── Props Interface ────────────────────────────────────────────────────────

interface TelemetryTesterCardProps {
  deviceId?: string;
  apiKey?: string;
  onTriggerRefresh: () => void;
}

// ─── Component ──────────────────────────────────────────────────────────────

export function TelemetryTesterCard({
  deviceId,
  apiKey,
  onTriggerRefresh,
}: TelemetryTesterCardProps) {
  const [apiKeyInput, setApiKeyInput] = useState(apiKey || "");
  const [testPayload, setTestPayload] = useState({
    soil_ph: "6.5",
    soil_moisture: "58.2",
    soil_dms_raw: "2150",
    soil_temperature: "28.4",
    battery_voltage: "12.6",
    modem_quota_mb: "420",
    modem_credit_rp: "8500",
    ph_status: "online",
    dms_status: "online",
    temp_status: "online",
  });
  const [testResult, setTestResult] = useState<string | null>(null);
  const [sendingTest, setSendingTest] = useState(false);

  useEffect(() => {
    setApiKeyInput(apiKey || "");
  }, [apiKey]);

  const handleSendTestTelemetry = async () => {
    const trimmedApiKey = apiKeyInput.trim();
    if (!trimmedApiKey) {
      setTestResult(
        "Validasi: Masukkan X-API-Key perangkat terlebih dahulu sebelum mengirim telemetri."
      );
      return;
    }

    setSendingTest(true);
    setTestResult(null);
    try {
      const payload = {
        device_id: deviceId || "SOIL-001",
        timestamp: new Date().toISOString(),
        soil_ph:
          testPayload.ph_status === "not_connected"
            ? null
            : Number(testPayload.soil_ph),
        soil_moisture:
          testPayload.dms_status === "not_connected"
            ? null
            : Number(testPayload.soil_moisture),
        soil_dms_raw:
          testPayload.dms_status === "not_connected"
            ? null
            : Number(testPayload.soil_dms_raw),
        soil_temperature:
          testPayload.temp_status === "not_connected"
            ? null
            : Number(testPayload.soil_temperature),
        battery_voltage: Number(testPayload.battery_voltage),
        modem_quota_mb:
          testPayload.modem_quota_mb === ""
            ? null
            : Number(testPayload.modem_quota_mb),
        modem_credit_rp:
          testPayload.modem_credit_rp === ""
            ? null
            : Number(testPayload.modem_credit_rp),
        sensor_status: {
          ph: testPayload.ph_status,
          dms: testPayload.dms_status,
          temperature: testPayload.temp_status,
        },
        is_demo: false,
      };

      const res = await fetch("/api/v1/telemetry", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-API-Key": trimmedApiKey,
        },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (res.ok) {
        setTestResult(
          `Sukses (HTTP 201): Data tersimpan ke PostgreSQL (ID: ${json.data?.id}).`
        );
        onTriggerRefresh();
      } else {
        setTestResult(`Gagal: ${json.error || "Unknown error"}`);
      }
    } catch (err: unknown) {
      setTestResult(
        `Error: ${err instanceof Error ? err.message : "Network error"}`
      );
    } finally {
      setSendingTest(false);
    }
  };

  return (
    <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
      <div className="flex items-center gap-2">
        <Send className="w-5 h-5 text-emerald-500" />
        <h3 className="font-bold text-base text-slate-900 dark:text-white">
          Uji Endpoint ESP32 (POST /api/v1/telemetry)
        </h3>
      </div>
      <p className="text-xs text-slate-500">
        Kirim paket telemetri JSON langsung ke database PostgreSQL untuk menguji
        integrasi perangkat nyata dan evaluasi alarm.
      </p>

      <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs space-y-2">
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor="telemetry-tester-api-key"
            className="flex items-center gap-1.5 font-semibold"
          >
            <Key className="w-3.5 h-3.5 text-emerald-500" />
            X-API-Key ({deviceId || "SOIL-001"}):
          </label>
        </div>
        <input
          id="telemetry-tester-api-key"
          type="text"
          value={apiKeyInput}
          onChange={(e) => setApiKeyInput(e.target.value)}
          placeholder="Tempel X-API-Key perangkat dari panel Owner Admin"
          className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono text-[11px] text-emerald-600 dark:text-emerald-400"
        />
        {!apiKeyInput.trim() && (
          <p className="text-[11px] text-amber-600 dark:text-amber-400">
            X-API-Key belum diisi. Silakan tempel API key perangkat untuk mengirim paket uji.
          </p>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3 text-xs">
        <div>
          <label className="block font-semibold mb-1">Soil pH</label>
          <input
            type="number"
            step="0.1"
            value={testPayload.soil_ph}
            onChange={(e) =>
              setTestPayload({ ...testPayload, soil_ph: e.target.value })
            }
            className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
          />
        </div>
        <div>
          <label className="block font-semibold mb-1">Status pH</label>
          <select
            value={testPayload.ph_status}
            onChange={(e) =>
              setTestPayload({ ...testPayload, ph_status: e.target.value })
            }
            className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
          >
            <option value="online">online</option>
            <option value="not_connected">not_connected</option>
          </select>
        </div>

        <div>
          <label className="block font-semibold mb-1">DMS Raw Value</label>
          <input
            type="number"
            value={testPayload.soil_dms_raw}
            onChange={(e) =>
              setTestPayload({
                ...testPayload,
                soil_dms_raw: e.target.value,
              })
            }
            className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
          />
        </div>
        <div>
          <label className="block font-semibold mb-1">Status DMS</label>
          <select
            value={testPayload.dms_status}
            onChange={(e) =>
              setTestPayload({ ...testPayload, dms_status: e.target.value })
            }
            className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
          >
            <option value="online">online</option>
            <option value="uncalibrated">uncalibrated</option>
            <option value="not_connected">not_connected</option>
          </select>
        </div>

        <div>
          <label className="block font-semibold mb-1">Suhu (°C)</label>
          <input
            type="number"
            step="0.1"
            value={testPayload.soil_temperature}
            onChange={(e) =>
              setTestPayload({
                ...testPayload,
                soil_temperature: e.target.value,
              })
            }
            className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
          />
        </div>
        <div>
          <label className="block font-semibold mb-1">Status DS18B20</label>
          <select
            value={testPayload.temp_status}
            onChange={(e) =>
              setTestPayload({
                ...testPayload,
                temp_status: e.target.value,
              })
            }
            className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
          >
            <option value="online">online</option>
            <option value="not_connected">not_connected</option>
          </select>
        </div>

        <div className="col-span-2">
          <label className="block font-semibold mb-1">
            Tegangan Baterai 12V (Volt)
          </label>
          <input
            type="number"
            step="0.1"
            value={testPayload.battery_voltage}
            onChange={(e) =>
              setTestPayload({
                ...testPayload,
                battery_voltage: e.target.value,
              })
            }
            className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
          />
        </div>

        <div>
          <label className="block font-semibold mb-1">Kuota Modem (MB)</label>
          <input
            type="number"
            value={testPayload.modem_quota_mb}
            onChange={(e) =>
              setTestPayload({
                ...testPayload,
                modem_quota_mb: e.target.value,
              })
            }
            className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
          />
        </div>
        <div>
          <label className="block font-semibold mb-1">Pulsa Modem (Rp)</label>
          <input
            type="number"
            step="500"
            value={testPayload.modem_credit_rp}
            onChange={(e) =>
              setTestPayload({
                ...testPayload,
                modem_credit_rp: e.target.value,
              })
            }
            className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
          />
        </div>
      </div>

      <button
        type="button"
        disabled={sendingTest}
        onClick={handleSendTestTelemetry}
        className="w-full py-2.5 px-4 rounded-xl bg-slate-900 dark:bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center justify-center gap-2 transition"
      >
        <Send className="w-4 h-4" />
        {sendingTest ? "Mengirim Paket..." : "Kirim Paket Telemetri ke Server"}
      </button>

      {testResult && (
        <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-mono text-emerald-600 dark:text-emerald-400">
          {testResult}
        </div>
      )}
    </div>
  );
}
