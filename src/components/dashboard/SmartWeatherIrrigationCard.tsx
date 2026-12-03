"use client";

/**
 * Komponen: SmartWeatherIrrigationCard
 * Menggabungkan prakiraan cuaca lokal 24 jam (Open-Meteo, gratis tanpa API key)
 * dengan data sensor kelembapan & suhu tanah live untuk menghasilkan Saran Siram Cerdas.
 */

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  CloudRain,
  CloudSun,
  Droplets,
  LocateFixed,
  MapPin,
  RefreshCw,
  Wind,
} from "lucide-react";

import type { LocalWeatherPayload } from "@/app/api/v1/weather/route";
import {
  SoilDeviceConfig,
  SoilDeviceStatus,
  SoilTelemetryRecord,
} from "@/lib/types";

interface SmartWeatherIrrigationCardProps {
  latest: SoilTelemetryRecord | null;
  deviceStatus: SoilDeviceStatus;
  config: SoilDeviceConfig;
  onSaveWeatherLocation: (loc: {
    weather_lat: number;
    weather_lon: number;
    weather_location_name: string;
  }) => Promise<void> | void;
}

const INDONESIAN_AGRI_LOCATIONS = [
  { name: "Jakarta / Jabodetabek", lat: -6.2088, lon: 106.8456 },
  { name: "Bogor / Ciawi", lat: -6.5971, lon: 106.806 },
  { name: "Bandung / Lembang", lat: -6.8124, lon: 107.6186 },
  { name: "Brebes / Jawa Tengah", lat: -6.8706, lon: 109.0426 },
  { name: "Yogyakarta / Sleman", lat: -7.7156, lon: 110.3556 },
  { name: "Malang / Batu", lat: -7.8712, lon: 112.5265 },
  { name: "Surabaya / Sidoarjo", lat: -7.2575, lon: 112.7521 },
  { name: "Medan / Brastagi", lat: 3.1853, lon: 98.5049 },
  { name: "Makassar / Gowa", lat: -5.2028, lon: 119.4543 },
];

export function SmartWeatherIrrigationCard({
  latest,
  deviceStatus,
  config,
  onSaveWeatherLocation,
}: SmartWeatherIrrigationCardProps) {
  const [weather, setWeather] = useState<LocalWeatherPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [locatingGps, setLocatingGps] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const activeLat = config.weather_lat ?? -6.2088;
  const activeLon = config.weather_lon ?? 106.8456;
  const activeLocName =
    config.weather_location_name || "Jakarta / Jabodetabek";

  const fetchWeather = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch(
        `/api/v1/weather?lat=${activeLat}&lon=${activeLon}`
      );
      if (!res.ok) {
        throw new Error("Prakiraan cuaca belum dapat dimuat.");
      }
      const data = (await res.json()) as LocalWeatherPayload;
      setWeather(data);
    } catch {
      setErrorMsg("Tidak dapat memuat prakiraan cuaca (cek koneksi internet).");
    } finally {
      setLoading(false);
    }
  }, [activeLat, activeLon]);

  useEffect(() => {
    fetchWeather();
  }, [fetchWeather]);

  const handleUseGps = () => {
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      setErrorMsg("Browser ini tidak mendukung fitur GPS lokasi.");
      return;
    }
    setLocatingGps(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(4));
        const lon = Number(pos.coords.longitude.toFixed(4));
        await onSaveWeatherLocation({
          weather_lat: lat,
          weather_lon: lon,
          weather_location_name: `Titik GPS Kebun (${lat}, ${lon})`,
        });
        setLocatingGps(false);
      },
      () => {
        setErrorMsg("Izin lokasi GPS ditolak atau sinyal GPS tidak tersedia.");
        setLocatingGps(false);
      },
      { timeout: 10000 }
    );
  };

  // ─── Mesin Keputusan Saran Penyiraman Cerdas ──────────────────────────────
  const smartAdvice = useMemo(() => {
    const espOnline =
      deviceStatus.esp32_status === "online" &&
      latest !== null &&
      config.dms_calibrated &&
      latest.soil_moisture !== null &&
      latest.sensor_status?.dms !== "not_connected";

    const rain6h = weather?.forecast24h.maxRainProbNext6h ?? 0;
    const rainMm24 = weather?.forecast24h.totalRainMm24h ?? 0;
    const peakHour = weather?.forecast24h.peakRainHourLabel;

    if (!espOnline || !latest || latest.soil_moisture === null) {
      return {
        badge: "Mode Info Cuaca Kebun",
        tone: "bg-sky-500/10 border-sky-500/30 text-sky-700 dark:text-sky-300",
        message: weather
          ? `Peluang hujan 6 jam ke depan ${rain6h}% (akumulasi 24 jam ~${rainMm24} mm). Saran takaran siram otomatis akan aktif begitu sensor kelembapan tanah online.`
          : "Memuat prakiraan cuaca lokal kebun...",
      };
    }

    const m = latest.soil_moisture;
    const minM = config.moisture_min_alarm;
    const maxM = config.moisture_max_alarm;
    const rainLikely = rain6h >= 60 || rainMm24 >= 4.0;

    if (m < minM && rainLikely) {
      return {
        badge: "Tunda Siram Penuh (Hemat Air)",
        tone: "bg-amber-500/10 border-amber-500/30 text-amber-800 dark:text-amber-300",
        message: `Kelembapan tanah rendah (${m.toFixed(1)}%), tetapi diprediksi hujan (${rain6h}%)${
          peakHour ? ` sekitar pukul ${peakHour}` : " dalam beberapa jam"
        }. Tunda penyiraman penuh untuk menghemat air & mencegah tanah becek saat hujan turun.`,
      };
    }

    if (m < minM && !rainLikely) {
      return {
        badge: "Rekomendasi: Siram Sekarang",
        tone: "bg-rose-500/10 border-rose-500/30 text-rose-700 dark:text-rose-300",
        message: `Kelembapan tanah kering (${m.toFixed(1)}% < ${minM.toFixed(0)}%) dan peluang hujan 6 jam ke depan rendah (${rain6h}%). Segera lakukan penyiraman bertahap di zona perakaran.`,
      };
    }

    if (m > maxM && rainLikely) {
      return {
        badge: "Waspada Genangan & Drainase",
        tone: "bg-rose-500/10 border-rose-500/30 text-rose-700 dark:text-rose-300",
        message: `Tanah sudah basah (${m.toFixed(1)}%) dan berpotensi turun hujan (${rain6h}%). Hentikan penyiraman & pastikan parit drainase terbuka agar akar bebas jamur layu.`,
      };
    }

    if (m > maxM) {
      return {
        badge: "Hentikan Siram Sementara",
        tone: "bg-amber-500/10 border-amber-500/30 text-amber-800 dark:text-amber-300",
        message: `Kelembapan tanah di atas batas ideal (${m.toFixed(1)}% > ${maxM.toFixed(0)}%). Biarkan tanah mengangin alami hingga kembali ke rentang ideal.`,
      };
    }

    return {
      badge: "Kelembapan Ideal — Belum Perlu Siram",
      tone: "bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300",
      message: `Kelembapan tanah optimal (${m.toFixed(1)}%). Peluang hujan 6 jam ke depan ${rain6h}%${
        peakHour ? ` (puncak ${peakHour})` : ""
      } — kondisi air perakaran sangat aman.`,
    };
  }, [weather, latest, deviceStatus.esp32_status, config]);

  return (
    <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
      {/* Header + Location Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-xl bg-sky-500/15 text-sky-500">
            <CloudSun className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-bold text-sm text-slate-900 dark:text-white">
              Cuaca Lokal &amp; Saran Penyiraman Cerdas
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1">
              <MapPin className="w-3 h-3 text-emerald-500" />
              {activeLocName}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={
              INDONESIAN_AGRI_LOCATIONS.some((l) => l.name === activeLocName)
                ? activeLocName
                : "custom"
            }
            onChange={(e) => {
              const found = INDONESIAN_AGRI_LOCATIONS.find(
                (l) => l.name === e.target.value
              );
              if (found) {
                onSaveWeatherLocation({
                  weather_lat: found.lat,
                  weather_lon: found.lon,
                  weather_location_name: found.name,
                });
              }
            }}
            className="px-2.5 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-medium"
            aria-label="Pilih Wilayah Cuaca Kebun"
          >
            {!INDONESIAN_AGRI_LOCATIONS.some(
              (l) => l.name === activeLocName
            ) && <option value="custom">{activeLocName}</option>}
            {INDONESIAN_AGRI_LOCATIONS.map((loc) => (
              <option key={loc.name} value={loc.name}>
                {loc.name}
              </option>
            ))}
          </select>

          <button
            type="button"
            disabled={locatingGps}
            onClick={handleUseGps}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold border border-slate-200 dark:border-slate-700 hover:border-emerald-500 text-slate-700 dark:text-slate-300 transition"
            title="Deteksi koordinat GPS kebun saat ini"
          >
            <LocateFixed className="w-3.5 h-3.5 text-emerald-500" />
            {locatingGps ? "GPS..." : "GPS"}
          </button>

          <button
            type="button"
            disabled={loading}
            onClick={fetchWeather}
            className="p-1.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-sky-500 text-slate-600 dark:text-slate-300 transition"
            title="Segarkan Prakiraan Cuaca"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`}
            />
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-600 dark:text-rose-400">
          {errorMsg}
        </div>
      )}

      {/* Current Weather Summary */}
      {weather && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50">
            <span className="text-slate-500 block text-[11px]">
              Cuaca Udara
            </span>
            <span className="font-extrabold text-sm text-slate-900 dark:text-white">
              {weather.current.temperatureC.toFixed(1)}°C
            </span>
            <span className="block text-[11px] text-sky-600 dark:text-sky-400 font-semibold">
              {weather.current.weatherLabel}
            </span>
          </div>

          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50">
            <span className="text-slate-500 block text-[11px]">
              Peluang Hujan (6 Jam)
            </span>
            <span className="font-extrabold text-sm text-sky-600 dark:text-sky-400 flex items-center gap-1">
              <CloudRain className="w-4 h-4" />
              {weather.forecast24h.maxRainProbNext6h}%
            </span>
            <span className="block text-[11px] text-slate-500">
              24j maks: {weather.forecast24h.maxRainProb24h}%
            </span>
          </div>

          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50">
            <span className="text-slate-500 block text-[11px]">
              Estimasi Curah Hujan
            </span>
            <span className="font-extrabold text-sm text-slate-900 dark:text-white flex items-center gap-1">
              <Droplets className="w-4 h-4 text-sky-500" />
              {weather.forecast24h.totalRainMm24h} mm
            </span>
            <span className="block text-[11px] text-slate-500">
              Kelembapan udara {weather.current.humidityPct}%
            </span>
          </div>

          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50">
            <span className="text-slate-500 block text-[11px]">
              Kecepatan Angin
            </span>
            <span className="font-extrabold text-sm text-slate-900 dark:text-white flex items-center gap-1">
              <Wind className="w-4 h-4 text-teal-500" />
              {weather.current.windSpeedKmh.toFixed(1)} km/j
            </span>
            <span className="block text-[11px] text-slate-500">
              {weather.current.windSpeedKmh > 18
                ? "Tunda semprot daun"
                : "Aman semprot pupuk"}
            </span>
          </div>
        </div>
      )}

      {/* Smart Irrigation Decision Box */}
      <div className={`p-3.5 rounded-2xl border space-y-1 ${smartAdvice.tone}`}>
        <div className="text-xs font-extrabold uppercase tracking-wide">
          {smartAdvice.badge}
        </div>
        <p className="text-xs leading-relaxed opacity-95">
          {smartAdvice.message}
        </p>
      </div>

      {/* 3-Hour Forecast Strip */}
      {weather && weather.forecast24h.slots.length > 0 && (
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 pt-1">
          {weather.forecast24h.slots.map((slot) => (
            <div
              key={slot.timeLabel}
              className="p-2 rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/30 text-center space-y-0.5"
            >
              <span className="block text-[10px] font-bold text-slate-500">
                {slot.timeLabel}
              </span>
              <span className="block text-xs font-extrabold text-slate-800 dark:text-slate-100">
                {slot.tempC.toFixed(0)}°C
              </span>
              <span
                className={`block text-[10px] font-bold ${
                  slot.rainProbPct >= 60
                    ? "text-sky-600 dark:text-sky-400"
                    : "text-slate-400"
                }`}
              >
                ☂ {slot.rainProbPct}%
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
