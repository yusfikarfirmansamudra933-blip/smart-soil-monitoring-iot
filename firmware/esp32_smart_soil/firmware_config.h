#pragma once
#ifndef SMART_SOIL_FIRMWARE_CONFIG_H
#define SMART_SOIL_FIRMWARE_CONFIG_H

#include <Arduino.h>

/**
 * ============================================================================
 * MODULE       : firmware_config.h
 * PROJECT      : Smart Soil Monitoring IoT — ESP32-S3 N16R8 Modular Firmware
 * DESCRIPTION  : Konfigurasi terpusat untuk identitas perangkat, endpoint API,
 *                pemetaan pin GPIO ESP32-S3 N16R8, batas kalibrasi sensor,
 *                parameter energi INA226/CN3791, serta interval waktu sistem.
 *
 * HARDWARE CONSTRAINTS (ESP32-S3 N16R8):
 * - Flash      : 16 MB QIO (Partisi OTA + LittleFS Offline Logger)
 * - PSRAM      : 8 MB Octal (OPI) PSRAM
 * - DILARANG   : Jangan pernah menggunakan GPIO 35, 36, 37 karena terhubung
 *                langsung ke bus internal Octal SPI PSRAM!
 * - Energi     : 2x INA226 pada Dual Hardware I2C (Wire GPIO 8/9 & Wire1 GPIO 10/11)
 *                bekerja bersama MPPT Solar Charge Controller CN3791.
 * ============================================================================
 */

// ============================================================================
// 1. IDENTITAS PERANGKAT, VERSI FIRMWARE, & CLOUD API ENDPOINT
// ============================================================================
constexpr const char* FIRMWARE_VERSION   = "v4.1.0-1s6p-esp32s3";
static String deviceIdentity, deviceToken, portalPassword;
#define DEVICE_ID (deviceIdentity.c_str())
#define API_KEY (deviceToken.c_str())
constexpr const char* BASE_API_URL       = "https://smart-soil-monitoring-iot.vercel.app";

constexpr const char* OTA_HOSTNAME       = "smartsoil-esp32s3";
constexpr const char* MDNS_HOSTNAME      = "smartsoil";
constexpr const char* SOFTAP_SETUP_SSID  = "SmartSoil-Setup";

// ============================================================================
// 2. KREDENSIAL DEFAULT WIFI & MODEM 4G LTE (DAPAT DIUBAH VIA PORTAL HP NVS)
// ============================================================================
constexpr const char* MODEM_AP_SSID = "";
constexpr const char* MODEM_AP_PASS = "";
constexpr const char* MODEM_ROUTER_IP    = "auto";
constexpr const char* MODEM_WEB_PASSWORD = "";

// ============================================================================
// 3. PEMETAAN PIN GPIO ESP32-S3 N16R8 (BEBAS KONFLIK OPI PSRAM GPIO 35/36/37)
// ============================================================================
// Tombol Fisik & Indikator Onboard
#define PIN_BOOT_BUTTON        0     // Tombol BOOT bawaan (Tahan >= 2-3 dtk -> SoftAP Setup)
#define PIN_ACTIVE_BUZZER      21    // Active Buzzer (Alarm kuota/pulsa Modem 4G menipis)
#define PIN_ONBOARD_RGB_ALT    38    // LED RGB bawaan varian DevKitC-1 lama (dimatikan saat boot)
#define PIN_ONBOARD_RGB_MAIN   48    // LED RGB bawaan varian DevKitC-1 N16R8 (dimatikan saat boot)

// Dual Hardware I2C Bus untuk 2x Sensor Energi DC INA226 + CN3791 MPPT
// Menggunakan 2 bus I2C independen sehingga kedua modul INA226 dapat memakai alamat default 0x40
#define PIN_SOLAR_SDA          8     // I2C0 (Wire)  SDA -> INA226 #1 Panel Surya
#define PIN_SOLAR_SCL          9     // I2C0 (Wire)  SCL -> INA226 #1 Panel Surya
#define PIN_BATT_SDA           10    // I2C1 (Wire1) SDA -> INA226 #2 Baterai 1S6P Li-ion
#define PIN_BATT_SCL           11    // I2C1 (Wire1) SCL -> INA226 #2 Baterai 1S6P Li-ion
#define INA226_DEFAULT_ADDR    0x40  // Alamat I2C default INA226 (atau 0x41 bila jumper A0 disolder)

// Sensor Tanah (1-Wire & ADC1 — Aman digunakan saat WiFi 2.4GHz aktif)
#define PIN_DS18B20            4     // DS18B20 Waterproof (1-Wire + Resistor Pull-up 4.7kOhm ke 3.3V)
#define PIN_CAP_MOISTURE       5     // Capacitive Soil Moisture Sensor (ADC1_CH4)
#define PIN_SOIL_PH_ADC        6     // Sensor pH Tanah Analog Output via Modul DMS (ADC1_CH5)
#define PIN_DMS_CTRL           7     // Pin Kontrol / Enable Modul DMS (Active LOW)

// Antarmuka UART2 Opsional untuk Modul Modem 4G AT Command (SIM7600 / A7670 / EC200U)
#define PIN_MODEM_TX           17    // UART2 TX ESP32-S3 -> RX Modul 4G
#define PIN_MODEM_RX           18    // UART2 RX ESP32-S3 -> TX Modul 4G

// ============================================================================
// 4. PARAMETER DEFAULT KALIBRASI SENSOR, ENERGI, & AMBANG ALARM
// ============================================================================
constexpr float DEFAULT_PH_CAL_OFFSET        = 0.0f;
constexpr int   DEFAULT_CAP_DRY_ADC          = 2950;
constexpr int   DEFAULT_CAP_WET_ADC          = 1250;

// v4.1: U4 and U5 use different physical shunts. Do not flash on R100/3S nodes.
constexpr float SOLAR_SHUNT_OHMS = 0.100f;
constexpr float SOLAR_CURRENT_RANGE_A = 0.8f;
constexpr float BATT_SHUNT_OHMS = 0.010f;
constexpr float BATT_CURRENT_RANGE_A = 8.0f;  // ADC scale, not a safe operating current
constexpr float BATT_NOMINAL_CAPACITY_WH = 6 * 2.0f * 3.7f;
constexpr float BATT_EMPTY_V = 3.20f; // estimation only, not a protection threshold
constexpr float BATT_FULL_V = 4.20f;
static_assert(BATT_SHUNT_OHMS * BATT_CURRENT_RANGE_A <= 0.0819175f, "U5 range");
static_assert(SOLAR_SHUNT_OHMS * SOLAR_CURRENT_RANGE_A <= 0.0819175f, "U4 range");

constexpr float DEFAULT_MODEM_QUOTA_MIN_MB   = 500.0f;
constexpr float DEFAULT_MODEM_CREDIT_MIN_RP  = 10000.0f;
constexpr float DEFAULT_BATTERY_LOW_ALARM_V  = 3.60f;
constexpr bool  DEFAULT_BUZZER_ENABLED       = true;

// ============================================================================
// 5. KONSTANTA SISTEM, FREERTOS DUAL-CORE, & INTERVAL WAKTU (MILLISECONDS)
// ============================================================================
constexpr unsigned long SERIAL_BAUD_RATE          = 115200UL;
constexpr uint32_t      CPU_FREQ_REALTIME_MHZ     = 240U;
constexpr uint8_t       ADC_RESOLUTION_BITS       = 12U;
constexpr uint32_t      WDT_TIMEOUT_SEC           = 45U;

constexpr uint32_t      CORE0_TASK_STACK_BYTES    = 8192U;
constexpr uint32_t      CORE0_TASK_PRIORITY       = 2U;
constexpr unsigned long CORE0_SAMPLE_INTERVAL_MS  = 100UL;
constexpr uint32_t      INA226_HOTPLUG_TICKS      = 30U;   // Re-init tiap 30 x 100ms = 3 detik
constexpr uint32_t      TEMP_SAMPLE_TICKS         = 20U;   // Baca suhu tiap 20 x 100ms = 2 detik

constexpr unsigned long DEFAULT_SEND_INTERVAL_MS  = 2000UL;
constexpr unsigned long FIRST_TELEMETRY_DELAY_MS  = 3500UL;
constexpr unsigned long CONFIG_SYNC_MS            = 15000UL;
constexpr unsigned long SMS_POLL_MS               = 120000UL;
constexpr int           OFFLINE_SYNC_BATCH_SIZE   = 2;

#endif // SMART_SOIL_FIRMWARE_CONFIG_H
