/**
 * @file weather/route.ts
 * @description Endpoint `GET /api/v1/weather` berbasis Open-Meteo (gratis, tanpa API key)
 * dengan caching server 15 menit untuk prakiraan cuaca & peluang hujan kebun 24 jam ke depan.
 */

import { NextRequest } from "next/server";
import { clampNumber, getErrorMessage, jsonError, jsonOk } from "@/lib/api-utils";

export interface WeatherHourSlot {
  timeLabel: string;
  tempC: number;
  rainProbPct: number;
  rainMm: number;
  weatherCode: number;
}

export interface LocalWeatherPayload {
  latitude: number;
  longitude: number;
  fetchedAt: string;
  current: {
    temperatureC: number;
    humidityPct: number;
    precipitationMm: number;
    windSpeedKmh: number;
    weatherCode: number;
    weatherLabel: string;
    isDay: boolean;
  };
  forecast24h: {
    maxRainProbNext6h: number;
    maxRainProb24h: number;
    totalRainMm24h: number;
    peakRainHourLabel: string | null;
    slots: WeatherHourSlot[];
  };
}

function describeWmoWeatherCode(code: number): string {
  if (code === 0) return "Cerah";
  if (code === 1 || code === 2) return "Cerah Berawan";
  if (code === 3) return "Berawan";
  if (code === 45 || code === 48) return "Berkabut";
  if (code >= 51 && code <= 57) return "Gerimis Ringan";
  if (code === 61) return "Hujan Ringan";
  if (code === 63) return "Hujan Sedang";
  if (code >= 65 && code <= 67) return "Hujan Lebat";
  if (code >= 80 && code <= 82) return "Hujan Lokal / Guyuran";
  if (code >= 95) return "Hujan Petir";
  return "Berawan";
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const lat = clampNumber(
      Number(searchParams.get("lat") ?? -6.2088) || -6.2088,
      -90,
      90
    );
    const lon = clampNumber(
      Number(searchParams.get("lon") ?? 106.8456) || 106.8456,
      -180,
      180
    );

    const openMeteoUrl =
      `https://api.open-meteo.com/v1/forecast` +
      `?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}` +
      `&current=temperature_2m,relative_humidity_2m,precipitation,weather_code,wind_speed_10m,is_day` +
      `&hourly=temperature_2m,precipitation_probability,precipitation,weather_code` +
      `&forecast_days=2&timezone=Asia%2FJakarta`;

    const res = await fetch(openMeteoUrl, {
      next: { revalidate: 900 },
    });

    if (!res.ok) {
      return jsonError("Gagal memuat data prakiraan cuaca Open-Meteo.", 502);
    }

    const raw = await res.json();
    const cur = raw.current || {};
    const hourly = raw.hourly || {};
    const times: string[] = Array.isArray(hourly.time) ? hourly.time : [];
    const temps: number[] = Array.isArray(hourly.temperature_2m)
      ? hourly.temperature_2m
      : [];
    const probs: number[] = Array.isArray(hourly.precipitation_probability)
      ? hourly.precipitation_probability
      : [];
    const precs: number[] = Array.isArray(hourly.precipitation)
      ? hourly.precipitation
      : [];
    const codes: number[] = Array.isArray(hourly.weather_code)
      ? hourly.weather_code
      : [];

    // Cari indeks jam saat ini berdasarkan waktu lokal yang dikembalikan Open-Meteo
    const currentIsoPrefix = String(cur.time || "").slice(0, 13);
    let startIdx = times.findIndex((t) => t.slice(0, 13) >= currentIsoPrefix);
    if (startIdx < 0) startIdx = 0;

    let maxRainProbNext6h = 0;
    let maxRainProb24h = 0;
    let totalRainMm24h = 0;
    let peakRainHourLabel: string | null = null;
    let highestProbSeen = 49;

    const end24 = Math.min(times.length, startIdx + 24);
    for (let i = startIdx; i < end24; i++) {
      const prob = Number(probs[i] ?? 0);
      const mm = Number(precs[i] ?? 0);
      if (i < startIdx + 6 && prob > maxRainProbNext6h) {
        maxRainProbNext6h = prob;
      }
      if (prob > maxRainProb24h) {
        maxRainProb24h = prob;
      }
      totalRainMm24h += mm;
      if (prob > highestProbSeen) {
        highestProbSeen = prob;
        const hhmm = String(times[i] || "").slice(11, 16);
        peakRainHourLabel = hhmm ? `${hhmm} WIB` : null;
      }
    }

    // Ambil 6 titik ringkasan tiap 3 jam ke depan
    const slots: WeatherHourSlot[] = [];
    for (let offset = 1; offset <= 16 && slots.length < 6; offset += 3) {
      const idx = startIdx + offset;
      if (idx >= times.length) break;
      const hhmm = String(times[idx] || "").slice(11, 16);
      slots.push({
        timeLabel: hhmm || `+${offset}j`,
        tempC: Number(temps[idx] ?? cur.temperature_2m ?? 0),
        rainProbPct: Number(probs[idx] ?? 0),
        rainMm: Number(precs[idx] ?? 0),
        weatherCode: Number(codes[idx] ?? 0),
      });
    }

    const weatherCode = Number(cur.weather_code ?? 1);
    const payload: LocalWeatherPayload = {
      latitude: lat,
      longitude: lon,
      fetchedAt: new Date().toISOString(),
      current: {
        temperatureC: Number(cur.temperature_2m ?? 0),
        humidityPct: Number(cur.relative_humidity_2m ?? 0),
        precipitationMm: Number(cur.precipitation ?? 0),
        windSpeedKmh: Number(cur.wind_speed_10m ?? 0),
        weatherCode,
        weatherLabel: describeWmoWeatherCode(weatherCode),
        isDay: Boolean(cur.is_day ?? 1),
      },
      forecast24h: {
        maxRainProbNext6h: Math.round(maxRainProbNext6h),
        maxRainProb24h: Math.round(maxRainProb24h),
        totalRainMm24h: Number(totalRainMm24h.toFixed(1)),
        peakRainHourLabel,
        slots,
      },
    };

    return jsonOk(payload);
  } catch (err: unknown) {
    return jsonError(
      getErrorMessage(err, "Gagal memproses prakiraan cuaca lokal"),
      500
    );
  }
}
