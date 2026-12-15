#pragma once
#ifndef SMART_SOIL_SENSOR_DRIVERS_H
#define SMART_SOIL_SENSOR_DRIVERS_H

#include <Arduino.h>
#include <math.h>

/**
 * ============================================================================
 * MODULE       : sensor_drivers.h
 * PROJECT      : Smart Soil Monitoring IoT — ESP32-S3 N16R8 Modular Firmware
 * DESCRIPTION  : Arsitektur Driver Sensor Tanah Modular (DMS, pH Analog ADC,
 *                Capacitive Soil Moisture, dan struktur pembacaan DS18B20)
 *                dengan Kalibrasi Pabrik eFuse (`analogReadMilliVolts`) +
 *                Integrasi Sinkron 1 Siklus Penuh 50 Hz (20 ms) untuk meredam
 *                noise/ripple power supply USB & mendeteksi pin mengambang
 *                tanpa menginjeksi tegangan pull-up ke kapasitor output sensor.
 *
 * HARDWARE DEPENDENCIES & PIN USAGE:
 * - Sensor pH Tanah + DMS : GPIO 6 (ADC1_CH5 Output Analog) & GPIO 7 (DMS Enable)
 * - Capacitive Moisture   : GPIO 5 (ADC1_CH4 Output Analog)
 * - DS18B20 Waterproof    : GPIO 4 (1-Wire Digital + Pull-up 4.7kOhm ke 3.3V)
 * - Deteksi Pin Terbuka   : Melaporkan status "not_connected" & nilai NAN saat
 *                           sensor fisik tidak terpasang / tidak mendapat catu
 *                           daya (tanpa pernah membuat data palsu).
 * ============================================================================
 */

// ============================================================================
// 1. ENUMERASI MODE ANTARMUKA SENSOR MODULAR
// ============================================================================
enum PhInterfaceMode {
  PH_MODE_PENDING_DATASHEET = 0,
  PH_MODE_ANALOG_ADC        = 1,
  PH_MODE_RS485_MODBUS      = 2,
  PH_MODE_UART              = 3
};

enum DmsInterfaceMode {
  DMS_MODE_PENDING_DATASHEET = 0,
  DMS_MODE_ANALOG_ADC        = 1,
  DMS_MODE_DIGITAL_GPIO      = 2,
  DMS_MODE_RS485_MODBUS      = 3
};

// ============================================================================
// 2. STRUKTUR DATA HASIL PEMBACAAN SENSOR TANAH
// ============================================================================
struct SoilPhReading {
  bool        connected;
  float       phValue;
  int         rawValue;
  const char* status;  // "online" | "not_connected" | "uncalibrated"
};

struct SoilDmsReading {
  bool        connected;
  bool        calibrated;
  float       moisturePercent;
  int         rawValue;
  const char* status;  // "online" | "not_connected" | "uncalibrated"
};

struct SoilTempReading {
  bool        connected;
  float       temperatureC;
  const char* status;  // "online" | "not_connected"
};

// ============================================================================
// 3. AKUISISI ADC TERKALIBRASI EFUSE + PEREDAM HUM LISTRIK 50 HZ (20 MS)
// ============================================================================
struct Adc50HzSampleResult {
  float   trimmedMeanMv;
  int     rawEquivalent;  // Skala 0..4095 setara referensi 3300 mV
  uint16_t minMv;
  uint16_t maxMv;
  uint16_t peakToPeakMv;
  uint8_t  nearZeroCount; // Jumlah sampel <= 25 mV dalam 1 siklus 20 ms
  uint8_t  nearRailCount; // Jumlah sampel >= 3240 mV dalam 1 siklus 20 ms
};

/**
 * Mengambil 20 sampel `analogReadMilliVolts` berjarak 1.000 us (= 20,0 ms =
 * tepat 1 gelombang penuh jala-jala PLN / ripple adaptor USB 50 Hz).
 * - Menghilangkan komponen gelombang sinus 50 Hz secara matematis.
 * - Menggunakan kurva kalibrasi pabrik eFuse ESP32-S3 (`analogReadMilliVolts`).
 * - Menghitung `peakToPeakMv` & `nearZeroCount` untuk mendeteksi pin mengambang
 *   tanpa perlu memicu `INPUT_PULLUP` yang mengganggu rangkaian RC sensor.
 */
inline Adc50HzSampleResult sampleCalibratedAdc50Hz(uint8_t pin) {
  constexpr int N = 20;
  uint16_t samples[N];
  uint16_t minMv = 65535;
  uint16_t maxMv = 0;
  uint8_t  zeroCnt = 0;
  uint8_t  railCnt = 0;

  // Dummy read awal untuk menstabilkan kapasitor Sample-and-Hold SAR ADC1
  (void)analogReadMilliVolts(pin);
  delayMicroseconds(80);

  for (int i = 0; i < N; i++) {
    uint32_t mv32 = analogReadMilliVolts(pin);
    uint16_t mv   = (mv32 > 3300U) ? 3300U : (uint16_t)mv32;
    samples[i]    = mv;

    if (mv < minMv) minMv = mv;
    if (mv > maxMv) maxMv = mv;
    if (mv <= 25U)   zeroCnt++;
    if (mv >= 3240U) railCnt++;

    if (i + 1 < N) {
      delayMicroseconds(1000);  // 20 x 1.0 ms = 20.0 ms (1 periode 50 Hz)
    }
  }

  // Urutkan 20 sampel (insertion sort sangat cepat di Core 0 240 MHz)
  for (int i = 1; i < N; i++) {
    uint16_t key = samples[i];
    int j = i - 1;
    while (j >= 0 && samples[j] > key) {
      samples[j + 1] = samples[j];
      j--;
    }
    samples[j + 1] = key;
  }

  // Trimmed mean: buang 4 nilai terendah & 4 nilai tertinggi, ratakan 12 sampel tengah
  uint32_t sumMv = 0;
  for (int i = 4; i < N - 4; i++) {
    sumMv += samples[i];
  }
  float meanMv = (float)sumMv / 12.0f;
  int   rawEq  = constrain((int)lroundf((meanMv / 3300.0f) * 4095.0f), 0, 4095);

  Adc50HzSampleResult out;
  out.trimmedMeanMv = meanMv;
  out.rawEquivalent = rawEq;
  out.minMv         = minMv;
  out.maxMv         = maxMv;
  out.peakToPeakMv  = (maxMv >= minMv) ? (maxMv - minMv) : 0;
  out.nearZeroCount = zeroCnt;
  out.nearRailCount = railCnt;
  return out;
}

/**
 * Mengecek apakah pembacaan 1 siklus 50 Hz menunjukkan pin mengambang (floating)
 * atau modul sensor kehilangan catu daya (misal saat hanya ditenagai USB).
 * Pin floating di dekat jalur USB menangkap gelombang 50 Hz terpotong di 0V:
 * sebagian sampel menempel <= 25 mV (`nearZeroCount >= 3`) sementara puncak
 * lainnya melompat >= 280 mV dalam jendela 20 ms yang sama.
 */
inline bool isAdcWaveFloatingOrUnpowered(const Adc50HzSampleResult& s) {
  if (s.trimmedMeanMv <= 25.0f || s.trimmedMeanMv >= 3240.0f) {
    return true;
  }
  if (s.nearZeroCount >= 3 && s.peakToPeakMv >= 280U) {
    return true;
  }
  if (s.nearRailCount >= 3 && s.peakToPeakMv >= 280U) {
    return true;
  }
  if (s.peakToPeakMv >= 850U) {
    return true;
  }
  return false;
}

/**
 * Uji impedansi tinggi jarang-jarang (hanya dipanggil saat sinyal mencurigakan)
 * agar tidak pernah mengganggu kapasitor filter sensor pada pembacaan normal.
 */
inline bool isAnalogPinFloatingPassiveCheck(uint8_t pin) {
  pinMode(pin, INPUT_PULLDOWN);
  delay(2);
  uint32_t lowMv = analogReadMilliVolts(pin);

  pinMode(pin, INPUT_PULLUP);
  delay(2);
  uint32_t highMv = analogReadMilliVolts(pin);

  pinMode(pin, INPUT);
  analogSetPinAttenuation(pin, ADC_11db);
  delay(3);
  return (lowMv < 120U && highMv > 3050U);
}

/**
 * Uji impedansi tinggi khusus modul DMS Depoinovasi (impedansi output ~33k-47kOhm).
 * Pin benar-benar kosong/lepas hanya bila pull-down menarik < 80 mV DAN
 * pull-up internal (~45kOhm) mampu menarik hingga > 3150 mV (mendekati 3.3V).
 * Jika modul DMS terpasang (meski sedang mengeluarkan 0 mV di udara kering),
 * resistor output DMS menahan pull-up di kisaran ~1600 mV sehingga terbaca TERPASANG.
 */
inline bool isDmsPinTrulyOpen(uint8_t pin) {
  pinMode(pin, INPUT_PULLDOWN);
  delay(2);
  uint32_t lowMv = analogReadMilliVolts(pin);

  pinMode(pin, INPUT_PULLUP);
  delay(2);
  uint32_t highMv = analogReadMilliVolts(pin);

  pinMode(pin, INPUT);
  analogSetPinAttenuation(pin, ADC_11db);
  delay(12);  // Beri waktu kapasitor RC output DMS kembali tenang
  return (lowMv < 80U && highMv > 3150U);
}

/**
 * Mengecek apakah sinyal pH + DMS menunjukkan pin benar-benar terbuka/tanpa modul:
 * PENTING: Pada modul DMS Depoinovasi, output 0 mV yang tenang (`peakToPeakMv < 350`)
 * saat probe berada di udara kering / tanah sangat kering adalah VALID (terpasang),
 * BUKAN kabel putus! Hanya gelombang dengung 50 Hz liar atau mentok 3.3V yang mencurigakan.
 */
inline bool isPhDmsWaveSuspicious(const Adc50HzSampleResult& s) {
  if (s.trimmedMeanMv >= 3250.0f) {
    return true;
  }
  if (s.nearZeroCount >= 4 && s.peakToPeakMv >= 480U) {
    return true;
  }
  if (s.nearRailCount >= 4 && s.peakToPeakMv >= 400U) {
    return true;
  }
  if (s.peakToPeakMv >= 900U) {
    return true;
  }
  return false;
}

// ============================================================================
// 4. DRIVER MODULAR SENSOR PH TANAH (ANALOG ADC + KONTROL DMS)
// ============================================================================
class ModularSoilPhDriver {
private:
  PhInterfaceMode _mode;
  uint8_t         _pinOrPort;
  int8_t          _dmsCtrlPin;
  float           _calOffset;
  uint8_t         _invalidStreak = 0;
  uint16_t        _idleCheckTick = 0;
  bool            _pinOpenAtBoot = false;
  bool            _lastConnected = false;
  int             _lastRaw       = 0;
  float           _lastPh        = NAN;

public:
  ModularSoilPhDriver(
    PhInterfaceMode mode,
    uint8_t pinOrPort,
    float calOffset = 0.0f,
    int8_t dmsCtrlPin = -1
  ) : _mode(mode),
      _pinOrPort(pinOrPort),
      _dmsCtrlPin(dmsCtrlPin),
      _calOffset(calOffset) {}

  void begin() {
    if (_mode == PH_MODE_ANALOG_ADC) {
      pinMode(_pinOrPort, INPUT);
      analogSetPinAttenuation(_pinOrPort, ADC_11db);
      if (_dmsCtrlPin >= 0) {
        pinMode((uint8_t)_dmsCtrlPin, OUTPUT);
        digitalWrite((uint8_t)_dmsCtrlPin, LOW);  // Aktifkan modul DMS (Active LOW)
        delay(10);
      }
      _pinOpenAtBoot = isDmsPinTrulyOpen(_pinOrPort);
    }
  }

  void setDmsActive(bool active) {
    if (_dmsCtrlPin >= 0) {
      digitalWrite((uint8_t)_dmsCtrlPin, active ? LOW : HIGH);
    }
  }

  void setCalibrationOffset(float offset) {
    _calOffset = offset;
  }

  float getCalibrationOffset() const {
    return _calOffset;
  }

  SoilPhReading read() {
    SoilPhReading res = { false, NAN, 0, "not_connected" };
    if (_mode == PH_MODE_PENDING_DATASHEET) {
      return res;
    }

    if (_mode == PH_MODE_ANALOG_ADC) {
      if (_dmsCtrlPin >= 0) {
        digitalWrite((uint8_t)_dmsCtrlPin, LOW);
      }

      Adc50HzSampleResult s = sampleCalibratedAdc50Hz(_pinOrPort);
      _idleCheckTick++;

      bool waveBad = isPhDmsWaveSuspicious(s);
      // Re-verifikasi fisik hanya tiap ~5 detik apabila sebelumnya terdeteksi terbuka
      // atau apabila output 0 mV terus-menerus, agar hot-plug tetap terdeteksi
      if (waveBad || (_pinOpenAtBoot && _idleCheckTick >= 50U) ||
          (s.trimmedMeanMv <= 15.0f && _idleCheckTick >= 50U)) {
        _idleCheckTick = 0;
        bool openNow = waveBad || isDmsPinTrulyOpen(_pinOrPort);
        if (openNow) {
          _pinOpenAtBoot = true;
          if (_invalidStreak < 10) {
            _invalidStreak++;
          }
          if (_lastConnected && _invalidStreak < 4 && !isnan(_lastPh)) {
            res.connected = true;
            res.rawValue  = _lastRaw;
            res.phValue   = _lastPh;
            res.status    = "online";
            return res;
          }
          _lastConnected = false;
          _lastPh        = NAN;
          return res;
        }
        _pinOpenAtBoot = false;
      }

      if (_pinOpenAtBoot) {
        return res;
      }

      _invalidStreak = 0;
      int   raw      = s.rawEquivalent;
      float adc10    = raw / 4.0f;
      float ph       = (-0.0233f * adc10) + 12.698f + _calOffset;
      float clamped  = constrain(ph, 0.0f, 14.0f);

      _lastConnected = true;
      _lastRaw       = raw;
      _lastPh        = clamped;

      res.connected  = true;
      res.rawValue   = raw;
      res.phValue    = clamped;
      res.status     = "online";
      return res;
    }

    return res;
  }
};

// ============================================================================
// 5. DRIVER MODULAR SENSOR DMS KELEMBAPAN TANAH (ANALOG / DIGITAL)
// ============================================================================
class ModularSoilDmsDriver {
private:
  DmsInterfaceMode _mode;
  uint8_t          _pin;
  bool             _calibrated;
  int              _rawDry;
  int              _rawWet;

public:
  ModularSoilDmsDriver(
    DmsInterfaceMode mode,
    uint8_t pin,
    bool calibrated = false,
    int rawDry = 3200,
    int rawWet = 1400
  ) : _mode(mode),
      _pin(pin),
      _calibrated(calibrated),
      _rawDry(rawDry),
      _rawWet(rawWet) {}

  void begin() {
    if (_mode == DMS_MODE_ANALOG_ADC || _mode == DMS_MODE_DIGITAL_GPIO) {
      pinMode(_pin, INPUT);
      if (_mode == DMS_MODE_ANALOG_ADC) {
        analogSetPinAttenuation(_pin, ADC_11db);
      }
    }
  }

  SoilDmsReading read() {
    SoilDmsReading res = { false, _calibrated, NAN, 0, "not_connected" };
    if (_mode == DMS_MODE_PENDING_DATASHEET) {
      return res;
    }

    if (_mode == DMS_MODE_ANALOG_ADC) {
      Adc50HzSampleResult s = sampleCalibratedAdc50Hz(_pin);
      if (isAdcWaveFloatingOrUnpowered(s)) {
        return res;
      }

      int raw       = s.rawEquivalent;
      res.connected = true;
      res.rawValue  = raw;

      if (_calibrated && (_rawDry != _rawWet)) {
        float pct = ((float)(_rawDry - raw) / (float)(_rawDry - _rawWet)) * 100.0f;
        res.moisturePercent = constrain(pct, 0.0f, 100.0f);
        res.status          = "online";
      } else {
        res.moisturePercent = NAN;
        res.status          = "uncalibrated";
      }
      return res;
    }

    if (_mode == DMS_MODE_DIGITAL_GPIO) {
      int state     = digitalRead(_pin);
      res.connected = true;
      res.rawValue  = state;
      res.status    = _calibrated ? "online" : "uncalibrated";
      return res;
    }

    return res;
  }
};

// ============================================================================
// 6. DRIVER CAPACITIVE SOIL MOISTURE SENSOR (ADC1 EFUSE + 50HZ REJECTION)
// ============================================================================
class CapacitiveMoistureDriver {
private:
  uint8_t  _pin;
  int      _rawDry;
  int      _rawWet;
  uint8_t  _invalidStreak     = 0;
  uint16_t _passiveCheckTicks = 0;
  bool     _confirmedFloating = false;
  bool     _lastConnected     = false;
  int      _lastRaw           = 0;
  float    _lastPct           = NAN;

public:
  CapacitiveMoistureDriver(uint8_t pin, int rawDry = 2950, int rawWet = 1250)
    : _pin(pin), _rawDry(rawDry), _rawWet(rawWet) {}

  void begin() {
    pinMode(_pin, INPUT);
    analogSetPinAttenuation(_pin, ADC_11db);
    _confirmedFloating = isAnalogPinFloatingPassiveCheck(_pin);
  }

  void setCalibrationBounds(int rawDry, int rawWet) {
    if (rawDry != rawWet) {
      _rawDry = rawDry;
      _rawWet = rawWet;
    }
  }

  int getRawDry() const {
    return _rawDry;
  }

  int getRawWet() const {
    return _rawWet;
  }

  SoilDmsReading read() {
    SoilDmsReading res = { false, true, NAN, 0, "not_connected" };

    // Baca 20 sampel 1 siklus penuh 50 Hz TANPA menyuntikkan PULLUP/PULLDOWN
    Adc50HzSampleResult s = sampleCalibratedAdc50Hz(_pin);
    _passiveCheckTicks++;

    // Hanya lakukan uji impedansi pasif setiap ~4 detik bila belum terhubung
    // atau bila gelombang menunjukkan gejala pin terbuka
    bool waveSuspicious = isAdcWaveFloatingOrUnpowered(s);
    if (waveSuspicious || (_confirmedFloating && (_passiveCheckTicks >= 40U))) {
      _passiveCheckTicks = 0;
      if (waveSuspicious || isAnalogPinFloatingPassiveCheck(_pin)) {
        _confirmedFloating = true;
        if (_invalidStreak < 10) {
          _invalidStreak++;
        }
        if (_lastConnected && _invalidStreak < 3 && !isnan(_lastPct)) {
          res.connected       = true;
          res.rawValue        = _lastRaw;
          res.moisturePercent = _lastPct;
          res.status          = "online";
          return res;
        }
        _lastConnected = false;
        _lastPct       = NAN;
        return res;
      }
      _confirmedFloating = false;
    }

    if (_confirmedFloating) {
      return res;
    }

    _invalidStreak      = 0;
    int   raw           = s.rawEquivalent;
    float denom         = (float)(_rawDry - _rawWet);
    float pct           = (denom != 0.0f)
                            ? (((float)(_rawDry - raw) / denom) * 100.0f)
                            : 0.0f;
    float clampedPct    = constrain(pct, 0.0f, 100.0f);

    _lastConnected      = true;
    _lastRaw            = raw;
    _lastPct            = clampedPct;

    res.connected       = true;
    res.rawValue        = raw;
    res.moisturePercent = clampedPct;
    res.status          = "online";
    return res;
  }
};

#endif // SMART_SOIL_SENSOR_DRIVERS_H
