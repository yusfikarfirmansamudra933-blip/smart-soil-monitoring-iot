#pragma once
#ifndef SMART_SOIL_PSRAM_EDGE_AI_H
#define SMART_SOIL_PSRAM_EDGE_AI_H

#include <Arduino.h>
#include <math.h>
#include <stdlib.h>

/**
 * ============================================================================
 * MODULE       : psram_edge_ai.h
 * PROJECT      : Smart Soil Monitoring IoT — ESP32-S3 N16R8 Modular Firmware
 * DESCRIPTION  : On-Device Edge AI Engine di Core 0 (240 MHz) memanfaatkan
 *                memori besar 8 MB Octal (OPI) PSRAM:
 *                1. High-Res Raw ADC Buffer (16.384 sampel @ 10Hz = ~256 KB PSRAM)
 *                   untuk Deteksi Anomali Probe (kabel kendor, lonjakan EMI, rail-stuck).
 *                2. Long-Horizon Time-Series Buffer (65.536 sampel @ 1Hz = ~1.024 KB PSRAM,
 *                   rekaman kontinu ~18,2 jam di RAM) untuk Regresi Linier OLS
 *                   Laju Penguapan Air Tanah (%/jam) & Prediksi Jam Tanah Kering.
 *
 * HARDWARE SAFETY:
 * - Hanya memakai ps_malloc() melalui API resmi ESP-IDF/Arduino (bebas konflik
 *   pin internal OPI PSRAM GPIO 35, 36, 37).
 * - Mengembalikan NAN apabila sensor fisik tidak terhubung / sampel belum cukup,
 *   sehingga tidak pernah memproduksi angka prediksi palsu.
 * ============================================================================
 */

struct PsramHighResFrame {
  uint32_t tickMs;
  uint16_t phAdc;
  uint16_t moistAdc;
  float    phVal;
  float    moistPct;
};  // 16 bytes/frame -> 16.384 frame = 262.144 bytes (256 KB di OPI PSRAM)

struct PsramTrendFrame {
  uint32_t uptimeSec;
  float    moistPct;
  float    phVal;
  float    soilTempC;
};  // 16 bytes/frame -> 65.536 frame = 1.048.576 bytes (1.024 KB di OPI PSRAM)

struct EdgeAiDiagnostics {
  bool        psramAllocated      = false;
  uint32_t    psramUsedKb         = 0;
  uint32_t    bufferedSamples     = 0;
  float       moistureSlopePerHr  = NAN;   // %/jam (negatif = mengering, positif = basah/siram)
  float       hoursToDryout       = NAN;   // Estimasi jam menuju batas kering (moistureMinAlarm)
  float       noiseRmsAdc         = NAN;   // Jitter RMS 10Hz dalam satuan LSB ADC 12-bit
  const char* anomalyStatus       = "sensor_offline";
};

class PsramEdgeAiEngine {
private:
  static constexpr size_t PSRAM_HIRES_CAP     = 16384;  // 256 KB
  static constexpr size_t PSRAM_TREND_CAP     = 65536;  // 1024 KB
  static constexpr size_t FALLBACK_HIRES_CAP  = 128;
  static constexpr size_t FALLBACK_TREND_CAP  = 256;

  PsramHighResFrame* _hiResBuf   = nullptr;
  PsramTrendFrame*   _trendBuf   = nullptr;
  size_t             _hiResCap   = 0;
  size_t             _trendCap   = 0;
  size_t             _hiResHead  = 0;
  size_t             _hiResCount = 0;
  size_t             _trendHead  = 0;
  size_t             _trendCount = 0;
  bool               _inPsram    = false;

  uint32_t           _lastSecPushed = 0;
  float              _accumMoist    = 0.0f;
  float              _accumPh       = 0.0f;
  float              _accumTemp     = 0.0f;
  uint16_t           _accumMoistN   = 0;
  uint16_t           _accumPhN      = 0;
  uint16_t           _accumTempN    = 0;

  EdgeAiDiagnostics  _latestDiag;

public:
  bool begin() {
    if (_hiResBuf != nullptr && _trendBuf != nullptr) {
      return true;
    }

    if (psramFound()) {
      _hiResBuf = (PsramHighResFrame*)ps_malloc(PSRAM_HIRES_CAP * sizeof(PsramHighResFrame));
      _trendBuf = (PsramTrendFrame*)ps_malloc(PSRAM_TREND_CAP * sizeof(PsramTrendFrame));
      if (_hiResBuf != nullptr && _trendBuf != nullptr) {
        _hiResCap = PSRAM_HIRES_CAP;
        _trendCap = PSRAM_TREND_CAP;
        _inPsram  = true;
      } else {
        if (_hiResBuf) { free(_hiResBuf); _hiResBuf = nullptr; }
        if (_trendBuf) { free(_trendBuf); _trendBuf = nullptr; }
      }
    }

    // Fallback aman ke SRAM apabila PSRAM tidak tersedia
    if (!_inPsram) {
      _hiResBuf = (PsramHighResFrame*)malloc(FALLBACK_HIRES_CAP * sizeof(PsramHighResFrame));
      _trendBuf = (PsramTrendFrame*)malloc(FALLBACK_TREND_CAP * sizeof(PsramTrendFrame));
      if (_hiResBuf != nullptr && _trendBuf != nullptr) {
        _hiResCap = FALLBACK_HIRES_CAP;
        _trendCap = FALLBACK_TREND_CAP;
      }
    }

    _latestDiag.psramAllocated = _inPsram;
    _latestDiag.psramUsedKb    = (ESP.getPsramSize() > ESP.getFreePsram())
                                   ? (uint32_t)((ESP.getPsramSize() - ESP.getFreePsram()) / 1024U)
                                   : 0U;
    return (_hiResBuf != nullptr && _trendBuf != nullptr);
  }

  // Dipanggil setiap 100ms (10 Hz) dari sensorCore0Task
  void pushSample100ms(
    bool phConnected, int phRawAdc, float phFiltered,
    bool moistConnected, int moistRawAdc, float moistFiltered,
    bool tempConnected, float soilTempC,
    float moistureMinAlarmPct
  ) {
    if (_hiResBuf == nullptr || _trendBuf == nullptr) {
      return;
    }

    uint32_t nowMs  = millis();
    uint32_t nowSec = nowMs / 1000U;

    // 1. Rekam frame 10 Hz ke High-Res Buffer di OPI PSRAM
    if (phConnected || moistConnected) {
      PsramHighResFrame& hf = _hiResBuf[_hiResHead];
      hf.tickMs   = nowMs;
      hf.phAdc    = phConnected ? (uint16_t)constrain(phRawAdc, 0, 4095) : 0xFFFF;
      hf.moistAdc = moistConnected ? (uint16_t)constrain(moistRawAdc, 0, 4095) : 0xFFFF;
      hf.phVal    = phConnected ? phFiltered : NAN;
      hf.moistPct = moistConnected ? moistFiltered : NAN;

      _hiResHead = (_hiResHead + 1) % _hiResCap;
      if (_hiResCount < _hiResCap) {
        _hiResCount++;
      }
    }

    // 2. Akumulasi per 1 detik untuk Long-Horizon Time-Series Buffer (65.536 detik)
    if (moistConnected && !isnan(moistFiltered)) {
      _accumMoist += moistFiltered;
      _accumMoistN++;
    }
    if (phConnected && !isnan(phFiltered)) {
      _accumPh += phFiltered;
      _accumPhN++;
    }
    if (tempConnected && !isnan(soilTempC)) {
      _accumTemp += soilTempC;
      _accumTempN++;
    }

    if (nowSec > _lastSecPushed) {
      _lastSecPushed = nowSec;

      if (_accumMoistN > 0 || _accumPhN > 0 || _accumTempN > 0) {
        PsramTrendFrame& tf = _trendBuf[_trendHead];
        tf.uptimeSec = nowSec;
        tf.moistPct  = (_accumMoistN > 0) ? (_accumMoist / (float)_accumMoistN) : NAN;
        tf.phVal     = (_accumPhN > 0)    ? (_accumPh / (float)_accumPhN)       : NAN;
        tf.soilTempC = (_accumTempN > 0)  ? (_accumTemp / (float)_accumTempN)   : NAN;

        _trendHead = (_trendHead + 1) % _trendCap;
        if (_trendCount < _trendCap) {
          _trendCount++;
        }
      }

      _accumMoist  = 0.0f; _accumMoistN = 0;
      _accumPh     = 0.0f; _accumPhN    = 0;
      _accumTemp   = 0.0f; _accumTempN  = 0;

      // Evaluasi ulang model regresi & deteksi anomali setiap 1 detik di Core 0
      evaluateEdgeModels(phConnected, moistConnected, moistFiltered, moistureMinAlarmPct);
    }
  }

  EdgeAiDiagnostics getDiagnostics() const {
    return _latestDiag;
  }

private:
  void evaluateEdgeModels(
    bool phConnected,
    bool moistConnected,
    float currentMoistPct,
    float moistureMinAlarmPct
  ) {
    _latestDiag.psramAllocated  = _inPsram;
    _latestDiag.psramUsedKb     = (ESP.getPsramSize() > ESP.getFreePsram())
                                    ? (uint32_t)((ESP.getPsramSize() - ESP.getFreePsram()) / 1024U)
                                    : 0U;
    _latestDiag.bufferedSamples = (uint32_t)(_hiResCount + _trendCount);

    // ── A. Deteksi Anomali Probe & Noise Elektromagnetik (200 frame @ 10Hz = 20 dtk)
    if (!phConnected && !moistConnected) {
      _latestDiag.noiseRmsAdc   = NAN;
      _latestDiag.anomalyStatus = "sensor_offline";
    } else {
      size_t win = (_hiResCount < 200) ? _hiResCount : 200;
      if (win >= 16) {
        double   sumSqDiff  = 0.0;
        uint32_t diffPairs  = 0;
        uint16_t spikeJumps = 0;
        uint16_t railHits   = 0;

        uint16_t prevPh    = 0xFFFF;
        uint16_t prevMoist = 0xFFFF;

        for (size_t i = 0; i < win; i++) {
          size_t idx = (_hiResHead + _hiResCap - win + i) % _hiResCap;
          const PsramHighResFrame& f = _hiResBuf[idx];

          if (f.phAdc != 0xFFFF) {
            if (f.phAdc <= 8 || f.phAdc >= 4088) {
              railHits++;
            }
            if (prevPh != 0xFFFF) {
              int d = (int)f.phAdc - (int)prevPh;
              sumSqDiff += (double)(d * d);
              diffPairs++;
              if (abs(d) > 190) spikeJumps++;
            }
            prevPh = f.phAdc;
          }

          if (f.moistAdc != 0xFFFF) {
            if (f.moistAdc <= 8 || f.moistAdc >= 4088) {
              railHits++;
            }
            if (prevMoist != 0xFFFF) {
              int d = (int)f.moistAdc - (int)prevMoist;
              sumSqDiff += (double)(d * d);
              diffPairs++;
              if (abs(d) > 220) spikeJumps++;
            }
            prevMoist = f.moistAdc;
          }
        }

        // Estimasi RMS jitter dari selisih berurutan dibagi sqrt(2)
        float rmsAdc = (diffPairs > 0)
                         ? (float)(sqrt(sumSqDiff / (double)diffPairs) * 0.70710678)
                         : 0.0f;
        _latestDiag.noiseRmsAdc = rmsAdc;

        if (railHits > (win / 2)) {
          _latestDiag.anomalyStatus = "probe_rail_fault";
        } else if (spikeJumps >= 5 || rmsAdc > 65.0f) {
          _latestDiag.anomalyStatus = "loose_wire_noise";
        } else if (spikeJumps >= 2 || rmsAdc > 28.0f) {
          _latestDiag.anomalyStatus = "emi_spike";
        } else {
          _latestDiag.anomalyStatus = "normal";
        }
      } else {
        _latestDiag.noiseRmsAdc   = NAN;
        _latestDiag.anomalyStatus = "calibrating_window";
      }
    }

    // ── B. Regresi Linier OLS Sliding-Window (Maks. 1.800 detik = 30 menit terakhir)
    if (!moistConnected || isnan(currentMoistPct) || _trendCount < 30) {
      _latestDiag.moistureSlopePerHr = NAN;
      _latestDiag.hoursToDryout      = NAN;
      return;
    }

    size_t maxWindow = (_trendCount < 1800) ? _trendCount : 1800;
    size_t startIdx  = (_trendHead + _trendCap - maxWindow) % _trendCap;
    uint32_t t0      = _trendBuf[startIdx].uptimeSec;

    double sumX  = 0.0;
    double sumY  = 0.0;
    double sumXY = 0.0;
    double sumXX = 0.0;
    uint32_t n   = 0;

    for (size_t i = 0; i < maxWindow; i++) {
      size_t idx = (startIdx + i) % _trendCap;
      const PsramTrendFrame& tf = _trendBuf[idx];
      if (isnan(tf.moistPct)) continue;

      double x = (double)(tf.uptimeSec - t0);  // detik relatif
      double y = (double)tf.moistPct;
      sumX  += x;
      sumY  += y;
      sumXY += x * y;
      sumXX += x * x;
      n++;
    }

    if (n < 30) {
      _latestDiag.moistureSlopePerHr = NAN;
      _latestDiag.hoursToDryout      = NAN;
      return;
    }

    double denom = ((double)n * sumXX) - (sumX * sumX);
    if (fabs(denom) < 1e-6) {
      _latestDiag.moistureSlopePerHr = 0.0f;
      _latestDiag.hoursToDryout      = NAN;
      return;
    }

    // Kemiringan dalam % per detik -> konversi ke % per jam (* 3600)
    double slopePerSec = (((double)n * sumXY) - (sumX * sumY)) / denom;
    float  slopePerHr  = (float)(slopePerSec * 3600.0);
    slopePerHr         = constrain(slopePerHr, -99.9f, 99.9f);
    _latestDiag.moistureSlopePerHr = slopePerHr;

    // Hitung estimasi waktu menuju batas kering (moistureMinAlarmPct)
    if (currentMoistPct <= moistureMinAlarmPct) {
      _latestDiag.hoursToDryout = 0.0f;
    } else if (slopePerHr < -0.10f) {
      float hrs = (currentMoistPct - moistureMinAlarmPct) / (-slopePerHr);
      _latestDiag.hoursToDryout = (hrs > 168.0f) ? 168.0f : hrs;
    } else {
      // Tanah stabil atau sedang bertambah lembap (disiram/hujan) -> tidak mengering
      _latestDiag.hoursToDryout = NAN;
    }
  }
};

#endif // SMART_SOIL_PSRAM_EDGE_AI_H
