/**
 * ============================================================================
 * SMART SOIL MONITORING IoT — ESP32-S3 N16R8 MODULAR FIRMWARE (v3.3.0)
 * ============================================================================
 * FILE         : esp32_smart_soil.ino
 * TARGET MCU   : ESP32-S3 N16R8 (Dual-Core 240MHz, 16MB QIO Flash, 8MB OPI PSRAM)
 *                *PENTING: GPIO 35, 36, 37 dikhususkan untuk bus 8MB OPI PSRAM*
 *
 * ARSITEKTUR DUAL-CORE FREERTOS:
 * - Core 0     : Sampling deterministik 100ms, Trimmed Median-Kalman Filter di
 *                8MB OPI PSRAM, Coulomb Counting (Wh), prediksi sisa jam baterai
 *                1S6P Li-ion, auto hot-plug INA226, & polling cepat tombol BOOT.
 * - Core 1     : Portal Web Lokal Captive Portal (http://192.168.4.1 & mDNS
 *                http://smartsoil.local), Wireless OTA (Browser/ArduinoOTA/Cloud),
 *                Offline Logger 16MB LittleFS, SMS Kuota Modem 4G, & HTTPS POST.
 *
 * RINGKASAN KOMPONEN HARDWARE UTAMA:
 * 1. Energi DC : 2x INA226 (I2C0 GPIO 8/9 Panel Surya, I2C1 GPIO 10/11 Baterai)
 *                + MPPT Solar Charge Controller CN3791 (NAN bila tidak terpasang).
 * 2. Tanah     : DS18B20 Waterproof (GPIO 4), Capacitive Soil Moisture (GPIO 5),
 *                Sensor pH Tanah Analog ADC + Modul DMS (GPIO 6 & GPIO 7).
 * 3. Koneksi   : Modem 4G LTE + Active Buzzer (GPIO 21) peringatan pulsa/kuota.
 * ============================================================================
 */

#include <WiFi.h>
#include <HTTPClient.h>
#include <Wire.h>
#include <OneWire.h>
#include <DallasTemperature.h>
#include <INA226_WE.h>
#include <time.h>

#include "firmware_config.h"
#include "trust_roots.h"
#include "signed_update.h"
#include <cJSON.h>
#include <Preferences.h>
#include "sensor_drivers.h"
#include "modem_quota_reader.h"
#include "offline_logger.h"
#include "psram_filter_and_coulomb.h"
#include "psram_edge_ai.h"
#include "local_portal.h"
static Preferences identity;
static String bootId, lastAck, runningCommand;
static bool powerSaving=false;
static volatile uint32_t readMs=2000;
static void acknowledgeCommand(){
  if(runningCommand.length()==36 && identity.putString("ack",runningCommand)) lastAck=runningCommand;
}
static void provision(){
  identity.begin("soil_identity",false);
  deviceIdentity=identity.getString("device","");
  deviceToken=identity.getString("token","");
  lastAck=identity.getString("ack","");
  portalPassword=identity.getString("portal","");
  if(portalPassword.isEmpty()){
    char pwd[25]; snprintf(pwd,sizeof(pwd),"%08lx%08lx%08lx",(unsigned long)esp_random(),(unsigned long)esp_random(),(unsigned long)esp_random());
    portalPassword=pwd; identity.putString("portal",portalPassword);
    Serial.println("Simpan sandi setup lokal: "+portalPassword);
  }
  bootId=String(esp_random(),HEX)+"-"+String(esp_random(),HEX);
}
static void serialSetup(String input){
  if(input.startsWith("MODEM_PASSWORD ")){if(identity.putString("modem",input.substring(15)))ESP.restart();return;}
  if(input=="PORTAL_PASSWORD"){Serial.println(portalPassword);return;}
  if(input=="FORMAT_EMPTY_FS"){if(!LittleFS.begin(false) && LittleFS.format())ESP.restart();return;}
  int sep=input.indexOf(' ',10);
  if(!input.startsWith("PROVISION ")||sep<11)return;
  String id=input.substring(10,sep),token=input.substring(sep+1);
  if(id.length()>32 || token.length()<8 ||token.length()>192)return;
  for(char c:id)if(!isalnum(c)&&c!='-'&&c!='_')return;
  if(deviceIdentity.length() && deviceIdentity!=id){Serial.println("ID berbeda. Gunakan perangkat yang sesuai.");return;}
  if(identity.putString("device",id)&&identity.putString("token",token))ESP.restart();
}


// ============================================================================
// 1. KONFIGURASI DINAMIS RUNTIME (DAPAT DISINKRONKAN DARI CLOUD / NVS)
// ============================================================================
const ModemSmsSourceMode MODEM_SMS_MODE = MODEM_SMS_HTTP_ZTE;

float         modemQuotaMinMb     = DEFAULT_MODEM_QUOTA_MIN_MB;
float         modemCreditMinRp    = DEFAULT_MODEM_CREDIT_MIN_RP;
float         batteryLowAlarmV    = DEFAULT_BATTERY_LOW_ALARM_V;
float         moistureMinAlarmPct = 60.0f;
bool          buzzerEnabled       = DEFAULT_BUZZER_ENABLED;
unsigned long sendIntervalMs      = DEFAULT_SEND_INTERVAL_MS;

// ============================================================================
// 2. INSTANSIASI OBJEK DRIVER HARDWARE, MODEM, PORTAL, & LOGGER
// ============================================================================
INA226_WE inaSolar(&Wire, INA226_DEFAULT_ADDR);
INA226_WE inaBattery(&Wire1, INA226_DEFAULT_ADDR);
bool      inaSolarOk   = false;
bool      inaBatteryOk = false;

OneWire           oneWire(PIN_DS18B20);
DallasTemperature ds18b20(&oneWire);

HardwareSerial         ModemSerial(2);
ModemQuotaReader       modemReader(MODEM_SMS_MODE, MODEM_ROUTER_IP, MODEM_WEB_PASSWORD, &ModemSerial);
OfflineTelemetryLogger offlineLogger;
CoulombEnergyMeter     coulombMeter;
LocalConfigPortal      localPortal;

ModularSoilPhDriver      phSensor(PH_MODE_ANALOG_ADC, PIN_SOIL_PH_ADC, DEFAULT_PH_CAL_OFFSET, PIN_DMS_CTRL);
CapacitiveMoistureDriver capMoistureSensor(PIN_CAP_MOISTURE, DEFAULT_CAP_DRY_ADC, DEFAULT_CAP_WET_ADC);

// ============================================================================
// 3. FILTER SINYAL DIGITAL DI MEMORI 8MB OPI PSRAM
// ============================================================================
PsramSignalFilter psramPhFilter(64, 0.01f, 0.15f);
PsramSignalFilter psramPhRawFilter(32, 1.5f, 18.0f);
PsramSignalFilter psramMoistFilter(64, 0.02f, 0.25f);
PsramSignalFilter psramMoistRawFilter(32, 2.0f, 20.0f);
PsramSignalFilter psramTempFilter(16, 0.01f, 0.08f);
PsramSignalFilter psramHwTempFilter(16, 0.02f, 0.15f);

PsramSignalFilter psramSolarVFilter(32, 0.02f, 0.10f);
PsramSignalFilter psramSolarIFilter(32, 0.02f, 0.10f);
PsramSignalFilter psramSolarPFilter(32, 0.02f, 0.10f);

PsramSignalFilter psramBattVFilter(32, 0.01f, 0.08f);
PsramSignalFilter psramBattIFilter(32, 0.02f, 0.10f);
PsramSignalFilter psramBattPFilter(32, 0.02f, 0.10f);
PsramEdgeAiEngine psramEdgeAi;

// ============================================================================
// 4. STATE BERSAMA ANTAR-CORE (SHARED STATE & SYNCHRONIZATION PRIMITIVES)
// ============================================================================
struct SharedSensorState {
  SoilPhReading     ph           = { false, NAN, 0, "not_connected" };
  SoilDmsReading    cap          = { false, true, NAN, 0, "not_connected" };
  SoilTempReading   temp         = { false, NAN, "not_connected" };
  EdgeAiDiagnostics edgeAi;
  float             hwTempC      = NAN;
  float             solarV       = NAN;
  float             solarI       = NAN;
  float             solarP       = NAN;
  float             solarWh      = NAN;
  float             battV        = NAN;
  float             battI        = NAN;
  float             battP        = NAN;
  float             battWh       = NAN;
  float             battRemHours = NAN;
  bool              psramActive  = false;
};

SharedSensorState sharedState;
SemaphoreHandle_t stateMutex      = nullptr;
SemaphoreHandle_t driverMutex     = nullptr;
TaskHandle_t      core0TaskHandle = nullptr;

bool          ntpSynced          = false;
bool          arduinoOtaStarted  = false;
bool          buzzerActive       = false;
bool          firstTelemetrySent = false;
unsigned long lastSendMs         = 0;
unsigned long lastSmsPollMs      = 0;
unsigned long lastConfigSyncMs   = 0;
unsigned long lastBuzzerBeepMs   = 0;

// ============================================================================
// 5. FUNGSI PEMBANTU SENSOR, ACTIVE BUZZER, & PARSER KONFIGURASI
// ============================================================================
void onPortalCalibrationChanged(float phOff, int capDry, int capWet) {
  if (driverMutex && xSemaphoreTake(driverMutex, pdMS_TO_TICKS(100)) == pdTRUE) {
    phSensor.setCalibrationOffset(phOff);
    capMoistureSensor.setCalibrationBounds(capDry, capWet);
    xSemaphoreGive(driverMutex);
  } else {
    phSensor.setCalibrationOffset(phOff);
    capMoistureSensor.setCalibrationBounds(capDry, capWet);
  }
}

void updateActiveBuzzer(bool shouldRing) {
  buzzerActive = buzzerEnabled && shouldRing;
  if (buzzerActive) {
    if (lastBuzzerBeepMs == 0 || (millis() - lastBuzzerBeepMs >= 30000UL)) {
      lastBuzzerBeepMs = millis();
      for (int i = 0; i < 3; i++) {
        digitalWrite(PIN_ACTIVE_BUZZER, HIGH);
        delay(180);
        digitalWrite(PIN_ACTIVE_BUZZER, LOW);
        delay(120);
      }
    }
  } else {
    lastBuzzerBeepMs = 0;
    digitalWrite(PIN_ACTIVE_BUZZER, LOW);
  }
}

void ringBuzzerForced() {
  Serial.println("[REMOTE CMD] Membunyikan Active Buzzer 3x dari Dashboard Web...");
  for (int i = 0; i < 3; i++) {
    feedHardwareWatchdog();
    digitalWrite(PIN_ACTIVE_BUZZER, HIGH);
    delay(200);
    digitalWrite(PIN_ACTIVE_BUZZER, LOW);
    delay(120);
  }
}

// Pembacaan DS18B20 non-blocking (bebas jeda 750ms di Core 0) + filter nilai reset 85.0C & glitch CRC
SoilTempReading pollDs18b20Async(uint32_t tickCounter, const SoilTempReading& prevValid, uint8_t& failStreak) {
  // Setiap 20 tick (2.0 detik): pada tick ke-0 minta konversi async, pada tick ke-10 (1.0 dtk kemudian) ambil hasil
  uint32_t phase = tickCounter % TEMP_SAMPLE_TICKS;
  if (phase == 0) {
    ds18b20.requestTemperatures();
    return prevValid;
  }
  if (phase != 10) {
    return prevValid;
  }

  float t = ds18b20.getTempCByIndex(0);
  bool isPowerOnDefault85 = (!prevValid.connected && fabsf(t - 85.0f) < 0.05f);

  if (t == DEVICE_DISCONNECTED_C || t < -40.0f || t > 120.0f || isPowerOnDefault85) {
    if (failStreak < 10) {
      failStreak++;
    }
    // Tahan hingga 2 kali gangguan CRC sesaat sebelum melaporkan not_connected
    if (prevValid.connected && failStreak <= 2 && !isnan(prevValid.temperatureC)) {
      return prevValid;
    }
    SoilTempReading dis = { false, NAN, "not_connected" };
    return dis;
  }

  failStreak = 0;
  SoilTempReading ok = { true, t, "online" };
  return ok;
}

float extractJsonNumber(const String& json, const char* key, float fallback) {
  String pat = String("\"") + key + "\":";
  int    idx = json.indexOf(pat);
  if (idx < 0) {
    return fallback;
  }

  idx += pat.length();
  while (idx < (int)json.length() && json[idx] == ' ') {
    idx++;
  }
  return json.substring(idx, idx + 16).toFloat();
}

String getIsoTimestampOrEmpty() {
  time_t now = time(nullptr);
  if (now < 1700000000) {
    return "";
  }

  struct tm tmUtc;
  gmtime_r(&now, &tmUtc);
  char buf[28];
  strftime(buf, sizeof(buf), "%Y-%m-%dT%H:%M:%SZ", &tmUtc);
  return String(buf);
}

// ============================================================================
// 6. CORE 0 FREERTOS TASK: SAMPLING 100MS, PSRAM FILTER, & COULOMB COUNTING
// ============================================================================
void sensorCore0Task(void* pvParameters) {
  (void)pvParameters;
  registerCurrentTaskWatchdog();

  unsigned long   prevTickMs     = millis();
  uint32_t        tickCounter    = 0;
  uint8_t         tempFailStreak = 0;
  SoilTempReading cachedTemp     = { false, NAN, "not_connected" };
  float           cachedHwTemp   = temperatureRead();

  for (;;) {
    unsigned long nowMs = millis();
    float         dtSec = (nowMs - prevTickMs) / 1000.0f;
    prevTickMs          = nowMs;

    // Pantau tombol BOOT setiap 100ms di Core 0 (bebas latensi HTTP di Core 1)
    localPortal.pollBootButtonFast();

    // 1. Akuisisi Sensor pH Tanah + DMS & Capacitive Soil Moisture
    SoilPhReading  rawPh;
    SoilDmsReading rawCap;
    if (xSemaphoreTake(driverMutex, pdMS_TO_TICKS(50)) == pdTRUE) {
      rawPh  = phSensor.read();
      rawCap = capMoistureSensor.read();
      xSemaphoreGive(driverMutex);
    } else {
      rawPh  = { false, NAN, 0, "not_connected" };
      rawCap = { false, true, NAN, 0, "not_connected" };
    }

    if (rawPh.connected && !isnan(rawPh.phValue)) {
      rawPh.rawValue = constrain((int)lroundf(psramPhRawFilter.pushAndFilter((float)rawPh.rawValue)), 0, 4095);
      rawPh.phValue  = psramPhFilter.pushAndFilter(rawPh.phValue);
    } else {
      psramPhRawFilter.reset();
      psramPhFilter.reset();
    }

    if (rawCap.connected && !isnan(rawCap.moisturePercent)) {
      rawCap.rawValue        = constrain((int)lroundf(psramMoistRawFilter.pushAndFilter((float)rawCap.rawValue)), 0, 4095);
      rawCap.moisturePercent = psramMoistFilter.pushAndFilter(rawCap.moisturePercent);
    } else {
      psramMoistRawFilter.reset();
      psramMoistFilter.reset();
    }

    // 2. Auto Hot-Plug Re-Init tiap 3 detik bila modul INA226 dipasang menyusul
    if (tickCounter % INA226_HOTPLUG_TICKS == 0) {
      if (!inaSolarOk) {
        inaSolarOk = inaSolar.init();
        if (inaSolarOk) {
          inaSolar.setResistorRange(SOLAR_SHUNT_OHMS, SOLAR_CURRENT_RANGE_A);
        }
      }
      if (!inaBatteryOk) {
        inaBatteryOk = inaBattery.init();
        if (inaBatteryOk) {
          inaBattery.setResistorRange(BATT_SHUNT_OHMS, BATT_CURRENT_RANGE_A);
        }
      }
    }

    // 3. Pembacaan INA226 #1 (Panel Surya — Bus I2C0 Wire)
    float sV = NAN, sI = NAN, sP = NAN;
    if (inaSolarOk) {
      float rawSV = inaSolar.getBusVoltage_V();
      bool validS = inaSolar.getI2cErrorCode() == 0;
      const float shuntS = inaSolar.getShuntVoltage_V();
      validS &= inaSolar.getI2cErrorCode() == 0 &&
                fabsf(shuntS) < SOLAR_SHUNT_OHMS * SOLAR_CURRENT_RANGE_A;
      const float rawSI = inaSolar.getCurrent_mA() / 1000.0f;
      validS &= inaSolar.getI2cErrorCode() == 0;
      const float rawSP = inaSolar.getBusPower() / 1000.0f;
      if (!validS || inaSolar.getI2cErrorCode() != 0) {
        inaSolarOk = false;
        psramSolarVFilter.reset();
        psramSolarIFilter.reset();
        psramSolarPFilter.reset();
      } else {
        sV = psramSolarVFilter.pushAndFilter(rawSV);
        sI = psramSolarIFilter.pushAndFilter(rawSI);
        sP = psramSolarPFilter.pushAndFilter(rawSP);
      }
    }

    // 4. Pembacaan INA226 #2 (Baterai 1S6P Li-ion — Bus I2C1 Wire1)
    float bV = NAN, bI = NAN, bP = NAN;
    if (inaBatteryOk) {
      float rawBV = inaBattery.getBusVoltage_V();
      bool validB = inaBattery.getI2cErrorCode() == 0;
      const float shuntB = inaBattery.getShuntVoltage_V();
      validB &= inaBattery.getI2cErrorCode() == 0 &&
                fabsf(shuntB) < BATT_SHUNT_OHMS * BATT_CURRENT_RANGE_A;
      const float rawBI = inaBattery.getCurrent_mA() / 1000.0f;
      validB &= inaBattery.getI2cErrorCode() == 0;
      const float rawBP = inaBattery.getBusPower() / 1000.0f;
      if (!validB || inaBattery.getI2cErrorCode() != 0) {
        inaBatteryOk = false;
        psramBattVFilter.reset();
        psramBattIFilter.reset();
        psramBattPFilter.reset();
      } else {
        bV = psramBattVFilter.pushAndFilter(rawBV);
        bI = psramBattIFilter.pushAndFilter(rawBI);
        bP = psramBattPFilter.pushAndFilter(rawBP);
      }
    }

    // 5. Integrasi energi Wh & estimasi sisa jam nyala baterai
    coulombMeter.update(inaSolarOk, sV, sP, inaBatteryOk, bV, bI, bP, dtSec);

    // 6. Pembacaan suhu tanah DS18B20 non-blocking & suhu internal SoC
    SoilTempReading tRead = pollDs18b20Async(tickCounter, cachedTemp, tempFailStreak);
    if ((tickCounter % TEMP_SAMPLE_TICKS) == 10) {
      if (tRead.connected && !isnan(tRead.temperatureC)) {
        tRead.temperatureC = psramTempFilter.pushAndFilter(tRead.temperatureC);
      } else {
        psramTempFilter.reset();
      }
      cachedTemp   = tRead;
      cachedHwTemp = psramHwTempFilter.pushAndFilter(temperatureRead());
    }
    tickCounter++;

    // 7. On-Device Edge AI (8MB OPI PSRAM Ring Buffer + OLS Dryout + Probe Fault)
    psramEdgeAi.pushSample100ms(
      rawPh.connected, rawPh.rawValue, rawPh.phValue,
      rawCap.connected, rawCap.rawValue, rawCap.moisturePercent,
      cachedTemp.connected, cachedTemp.temperatureC,
      moistureMinAlarmPct
    );
    EdgeAiDiagnostics edgeSnap = psramEdgeAi.getDiagnostics();

    // 8. Publikasi hasil terfilter ke SharedSensorState (thread-safe)
    if (xSemaphoreTake(stateMutex, pdMS_TO_TICKS(50)) == pdTRUE) {
      static unsigned long lastRead=0;
      if(!lastRead || nowMs-lastRead>=readMs){
        sharedState.ph=rawPh; sharedState.cap=rawCap; sharedState.temp=cachedTemp;
        lastRead=nowMs;
      }
      if(!rawPh.connected)sharedState.ph=rawPh;
      if(!rawCap.connected)sharedState.cap=rawCap;
      if(!cachedTemp.connected)sharedState.temp=cachedTemp;
      sharedState.edgeAi       = edgeSnap;
      sharedState.hwTempC      = cachedHwTemp;
      sharedState.solarV       = sV;
      sharedState.solarI       = sI;
      sharedState.solarP       = sP;
      sharedState.solarWh      = coulombMeter.getSolarEnergyWh(inaSolarOk);
      sharedState.battV        = bV;
      sharedState.battI        = bI;
      sharedState.battP        = bP;
      sharedState.battWh       = coulombMeter.getBatteryEnergyWh(inaBatteryOk);
      sharedState.battRemHours = coulombMeter.getRemainingHours(inaBatteryOk);
      sharedState.psramActive  = psramPhFilter.isUsingPsram();
      xSemaphoreGive(stateMutex);
    }

    feedHardwareWatchdog();
    unsigned long elapsedMs = millis() - nowMs;
    uint32_t      sleepMs   = (elapsedMs < CORE0_SAMPLE_INTERVAL_MS)
                                ? (uint32_t)(CORE0_SAMPLE_INTERVAL_MS - elapsedMs)
                                : 10U;
    vTaskDelay(pdMS_TO_TICKS(sleepMs));
  }
}

// ============================================================================
// 7. SINKRONISASI KONFIGURASI CLOUD & MANAJEMEN WIRELESS OTA (LAN + HTTPS)
// ============================================================================
void syncRemoteDeviceConfig() {
  if (WiFi.status() != WL_CONNECTED) {
    return;
  }

  WiFiClientSecure cfgClient;
  HTTPClient http;
  String     cfgUrl = String(BASE_API_URL) + "/api/v1/device/config?device_id=" + DEVICE_ID;
  http.setTimeout(5000);
  cfgClient.setCACert(SOIL_ROOTS);
  if (deviceToken.isEmpty() || !http.begin(cfgClient,cfgUrl)) {
    return;
  }

  http.addHeader("X-API-Key",API_KEY);
  int code = http.GET();
  if (code == 200) {
    String body    = http.getString();
    float  qMin    = extractJsonNumber(body, "modem_quota_min_mb", modemQuotaMinMb);
    float  cMin    = extractJsonNumber(body, "modem_credit_min_rp", modemCreditMinRp);
    float  sendSec = extractJsonNumber(body, "send_interval_sec", sendIntervalMs / 1000.0f);
    readMs=(uint32_t)(constrain(extractJsonNumber(body,"read_interval_sec",2),1.0f,86400.0f)*1000);
    float  bLow    = extractJsonNumber(body, "battery_low_alarm", batteryLowAlarmV);
    float  mMin    = extractJsonNumber(body, "moisture_min_alarm", moistureMinAlarmPct);
    float  rawDry  = extractJsonNumber(body, "dms_raw_dry", (float)capMoistureSensor.getRawDry());
    float  rawWet  = extractJsonNumber(body, "dms_raw_wet", (float)capMoistureSensor.getRawWet());

    if (qMin >= 0)                       modemQuotaMinMb     = qMin;
    if (cMin >= 0)                      modemCreditMinRp    = cMin;
    if (sendSec >= 1)                   sendIntervalMs      = (unsigned long)(sendSec * 1000.0f);
    if (bLow >= 3.0f && bLow <= 4.1f)  batteryLowAlarmV    = bLow;
    if (mMin >= 5.0f && mMin <= 95.0f)  moistureMinAlarmPct = mMin;

    int dryInt = (int)lroundf(rawDry);
    int wetInt = (int)lroundf(rawWet);
    if (dryInt >= 200 && dryInt <= 4090 && wetInt >= 50 && wetInt <= 4000 && dryInt != wetInt) {
      if (driverMutex && xSemaphoreTake(driverMutex, pdMS_TO_TICKS(50)) == pdTRUE) {
        capMoistureSensor.setCalibrationBounds(dryInt, wetInt);
        xSemaphoreGive(driverMutex);
      }
    }

    if (body.indexOf("\"buzzer_enabled\":false") >= 0) {
      buzzerEnabled = false;
    } else if (body.indexOf("\"buzzer_enabled\":true") >= 0) {
      buzzerEnabled = true;
    }

    Serial.printf(
      "[CONFIG SYNC] KuotaMin: %.0f MB | PulsaMin: Rp %.0f | BattLow: %.2fV | Buzzer: %s\n",
      modemQuotaMinMb, modemCreditMinRp, batteryLowAlarmV,
      buzzerEnabled ? "ON" : "OFF"
    );
  }
  http.end();
}

void initArduinoOtaIfNeeded() {
  if (arduinoOtaStarted || WiFi.status() != WL_CONNECTED) {
    return;
  }

  ArduinoOTA.setPassword(portalPassword.c_str());
  ArduinoOTA.setHostname(OTA_HOSTNAME);
  ArduinoOTA.onStart([]() {
    Serial.println("[ARDUINO OTA] Memulai penerimaan firmware via WiFi LAN...");
    suspendCurrentTaskWatchdog();
    WiFi.setSleep(false);
  });
  ArduinoOTA.onEnd([]() {
    Serial.println("\n[ARDUINO OTA] Selesai! Merestart ESP32-S3...");
  });
  ArduinoOTA.onError([](ota_error_t error) {
    Serial.printf("[ARDUINO OTA] Error [%u]\n", error);
    registerCurrentTaskWatchdog();
  });

  ArduinoOTA.begin();
  arduinoOtaStarted = true;
  Serial.printf(
    "[ARDUINO OTA] Aktif di %s (%s.local:3232)\n",
    WiFi.localIP().toString().c_str(),
    OTA_HOSTNAME
  );
}

void resumeCore0AfterOtaAbort() {
  if (core0TaskHandle != nullptr) {
    vTaskResume(core0TaskHandle);
    esp_task_wdt_add(core0TaskHandle);
  }
  registerCurrentTaskWatchdog();
}

void performCloudHttpsOta(const String& url) {
  Serial.println("[CLOUD OTA] Mengunduh firmware baru dari: " + url);
  setCpuFrequencyMhz(CPU_FREQ_REALTIME_MHZ);
  WiFi.setSleep(false);

  for (int i = 0; i < 2; i++) {
    digitalWrite(PIN_ACTIVE_BUZZER, HIGH);
    delay(90);
    digitalWrite(PIN_ACTIVE_BUZZER, LOW);
    delay(90);
  }

  suspendCurrentTaskWatchdog();
  if (core0TaskHandle != nullptr) {
    esp_task_wdt_delete(core0TaskHandle);
    vTaskSuspend(core0TaskHandle);
  }

  WiFiClientSecure secureClient;
  secureClient.setCACert(SOIL_ROOTS);

  HTTPClient otaHttp;
  otaHttp.setFollowRedirects(HTTPC_DISABLE_FOLLOW_REDIRECTS);
  otaHttp.setTimeout(60000);

  bool begun = url.startsWith("https://") && otaHttp.begin(secureClient,url);

  if (!begun) {
    Serial.println("[CLOUD OTA] Gagal inisialisasi koneksi HTTP/HTTPS.");
    resumeCore0AfterOtaAbort();
    return;
  }

  int httpCode = otaHttp.GET();
  if (httpCode != HTTP_CODE_OK) {
    Serial.printf("[CLOUD OTA] Gagal mengunduh firmware, HTTP status: %d\n", httpCode);
    otaHttp.end();
    resumeCore0AfterOtaAbort();
    return;
  }

  int contentLength = otaHttp.getSize();
  Serial.printf("[CLOUD OTA] Ukuran file firmware: %d bytes\n", contentLength);

  if (contentLength<=256 || !signedOta.begin(contentLength)) {
    Serial.printf("[CLOUD OTA] Partisi OTA tidak cukup: %s\n", Update.errorString());
    otaHttp.end();
    resumeCore0AfterOtaAbort();
    return;
  }

  WiFiClient* stream  = otaHttp.getStreamPtr();
  size_t written=0;
  uint8_t buf[1024];
  while(written<(size_t)contentLength){
    size_t got=stream->readBytes(buf,std::min(sizeof(buf),size_t(contentLength)-written));
    if(!got || !signedOta.write(buf,got)) break;
    written+=got;
  }
  if(written!=(size_t)contentLength)signedOta.abort();
  Serial.printf("[CLOUD OTA] Tertulis %u bytes ke partisi OTA.\n", (unsigned)written);

  if (signedOta.finish()) {
    acknowledgeCommand();
    Serial.println("[CLOUD OTA] SUKSES! Firmware baru terverifikasi, merestart ESP32-S3...");
    otaHttp.end();
    digitalWrite(PIN_ACTIVE_BUZZER, HIGH);
    delay(400);
    digitalWrite(PIN_ACTIVE_BUZZER, LOW);
    delay(300);
    ESP.restart();
  } else {
    Serial.printf("[CLOUD OTA] Gagal verifikasi OTA: %s\n", Update.errorString());
    otaHttp.end();
    resumeCore0AfterOtaAbort();
  }
}

// ============================================================================
// 8. INISIALISASI UTAMA SISTEM (ARDUINO SETUP — CORE 1)
// ============================================================================
void setup() {
  Serial.begin(SERIAL_BAUD_RATE);
  provision();
  setCpuFrequencyMhz(CPU_FREQ_REALTIME_MHZ);
  analogReadResolution(ADC_RESOLUTION_BITS);
  analogSetAttenuation(ADC_11db);

  // Matikan LED RGB onboard ESP32-S3 DevKitC-1 (menghemat arus & mencegah silau)
  neopixelWrite(PIN_ONBOARD_RGB_MAIN, 0, 0, 0);
  neopixelWrite(PIN_ONBOARD_RGB_ALT, 0, 0, 0);

  // Aktifkan proteksi Hardware Watchdog
  initHardwareWatchdog(WDT_TIMEOUT_SEC);

  pinMode(PIN_ACTIVE_BUZZER, OUTPUT);
  digitalWrite(PIN_ACTIVE_BUZZER, LOW);

  stateMutex  = xSemaphoreCreateMutex();
  driverMutex = xSemaphoreCreateMutex();

  // Alokasikan seluruh ring buffer filter sinyal ke 8MB OPI PSRAM
  psramPhFilter.begin();
  psramPhRawFilter.begin();
  psramMoistFilter.begin();
  psramMoistRawFilter.begin();
  psramTempFilter.begin();
  psramHwTempFilter.begin();
  psramSolarVFilter.begin();
  psramSolarIFilter.begin();
  psramSolarPFilter.begin();
  psramBattVFilter.begin();
  psramBattIFilter.begin();
  psramBattPFilter.begin();
  psramEdgeAi.begin();

  Serial.printf(
    "[PSRAM] Total: %u KB | Free: %u KB | Edge AI Ring Buffer + Filter in OPI PSRAM: %s\n",
    ESP.getPsramSize() / 1024,
    ESP.getFreePsram() / 1024,
    psramPhFilter.isUsingPsram() ? "YES" : "NO"
  );

  // Inisialisasi pembaca kuota/pulsa Modem 4G LTE
  if (MODEM_SMS_MODE == MODEM_SMS_UART_AT) {
    ModemSerial.begin(SERIAL_BAUD_RATE, SERIAL_8N1, PIN_MODEM_RX, PIN_MODEM_TX);
  }
  modemReader.setWebPassword(identity.getString("modem",MODEM_WEB_PASSWORD));
  modemReader.begin();

  // Inisialisasi Dual Hardware I2C Bus untuk 2x Sensor Energi DC INA226
  Wire.begin(PIN_SOLAR_SDA, PIN_SOLAR_SCL);
  Wire1.begin(PIN_BATT_SDA, PIN_BATT_SCL);

  inaSolarOk = inaSolar.init();
  if (inaSolarOk) {
    inaSolar.setResistorRange(SOLAR_SHUNT_OHMS, SOLAR_CURRENT_RANGE_A);
    Serial.println("[INA226 #1] Panel Surya (I2C0 GPIO 8/9, 0x40) OK");
  } else {
    Serial.println("[INA226 #1] Panel Surya (I2C0 GPIO 8/9, 0x40) TIDAK TERDETEKSI");
  }

  inaBatteryOk = inaBattery.init();
  if (inaBatteryOk) {
    inaBattery.setResistorRange(BATT_SHUNT_OHMS, BATT_CURRENT_RANGE_A);
    Serial.println("[INA226 #2] Baterai (I2C1 GPIO 10/11, 0x40) OK");
  } else {
    Serial.println("[INA226 #2] Baterai (I2C1 GPIO 10/11, 0x40) TIDAK TERDETEKSI");
  }

  // Inisialisasi Sensor Tanah, Offline Logger LittleFS, & Coulomb Meter NVS
  ds18b20.begin();
  ds18b20.setWaitForConversion(false);
  ds18b20.requestTemperatures();
  phSensor.begin();
  capMoistureSensor.begin();
  offlineLogger.begin();
  coulombMeter.begin(BATT_NOMINAL_CAPACITY_WH);

  // Mulai Portal Web Lokal + Koneksi WiFi NVS (tanpa WiFi sleep untuk respons real-time)
  localPortal.begin(MODEM_AP_SSID, MODEM_AP_PASS, onPortalCalibrationChanged, PIN_BOOT_BUTTON);
  WiFi.setSleep(false);

  // Luncurkan dedicated sensor & energy task di Core 0
  xTaskCreatePinnedToCore(
    sensorCore0Task,
    "SensorCore0",
    CORE0_TASK_STACK_BYTES,
    nullptr,
    CORE0_TASK_PRIORITY,
    &core0TaskHandle,
    0
  );
}

// ============================================================================
// 9. LOOP UTAMA JARINGAN, PORTAL LOKAL, & TELEMETRI CLOUD (CORE 1)
// ============================================================================
void loop() {
  feedHardwareWatchdog();

  // Ambil snapshot terbaru dari Core 0 secara thread-safe
  SharedSensorState snap;
  if (xSemaphoreTake(stateMutex, pdMS_TO_TICKS(50)) == pdTRUE) {
    snap = sharedState;
    xSemaphoreGive(stateMutex);
  }

  // Perbarui tampilan live pada Web Portal Lokal (akses HP tanpa internet)
  PortalLiveTelemetry portalSnap;
  portalSnap.soilPh         = snap.ph.phValue;
  portalSnap.soilMoisture   = snap.cap.connected ? snap.cap.moisturePercent : NAN;
  portalSnap.soilTempC      = snap.temp.temperatureC;
  portalSnap.hwTempC        = snap.hwTempC;
  portalSnap.solarV         = snap.solarV;
  portalSnap.solarP         = snap.solarP;
  portalSnap.solarWh        = snap.solarWh;
  portalSnap.battV          = snap.battV;
  portalSnap.battP          = snap.battP;
  portalSnap.battWh         = snap.battWh;
  portalSnap.battRemHours   = snap.battRemHours;
  portalSnap.powerSave      = powerSaving;
  portalSnap.psramActive    = snap.psramActive;
  portalSnap.pendingOffline = offlineLogger.countPending();

  localPortal.updateLiveSnapshot(portalSnap);
  localPortal.handle();

  // Layani ArduinoOTA via jaringan lokal WiFi
  if (WiFi.status() == WL_CONNECTED) {
    initArduinoOtaIfNeeded();
    ArduinoOTA.handle();
  }

  // Sinkronisasi waktu UTC NTP satu kali saat koneksi internet tersedia
  if (!ntpSynced && WiFi.status() == WL_CONNECTED) {
    configTime(0, 0, "pool.ntp.org", "time.nist.gov");
    if (time(nullptr) > 1700000000) {
      ntpSynced = true;
      Serial.println("[NTP] Waktu UTC tersinkronisasi untuk Offline Logger.");
    }
  }

  // Fasilitas injeksi uji SMS manual melalui Serial Monitor
  if (Serial.available()) {
    String testSms = Serial.readStringUntil('\n');
    testSms.trim();
    if(testSms.startsWith("MODEM_PASSWORD ") || testSms.startsWith("PROVISION ") || testSms=="PORTAL_PASSWORD" || testSms=="FORMAT_EMPTY_FS") serialSetup(testSms);
    else if (testSms.length() > 5) {
      modemReader.parseOperatorSms(testSms);
    }
  }

  // Sinkronisasi cepat konfigurasi & kalibrasi Cloud tiap 15 detik
  if (WiFi.status() == WL_CONNECTED &&
      (millis() - lastConfigSyncMs >= CONFIG_SYNC_MS || lastConfigSyncMs == 0)) {
    lastConfigSyncMs = millis();
    syncRemoteDeviceConfig();
  }

  // Polling berkala SMS kuota/pulsa Modem 4G
  if (WiFi.status() == WL_CONNECTED &&
      (millis() - lastSmsPollMs >= SMS_POLL_MS || lastSmsPollMs == 0)) {
    lastSmsPollMs = millis();
    modemReader.pollModemSms();
  }

  // Pengiriman paket telemetri real-time ke Cloud / Offline Logger
  bool readyForFirstSend = (!firstTelemetrySent &&
                            WiFi.status() == WL_CONNECTED &&
                            millis() > FIRST_TELEMETRY_DELAY_MS);
  bool periodicReady = (millis() > FIRST_TELEMETRY_DELAY_MS) &&
                       (millis() - lastSendMs >= sendIntervalMs);

  if (readyForFirstSend || periodicReady) {
    firstTelemetrySent = true;
    lastSendMs         = millis();

    float       moisturePct = snap.cap.connected ? snap.cap.moisturePercent : NAN;
    int         rawMoisture = snap.cap.connected ? snap.cap.rawValue : 0;
    const char* moistStatus = snap.cap.status;

    float quotaMb  = modemReader.getQuotaMb();
    float creditRp = modemReader.getCreditRp();
    bool  lowQuotaOrCredit =
      (!isnan(quotaMb)  && quotaMb  < modemQuotaMinMb) ||
      (!isnan(creditRp) && creditRp < modemCreditMinRp);

    updateActiveBuzzer(lowQuotaOrCredit);

    String isoTs   = getIsoTimestampOrEmpty();
    int    rssiVal = (WiFi.status() == WL_CONNECTED) ? WiFi.RSSI() : -99;

    // Rakit payload JSON telemetri (null apabila sensor tidak terhubung / NAN)
    if(deviceIdentity.isEmpty()){delay(5);return;}
    String payload = "{\"boot_id\":\""+bootId+"\",";
    payload += "\"sample_id\":\""+bootId+"-"+String((unsigned long long)esp_timer_get_time())+"\",";
    payload += "\"ph_local_offset\":"+String(phSensor.getCalibrationOffset(),3)+",";
    if(lastAck.length())payload += "\"command_ack\":\""+lastAck+"\",";
    payload += "\"device_id\":\"" + String(DEVICE_ID) + "\",";
    payload += "\"firmware_version\":\"" + String(FIRMWARE_VERSION) + "\",";
    if (isoTs.length() > 0) {
      payload += "\"timestamp\":\"" + isoTs + "\",";
    }
    payload += "\"soil_ph\":"                 + (isnan(snap.ph.phValue)       ? "null" : String(snap.ph.phValue, 2))        + ",";
    payload += "\"soil_ph_raw\":"             + (snap.ph.connected            ? String(snap.ph.rawValue) : "null")          + ",";
    payload += "\"soil_moisture\":"           + (isnan(moisturePct)           ? "null" : String(moisturePct, 1))            + ",";
    payload += "\"soil_dms_raw\":"            + (snap.cap.connected           ? String(rawMoisture) : "null")               + ",";
    payload += "\"soil_temperature\":"        + (isnan(snap.temp.temperatureC)? "null" : String(snap.temp.temperatureC, 1)) + ",";
    payload += "\"hardware_temperature\":"    + (isnan(snap.hwTempC)          ? "null" : String(snap.hwTempC, 1))           + ",";
    payload += "\"solar_voltage\":"           + (isnan(snap.solarV)           ? "null" : String(snap.solarV, 2))            + ",";
    payload += "\"solar_current\":"           + (isnan(snap.solarI)           ? "null" : String(snap.solarI, 3))            + ",";
    payload += "\"solar_power\":"             + (isnan(snap.solarP)           ? "null" : String(snap.solarP, 2))            + ",";
    payload += "\"solar_energy_wh\":"         + (isnan(snap.solarWh)          ? "null" : String(snap.solarWh, 2))           + ",";
    payload += "\"battery_profile\":\"1S6P\",";
    payload += "\"battery_voltage\":"         + (isnan(snap.battV)            ? "null" : String(snap.battV, 2))             + ",";
    payload += "\"battery_current\":"         + (isnan(snap.battI)            ? "null" : String(snap.battI, 3))             + ",";
    payload += "\"battery_power\":"           + (isnan(snap.battP)            ? "null" : String(snap.battP, 2))             + ",";
    payload += "\"battery_energy_wh\":"       + (isnan(snap.battWh)           ? "null" : String(snap.battWh, 2))            + ",";
    payload += "\"battery_remaining_hours\":" + (isnan(snap.battRemHours)     ? "null" : String(snap.battRemHours, 1))      + ",";
    payload += "\"power_save_mode\":"+String(powerSaving?"true":"false")+",";
    payload += "\"signal_rssi\":"             + String(rssiVal)                                                             + ",";
    payload += "\"modem_quota_mb\":"               + (isnan(quotaMb)                            ? "null" : String(quotaMb, 0))                            + ",";
    payload += "\"modem_credit_rp\":"              + (isnan(creditRp)                           ? "null" : String(creditRp, 0))                           + ",";
    payload += "\"buzzer_active\":"                + String(buzzerActive ? "true" : "false")                                                              + ",";
    payload += "\"edge_moisture_slope_per_hr\":"   + (isnan(snap.edgeAi.moistureSlopePerHr)     ? "null" : String(snap.edgeAi.moistureSlopePerHr, 2))     + ",";
    payload += "\"edge_hours_to_dryout\":"         + (isnan(snap.edgeAi.hoursToDryout)          ? "null" : String(snap.edgeAi.hoursToDryout, 1))          + ",";
    payload += "\"edge_anomaly_status\":\""        + String(snap.edgeAi.anomalyStatus)                                                                    + "\",";
    payload += "\"edge_noise_rms_adc\":"           + (isnan(snap.edgeAi.noiseRmsAdc)            ? "null" : String(snap.edgeAi.noiseRmsAdc, 2))            + ",";
    payload += "\"psram_used_kb\":"                + String(snap.edgeAi.psramUsedKb)                                                                      + ",";
    payload += "\"psram_buffer_samples\":"         + String(snap.edgeAi.bufferedSamples)                                                                  + ",";
    payload += "\"uptime_seconds\":"               + String((unsigned long long)(esp_timer_get_time()/1000000))                                                                              + ",";
    payload += "\"sensor_status\":{";
    payload += "\"ph\":\""          + String(snap.ph.status)   + "\",";
    payload += "\"dms\":\""         + String(moistStatus)      + "\",";
    payload += "\"temperature\":\"" + String(snap.temp.status) + "\"";
    payload += "}}";

    Serial.println("[TELEMETRY PAYLOAD] " + payload);

    if (!deviceToken.isEmpty() && WiFi.status() == WL_CONNECTED) {
      String endpoint = String(BASE_API_URL) + "/api/v1/telemetry";

      WiFiClientSecure transport;
      HTTPClient http;
      http.setTimeout(3500);
      transport.setCACert(SOIL_ROOTS);
      http.begin(transport,endpoint);
      http.addHeader("Content-Type", "application/json");
      http.addHeader("X-API-Key", API_KEY);

      int    code = http.POST(payload);
      String resp = http.getString();
      Serial.printf("[HTTP POST] Status code: %d\n", code);

      if (code >= 200 && code < 300) {
        cJSON* root=cJSON_Parse(resp.c_str());
        if(root){
          const char* cmd=cJSON_GetStringValue(cJSON_GetObjectItem(root,"remote_command"));
          const char* id=cJSON_GetStringValue(cJSON_GetObjectItem(root,"command_id"));
          String action=cmd?cmd:""; runningCommand=id?id:"";
          bool ring=cJSON_IsTrue(cJSON_GetObjectItem(root,"buzzer_command"));
          bool save=cJSON_IsTrue(cJSON_GetObjectItem(root,"force_power_save"));
          cJSON_Delete(root);
          if(save!=powerSaving && setCpuFrequencyMhz(save?80:240)){
            powerSaving=save; WiFi.setSleep(save);
          }
          if(runningCommand.length()==36 && lastAck!=runningCommand){
            if(action=="ota_update"||action.startsWith("ota_update:")){
              String url=action=="ota_update"?String(BASE_API_URL)+"/firmware/esp32s3-1s6p.bin":action.substring(11);
              http.end(); transport.stop(); performCloudHttpsOta(url); return;
            }else if(action=="ring_buzzer"){ringBuzzerForced();acknowledgeCommand();}
            else if(action=="reset_energy"){coulombMeter.resetCounters();acknowledgeCommand();}
            else if(action=="reboot_mcu"){acknowledgeCommand();http.end();delay(250);ESP.restart();}
          }else if(ring && action.isEmpty() && !buzzerActive) updateActiveBuzzer(true);
        }
        http.end();

        // Sinkronkan antrean offline SETELAH paket live selesai agar remote_command tidak pernah terlewat
        feedHardwareWatchdog();
        transport.stop();
        offlineLogger.flushBatch(endpoint, API_KEY, OFFLINE_SYNC_BATCH_SIZE,bootId);
      } else {
        http.end();
        if(!offlineLogger.enqueue(payload)) Serial.println("Antrean tidak siap atau penuh");
      }
    } else {
      {
        Serial.println("[MODEM 4G] Koneksi terputus! Menyimpan ke Offline Logger Flash...");
        if(!offlineLogger.enqueue(payload)) Serial.println("Antrean tidak siap atau penuh");
      }
    }
  }

  delay(5);
}
