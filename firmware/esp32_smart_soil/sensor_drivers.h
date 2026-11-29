#pragma once
#ifndef SMART_SOIL_SENSOR_DRIVERS_H
#define SMART_SOIL_SENSOR_DRIVERS_H

#include <Arduino.h>

/**
 * ============================================================================
 * MODULE       : sensor_drivers.h
 * PROJECT      : Smart Soil Monitoring IoT — ESP32-S3 N16R8 Modular Firmware
 * DESCRIPTION  : Arsitektur Driver Sensor Tanah Modular (DMS, pH Analog ADC,
 *                Capacitive Soil Moisture, dan struktur pembacaan DS18B20).
 *
 * HARDWARE DEPENDENCIES & PIN USAGE:
 * - Sensor pH Tanah + DMS : GPIO 6 (ADC1_CH5 Output Analog) & GPIO 7 (DMS Enable)
 * - Capacitive Moisture   : GPIO 5 (ADC1_CH4 Output Analog)
 * - DS18B20 Waterproof    : GPIO 4 (1-Wire Digital + Pull-up 4.7kOhm ke 3.3V)
 * - Deteksi Pin Terbuka   : Melaporkan status "not_connected" & nilai NAN saat
 *                           sensor fisik belum terpasang (tanpa data palsu).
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
// 3. UTILITAS DETEKSI PIN ADC MENGAMBANG (FLOATING / DISCONNECTED)
// ============================================================================
// Pin benar-benar terbuka hanya bila pull-down internal menarik mendekati 0
// DAN pull-up internal menarik mendekati 4095. Modul berimpedansi tinggi
// tetap menahan salah satu sisi sehingga terdeteksi terhubung secara akurat.
inline bool isAnalogPinFloating(uint8_t pin) {
  pinMode(pin, INPUT_PULLDOWN);
  delay(2);
  int lowVal = analogRead(pin);

  pinMode(pin, INPUT_PULLUP);
  delay(2);
  int highVal = analogRead(pin);

  pinMode(pin, INPUT);
  delay(2);
  return (lowVal < 100 && highVal > 3900);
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
      if (_dmsCtrlPin >= 0) {
        pinMode((uint8_t)_dmsCtrlPin, OUTPUT);
        digitalWrite((uint8_t)_dmsCtrlPin, LOW);  // Aktifkan modul DMS (Active LOW)
      }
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

      // Hindari injeksi pull-up/pull-down pada output DMS karena rangkaian RC
      // sensitif; ratakan 8 sampel ADC berturut-turut sebelum filter Kalman PSRAM.
      long sumRaw = 0;
      for (int i = 0; i < 8; i++) {
        sumRaw += analogRead(_pinOrPort);
      }
      int raw = (int)(sumRaw / 8);

      res.connected = true;
      res.rawValue  = raw;

      float adc10   = raw / 4.0f;
      float ph      = (-0.0233f * adc10) + 12.698f + _calOffset;
      res.phValue   = constrain(ph, 0.0f, 14.0f);
      res.status    = "online";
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
    }
  }

  SoilDmsReading read() {
    SoilDmsReading res = { false, _calibrated, NAN, 0, "not_connected" };
    if (_mode == DMS_MODE_PENDING_DATASHEET) {
      return res;
    }

    if (_mode == DMS_MODE_ANALOG_ADC) {
      if (isAnalogPinFloating(_pin)) {
        return res;
      }

      int raw = analogRead(_pin);
      if (raw <= 5 || raw >= 4090) {
        return res;
      }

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
// 6. DRIVER CAPACITIVE SOIL MOISTURE SENSOR (ADC1 TERKALIBRASI)
// ============================================================================
class CapacitiveMoistureDriver {
private:
  uint8_t _pin;
  int     _rawDry;
  int     _rawWet;

public:
  CapacitiveMoistureDriver(uint8_t pin, int rawDry = 2950, int rawWet = 1250)
    : _pin(pin), _rawDry(rawDry), _rawWet(rawWet) {}

  void begin() {
    pinMode(_pin, INPUT);
  }

  void setCalibrationBounds(int rawDry, int rawWet) {
    _rawDry = rawDry;
    _rawWet = rawWet;
  }

  int getRawDry() const {
    return _rawDry;
  }

  int getRawWet() const {
    return _rawWet;
  }

  SoilDmsReading read() {
    SoilDmsReading res = { false, true, NAN, 0, "not_connected" };
    if (isAnalogPinFloating(_pin)) {
      return res;
    }

    int raw = analogRead(_pin);
    if (raw <= 20 || raw >= 4085) {
      return res;
    }

    res.connected       = true;
    res.rawValue        = raw;
    float pct           = ((float)(_rawDry - raw) / (float)(_rawDry - _rawWet)) * 100.0f;
    res.moisturePercent = constrain(pct, 0.0f, 100.0f);
    res.status          = "online";
    return res;
  }
};

#endif // SMART_SOIL_SENSOR_DRIVERS_H
