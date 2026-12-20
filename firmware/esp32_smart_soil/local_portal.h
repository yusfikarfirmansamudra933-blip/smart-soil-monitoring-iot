#pragma once
#ifndef SMART_SOIL_LOCAL_PORTAL_H
#define SMART_SOIL_LOCAL_PORTAL_H

#include <Arduino.h>
#include <ArduinoOTA.h>
#include <DNSServer.h>
#include <ESPmDNS.h>
#include <Preferences.h>
#include <Update.h>
#include <WebServer.h>
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <esp_task_wdt.h>

/**
 * ============================================================================
 * MODULE       : local_portal.h
 * PROJECT      : Smart Soil Monitoring IoT — ESP32-S3 N16R8 Modular Firmware
 * DESCRIPTION  : Portal Web Lokal Captive Portal (SoftAP + mDNS), Konfigurasi
 *                WiFi/Modem 4G Tanpa Laptop (NVS), Kalibrasi Sensor Cepat,
 *                dan Wireless Multipart Firmware OTA via Browser HP/Laptop.
 *
 * HARDWARE DEPENDENCIES & INTERFACES:
 * - BOOT Button : GPIO 0 (Active LOW, tahan >= 2 detik untuk membuka SoftAP)
 * - SoftAP      : SSID "SmartSoil-Setup" -> http://192.168.4.1 (DNS Captive)
 * - mDNS        : http://smartsoil.local (ketika tersambung ke WiFi/Modem 4G)
 * - NVS Storage : Namespace "soil_cfg" (ssid, pass, ph_off, cap_dry, cap_wet)
 * ============================================================================
 */

// ============================================================================
// 1. STRUKTUR TELEMETRI LIVE & TIPE CALLBACK KALIBRASI
// ============================================================================
struct PortalLiveTelemetry {
  float  soilPh        = NAN;
  float  soilMoisture  = NAN;
  float  soilTempC     = NAN;
  float  hwTempC       = NAN;
  float  solarV        = NAN;
  float  solarP        = NAN;
  float  solarWh       = NAN;
  float  battV         = NAN;
  float  battP         = NAN;
  float  battWh        = NAN;
  float  battRemHours  = NAN;
  bool   powerSave     = false;
  bool   psramActive   = false;
  size_t pendingOffline = 0;
};

typedef void (*CalibrationUpdateCallback)(float phOffset, int capDry, int capWet);

// ============================================================================
// 2. TEMPLATE HTML/CSS/JS PORTAL LOKAL (RAW STRING LITERAL TERINDENTASI)
// ============================================================================
static const char PORTAL_INDEX_HTML[] PROGMEM = R"rawliteral(
<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Smart Soil ESP32-S3 Portal &amp; OTA</title>
  <style>
    body {
      font-family: system-ui, -apple-system, sans-serif;
      background: #0f172a;
      color: #f8fafc;
      margin: 0;
      padding: 16px;
    }
    .wrap {
      max-width: 520px;
      margin: 0 auto;
      display: flex;
      flex-direction: column;
      gap: 14px;
    }
    .card {
      background: #1e293b;
      border: 1px solid #334155;
      border-radius: 14px;
      padding: 16px;
    }
    h1 {
      font-size: 18px;
      margin: 0 0 4px;
      color: #34d399;
    }
    h2 {
      font-size: 14px;
      margin: 0 0 10px;
      color: #94a3b8;
    }
    .grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 8px;
    }
    .box {
      background: #0f172a;
      border-radius: 10px;
      padding: 10px;
    }
    .lbl {
      font-size: 11px;
      color: #94a3b8;
      display: block;
    }
    .val {
      font-size: 16px;
      font-weight: 700;
    }
    label {
      font-size: 12px;
      color: #cbd5e1;
      display: block;
      margin: 8px 0 4px;
    }
    input {
      width: 100%;
      box-sizing: border-box;
      padding: 9px 10px;
      border-radius: 8px;
      border: 1px solid #475569;
      background: #0f172a;
      color: #ffffff;
    }
    button {
      margin-top: 12px;
      width: 100%;
      padding: 10px;
      border: 0;
      border-radius: 10px;
      background: #10b981;
      color: #ffffff;
      font-weight: 700;
      cursor: pointer;
    }
    .btn-ota {
      background: #6366f1;
    }
    .sub {
      font-size: 11px;
      color: #64748b;
    }
    .sub-note {
      margin: 0 0 8px;
    }
  </style>
</head>
<body>
  <div class="wrap">
    <div class="card">
      <h1>Smart Soil ESP32-S3 N16R8 (Wireless OTA)</h1>
      <div class="sub">
        WiFi: <b>{{WIFI_STATUS}}</b>
        &bull; PSRAM Free: <b>{{PSRAM_FREE_KB}} KB</b>
        &bull; CPU: <b>Real-Time 240MHz</b>
      </div>
    </div>

    <div class="card">
      <h2>Pembacaan Sensor Real-Time (Dual-Core PSRAM Filter)</h2>
      <div class="grid">
        <div class="box">
          <span class="lbl">Soil pH</span>
          <span class="val" id="ph">{{SOIL_PH}}</span>
        </div>
        <div class="box">
          <span class="lbl">Soil Moisture</span>
          <span class="val" id="moist">{{SOIL_MOIST}}</span>
        </div>
        <div class="box">
          <span class="lbl">Soil Temp</span>
          <span class="val" id="stemp">{{SOIL_TEMP}}</span>
        </div>
        <div class="box">
          <span class="lbl">Suhu Hardware</span>
          <span class="val" id="htemp">{{HW_TEMP}}</span>
        </div>
        <div class="box">
          <span class="lbl">Baterai 1S6P (12 Ah)</span>
          <span class="val" id="batt">{{BATT_V}}</span>
        </div>
        <div class="box">
          <span class="lbl">Sisa Waktu</span>
          <span class="val" id="rem">{{BATT_REM}}</span>
        </div>
        <div class="box">
          <span class="lbl">Panen Surya</span>
          <span class="val" id="swh">{{SOLAR_WH}}</span>
        </div>
        <div class="box">
          <span class="lbl">Antrean Offline</span>
          <span class="val" id="q">{{OFFLINE_QUEUE}}</span>
        </div>
      </div>
    </div>

    <div class="card">
      <h2>Wireless OTA Firmware Update (Tanpa Kabel USB)</h2>
      <p class="sub sub-note">
        Pilih file <b>firmware.bin</b> dari HP/Laptop untuk meng-upgrade ESP32-S3 lewat WiFi.
      </p>
      <form method="POST" action="/update" enctype="multipart/form-data">
        <input type="file" name="firmware" accept=".bin" required>
        <button type="submit" class="btn-ota">Upload &amp; Flash Firmware OTA</button>
      </form>
    </div>

    <div class="card">
      <h2>Ganti WiFi / Hotspot Modem 4G (Tanpa Laptop)</h2>
      <form method="POST" action="/save-wifi">
        <label>Nama WiFi (SSID 2.4 GHz)</label>
        <input name="ssid" value="{{WIFI_SSID}}" required>
        <label>Password WiFi</label>
        <input name="pass" type="password" value="{{WIFI_PASS}}">
        <button type="submit">Simpan &amp; Sambungkan WiFi</button>
      </form>
    </div>

    <div class="card">
      <h2>Kalibrasi Sensor Cepat</h2>
      <form method="POST" action="/save-cal">
        <label>Offset Kalibrasi pH</label>
        <input name="ph_off" type="number" step="0.01" value="{{PH_OFFSET}}">
        <label>ADC Kering (Capacitive Moisture)</label>
        <input name="dry" type="number" value="{{CAP_DRY}}">
        <label>ADC Basah (Capacitive Moisture)</label>
        <input name="wet" type="number" value="{{CAP_WET}}">
        <button type="submit">Simpan Kalibrasi ke NVS</button>
      </form>
    </div>
  </div>

  <script>
    setInterval(() => {
      fetch('/api/live')
        .then((r) => r.json())
        .then((d) => {
          document.getElementById('ph').textContent = d.ph || 'Not Connected';
          document.getElementById('moist').textContent = d.moist || 'Not Connected';
          document.getElementById('stemp').textContent = d.stemp || 'Not Connected';
          document.getElementById('htemp').textContent = d.htemp || '-';
          document.getElementById('batt').textContent = d.batt || 'Not Available';
          document.getElementById('rem').textContent = d.rem || 'Not Available';
          document.getElementById('swh').textContent = d.swh || 'Not Available';
          document.getElementById('q').textContent = d.q + ' data';
        })
        .catch(() => {});
    }, 3000);
  </script>
</body>
</html>
)rawliteral";

static const char PORTAL_OTA_SUCCESS_HTML[] PROGMEM = R"rawliteral(
<!DOCTYPE html>
<html lang="id">
<body style="background:#0f172a;color:#34d399;font-family:sans-serif;padding:24px">
  <h2>OTA Update Berhasil!</h2>
  <p>ESP32-S3 sedang merestart dengan firmware baru...</p>
</body>
</html>
)rawliteral";

static const char PORTAL_OTA_FAIL_HTML[] PROGMEM = R"rawliteral(
<!DOCTYPE html>
<html lang="id">
<body style="background:#0f172a;color:#fb7185;font-family:sans-serif;padding:24px">
  <h2>OTA Gagal!</h2>
  <p>Pastikan file firmware.bin valid untuk ESP32-S3.</p>
  <a href="/" style="color:#ffffff">Kembali</a>
</body>
</html>
)rawliteral";

static const char PORTAL_WIFI_SAVED_HTML[] PROGMEM = R"rawliteral(
<!DOCTYPE html>
<html lang="id">
<body style="background:#0f172a;color:#34d399;font-family:sans-serif;padding:24px">
  <h3>WiFi Disimpan!</h3>
  <p>
    Menyambungkan ke <b>{{WIFI_SSID}}</b>...<br>
    <a href="/" style="color:#ffffff">Kembali</a>
  </p>
</body>
</html>
)rawliteral";

// ============================================================================
// 3. KELAS MANAJER PORTAL KONFIGURASI LOKAL & WIRELESS OTA
// ============================================================================
class LocalConfigPortal {
private:
  WebServer   _server{80};
  DNSServer   _dns;
  Preferences _prefs;

  String _ssid;
  String _pass;
  bool uploadOK=false;
  bool authorized(){
    return _server.authenticate("admin",portalPassword.c_str());
  }
  float  _phOffset = 0.0f;
  int    _capDry   = 2950;
  int    _capWet   = 1250;

  uint8_t       _bootPin            = 0;
  volatile bool _apTriggerRequested = false;
  unsigned long _bootPressStartMs   = 0;
  bool          _bootHeldHandled    = false;

  bool          _apActive                = false;
  bool          _mdnsStarted             = false;
  unsigned long _apStartedMs             = 0;
  unsigned long _wifiDisconnectedSinceMs = 0;

  PortalLiveTelemetry       _live;
  CalibrationUpdateCallback _onCalUpdate = nullptr;

  const char* _apSsid = "SmartSoil-Setup";

  // --------------------------------------------------------------------------
  // Utilitas Pemformatan Tampilan & Sanitasi Atribut HTML
  // --------------------------------------------------------------------------
  static String fmtFloatOrNa(
    float v,
    int dec,
    const char* unit,
    const char* fallback = "Not Connected"
  ) {
    if (isnan(v)) {
      return String(fallback);
    }
    return String(v, dec) + " " + unit;
  }

  static String escapeHtmlAttr(const String& raw) {
    String out = raw;
    out.replace("&", "&amp;");
    out.replace("\"", "&quot;");
    out.replace("<", "&lt;");
    out.replace(">", "&gt;");
    return out;
  }

  String renderIndexPage() const {
    String wifiStatus = (WiFi.status() == WL_CONNECTED)
      ? (WiFi.SSID() + " (" + String(WiFi.RSSI()) + " dBm)")
      : String("Terputus");

    String html(PORTAL_INDEX_HTML);
    html.replace("{{WIFI_STATUS}}",   escapeHtmlAttr(wifiStatus));
    html.replace("{{PSRAM_FREE_KB}}", String(ESP.getFreePsram() / 1024));
    html.replace("{{SOIL_PH}}",       fmtFloatOrNa(_live.soilPh, 2, "pH", "Not Connected"));
    html.replace("{{SOIL_MOIST}}",    fmtFloatOrNa(_live.soilMoisture, 1, "%", "Not Connected"));
    html.replace("{{SOIL_TEMP}}",     fmtFloatOrNa(_live.soilTempC, 1, "°C", "Not Connected"));
    html.replace("{{HW_TEMP}}",       fmtFloatOrNa(_live.hwTempC, 1, "°C", "-"));
    html.replace("{{BATT_V}}",        fmtFloatOrNa(_live.battV, 2, "V", "Not Available"));
    html.replace("{{BATT_REM}}",      fmtFloatOrNa(_live.battRemHours, 1, "Jam", "Not Available"));
    html.replace("{{SOLAR_WH}}",      fmtFloatOrNa(_live.solarWh, 2, "Wh", "Not Available"));
    html.replace("{{OFFLINE_QUEUE}}", String(_live.pendingOffline) + " data");
    html.replace("{{WIFI_SSID}}",     escapeHtmlAttr(_ssid));
    html.replace("{{WIFI_PASS}}",     "");
    html.replace("{{PH_OFFSET}}",     String(_phOffset, 2));
    html.replace("{{CAP_DRY}}",       String(_capDry));
    html.replace("{{CAP_WET}}",       String(_capWet));
    return html;
  }

  // --------------------------------------------------------------------------
  // Manajemen Siklus Hidup SoftAP Captive Portal
  // --------------------------------------------------------------------------
  void startSoftApPortal() {
    if (_apActive) {
      return;
    }

    bool staConnected = (WiFi.status() == WL_CONNECTED);
    int  channel      = (staConnected && WiFi.channel() >= 1 && WiFi.channel() <= 13)
                          ? WiFi.channel()
                          : 6;

    if (!staConnected) {
      // Hentikan pemindaian STA sementara agar radio 2.4GHz fokus memancarkan AP stabil
      WiFi.disconnect(false);
      delay(50);
    }

    WiFi.mode(WIFI_AP_STA);
    WiFi.setSleep(false);

    IPAddress apIp(192, 168, 4, 1);
    IPAddress netMsk(255, 255, 255, 0);
    WiFi.softAPConfig(apIp, apIp, netMsk);

    bool ok = WiFi.softAP(_apSsid, portalPassword.c_str(), channel, 0, 4);
    _dns.start(53, "*", apIp);

    _apActive    = true;
    _apStartedMs = millis();
    Serial.printf(
      "[LOCAL PORTAL] SoftAP '%s' (ch %d) %s! Buka http://192.168.4.1\n",
      _apSsid, channel, ok ? "AKTIF" : "GAGAL"
    );
  }

  void stopSoftApPortal() {
    if (!_apActive) {
      return;
    }

    _dns.stop();
    WiFi.softAPdisconnect(true);
    WiFi.mode(WIFI_STA);
    _apActive = false;
    Serial.println("[LOCAL PORTAL] SoftAP ditutup otomatis (WiFi utama sudah stabil).");
  }

  // --------------------------------------------------------------------------
  // Registrasi Endpoint HTTP Server Lokal
  // --------------------------------------------------------------------------
  void setupRoutes() {
    // Halaman Utama Dashboard Lokal & Konfigurasi
    _server.on("/", HTTP_GET, [this]() {
      if (!authorized()) { _server.requestAuthentication(DIGEST_AUTH); return; }
      _server.send(200, "text/html", renderIndexPage());
    });

    // Endpoint Multipart Browser Firmware OTA Update (/update)
    _server.on(
      "/update",
      HTTP_POST,
      [this]() {
      if (!authorized()) { _server.requestAuthentication(DIGEST_AUTH); return; }
        bool ok = uploadOK; uploadOK=false;
        _server.sendHeader("Connection", "close");
        _server.send(200, "text/html", ok ? PORTAL_OTA_SUCCESS_HTML : PORTAL_OTA_FAIL_HTML);
        delay(400);
        if (ok) {
          ESP.restart();
        } else {
          esp_task_wdt_add(NULL);
        }
      },
      [this]() {
        if (!authorized()) return;
        HTTPUpload& upload = _server.upload();
        if(upload.status==UPLOAD_FILE_ABORTED){signedOta.abort();uploadOK=false;esp_task_wdt_add(NULL);return;}
        if (upload.status == UPLOAD_FILE_START) {
          Serial.printf("[PORTAL OTA] Mulai menerima file: %s\n", upload.filename.c_str());
          esp_task_wdt_delete(NULL);
          WiFi.setSleep(false);
          uploadOK=false;
          if (!signedOta.begin(0)) {
            Update.printError(Serial);
          }
        } else if (upload.status == UPLOAD_FILE_WRITE) {
          if (!signedOta.write(upload.buf, upload.currentSize)) {
            Update.printError(Serial);
          }
        } else if (upload.status == UPLOAD_FILE_END) {
          uploadOK=signedOta.finish();
          if (uploadOK) {
            Serial.printf("[PORTAL OTA] Sukses menulis %u bytes! Siap reboot...\n", upload.totalSize);
          } else {
            Update.printError(Serial);
          }
        }
      }
    );

    // Endpoint JSON Data Sensor Real-Time (/api/live)
    _server.on("/api/live", HTTP_GET, [this]() {
      if (!authorized()) { _server.requestAuthentication(DIGEST_AUTH); return; }
      String j = "{";
      j += "\"ph\":"    + (isnan(_live.soilPh)       ? "null" : "\"" + String(_live.soilPh, 2)       + " pH\"")  + ",";
      j += "\"moist\":" + (isnan(_live.soilMoisture) ? "null" : "\"" + String(_live.soilMoisture, 1) + " %\"")   + ",";
      j += "\"stemp\":" + (isnan(_live.soilTempC)    ? "null" : "\"" + String(_live.soilTempC, 1)    + " °C\"")  + ",";
      j += "\"htemp\":" + (isnan(_live.hwTempC)      ? "null" : "\"" + String(_live.hwTempC, 1)      + " °C\"")  + ",";
      j += "\"batt\":"  + (isnan(_live.battV)        ? "null" : "\"" + String(_live.battV, 2)        + " V\"")   + ",";
      j += "\"rem\":"   + (isnan(_live.battRemHours) ? "null" : "\"" + String(_live.battRemHours, 1) + " Jam\"") + ",";
      j += "\"swh\":"   + (isnan(_live.solarWh)      ? "null" : "\"" + String(_live.solarWh, 2)      + " Wh\"")  + ",";
      j += "\"q\":"     + String(_live.pendingOffline) + "}";
      _server.send(200, "application/json", j);
    });

    // Endpoint Simpan Kredensial WiFi / Modem 4G ke NVS (/save-wifi)
    _server.on("/save-wifi", HTTP_POST, [this]() {
      if (!authorized()) { _server.requestAuthentication(DIGEST_AUTH); return; }
      String newSsid = _server.arg("ssid");
      String newPass = _server.arg("pass");
      newSsid.trim();

      if (newSsid.length() > 0) {
        _ssid = newSsid;
        if(newPass.length()) _pass = newPass;
        _prefs.putString("ssid", _ssid);
        _prefs.putString("pass", _pass);

        String respHtml(PORTAL_WIFI_SAVED_HTML);
        respHtml.replace("{{WIFI_SSID}}", escapeHtmlAttr(_ssid));
        _server.send(200, "text/html", respHtml);

        delay(400);
        WiFi.disconnect();
        WiFi.begin(_ssid.c_str(), _pass.c_str());
        _wifiDisconnectedSinceMs = millis();
      } else {
        _server.send(400, "text/plain", "SSID tidak boleh kosong");
      }
    });

    // Endpoint Simpan Parameter Kalibrasi Sensor ke NVS (/save-cal)
    _server.on("/save-cal", HTTP_POST, [this]() {
      if (!authorized()) { _server.requestAuthentication(DIGEST_AUTH); return; }
      _phOffset = _server.arg("ph_off").toFloat();
      _capDry   = _server.arg("dry").toInt();
      _capWet   = _server.arg("wet").toInt();

      _prefs.putFloat("ph_off", _phOffset);
      _prefs.putInt("cap_dry", _capDry);
      _prefs.putInt("cap_wet", _capWet);

      if (_onCalUpdate) {
        _onCalUpdate(_phOffset, _capDry, _capWet);
      }
      _server.sendHeader("Location", "/");
      _server.send(303);
    });

    // Redirect Captive Portal Otomatis untuk Android / iOS / Windows
    _server.onNotFound([this]() {
      if (!authorized()) { _server.requestAuthentication(DIGEST_AUTH); return; }
      String targetHost = _apActive ? String("192.168.4.1") : WiFi.localIP().toString();
      _server.sendHeader("Location", "http://" + targetHost + "/");
      _server.send(302, "text/plain", "");
    });
  }

public:
  void begin(
    const char* defaultSsid,
    const char* defaultPass,
    CalibrationUpdateCallback calCb,
    uint8_t bootButtonPin = 0
  ) {
    _bootPin     = bootButtonPin;
    _onCalUpdate = calCb;
    pinMode(_bootPin, INPUT_PULLUP);

    _prefs.begin("soil_cfg", false);
    _ssid     = _prefs.getString("ssid", defaultSsid);
    _pass     = _prefs.getString("pass", defaultPass);
    _phOffset = _prefs.getFloat("ph_off", 0.0f);
    _capDry   = _prefs.getInt("cap_dry", 2950);
    _capWet   = _prefs.getInt("cap_wet", 1250);

    if (_onCalUpdate) {
      _onCalUpdate(_phOffset, _capDry, _capWet);
    }

    WiFi.mode(WIFI_STA);
    WiFi.begin(_ssid.c_str(), _pass.c_str());
    _wifiDisconnectedSinceMs = millis();

    setupRoutes();
    _server.begin();
    Serial.printf(
      "[LOCAL PORTAL] Siap. Target WiFi NVS: '%s' (Tahan tombol BOOT 3 detik untuk buka WiFi Setup AP)\n",
      _ssid.c_str()
    );
  }

  bool isApActive() const {
    return _apActive;
  }

  // Dipanggil dari Core 0 setiap 100ms agar tombol BOOT selalu responsif walau Core 1 sibuk HTTP
  void pollBootButtonFast() {
    if (digitalRead(_bootPin) == LOW) {
      if (_bootPressStartMs == 0) {
        _bootPressStartMs = millis();
        _bootHeldHandled  = false;
      } else if (!_bootHeldHandled && (millis() - _bootPressStartMs >= 2000UL)) {
        _bootHeldHandled    = true;
        _apTriggerRequested = true;
      }
    } else {
      _bootPressStartMs = 0;
      _bootHeldHandled  = false;
    }
  }

  void updateLiveSnapshot(const PortalLiveTelemetry& snap) {
    _live = snap;
  }

  void handle() {
    if (_apTriggerRequested) {
      _apTriggerRequested = false;
      startSoftApPortal();
    }

    _server.handleClient();
    if (_apActive) {
      _dns.processNextRequest();
    }

    // Fallback pembacaan tombol BOOT pada Core 1
    pollBootButtonFast();

    // Aktifkan mDNS (http://smartsoil.local) saat WiFi tersambung
    if (WiFi.status() == WL_CONNECTED) {
      _wifiDisconnectedSinceMs = millis();
      if (!_mdnsStarted) {
        if (MDNS.begin("smartsoil")) {
          _mdnsStarted = true;
          Serial.printf(
            "[LOCAL PORTAL] Dashboard lokal aktif di http://smartsoil.local atau http://%s\n",
            WiFi.localIP().toString().c_str()
          );
        }
      }

      // Tutup SoftAP otomatis setelah 10 menit bila WiFi utama stabil & tidak ada klien di AP
      if (_apActive && WiFi.softAPgetStationNum() == 0 && (millis() - _apStartedMs >= 600000UL)) {
        stopSoftApPortal();
      }
    } else {
      // Apabila gagal tersambung ke WiFi selama 30 detik, otomatis buka SoftAP Setup
      if (!_apActive && (millis() - _wifiDisconnectedSinceMs >= 30000UL)) {
        startSoftApPortal();
      }
    }
  }
};

#endif // SMART_SOIL_LOCAL_PORTAL_H
