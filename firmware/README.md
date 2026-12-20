# Smart Soil Monitoring IoT — Dokumentasi Firmware ESP32-S3 N16R8

## Perangkat v4.1 dengan baterai 1S6P

Firmware v4.1.0-1s6p-esp32s3 memakai U4 R100 dan U5 R010 pada dua bus 0x40. Kisaran estimasi 3,20–4,20 V, alarm awal 3,60 V, kapasitas acuan 44,4 Wh. Arus negatif pada U5 menunjukkan pengisian. Pengukuran di luar rentang atau gagal melalui I²C ditandai tidak tersedia. Angka jam merupakan estimasi dari energi dan konsumsi rata-rata. Kalibrasi ulang setelah pengukuran fisik.

Gunakan profil ini hanya untuk PCB 1S6P. Terapkan migrasi battery_profiles sebelum mengaktifkan aplikasi baru. Simpan profil 1S6P di menu alarm saat memperbarui stasiun lama. Penanda battery_profile pada sampel firmware baru mencegah evaluasi live memakai ambang 3S. Data lama dan penghitung energi NVS tetap dipertahankan.

Pada PCB v4.1, GPIO19 dan GPIO20 tidak dirutekan ke konektor eksternal. USB native dan USB-UART pada DevKit tetap tersedia untuk pemrograman dan diagnostik. Pemetaan GPIO sensor dan kedua bus I²C tetap sama.

Kanal OTA lokal v4 adalah public/firmware/esp32s3-1s6p.bin. Jalankan pio run di direktori sketsa, lalu node scripts/firmware-release.cjs publish dari akar repositori dengan kunci proyek. Perintah itu hanya membuat berkas lokal. Perangkat lama tetap memakai esp32s3-latest.bin. Jangan memasang image R010 pada perangkat R100/3S.


Direktori ini berisi kode sumber **Modular Embedded Firmware (`v3.3.0-esp32s3-realtime`)** untuk mikrokontroler **ESP32-S3 N16R8** (Dual-Core Xtensa LX7 @ 240 MHz, **16 MB QIO Flash**, **8 MB OPI PSRAM**).

Firmware dirancang menggunakan arsitektur **Dual-Core FreeRTOS** agar akuisisi sinyal sensor analog/digital berjalan deterministik tanpa terhambat oleh proses komunikasi HTTP/HTTPS, Web Portal Lokal, maupun sinkronisasi antrean offline.

---

## 1. Struktur Modul Firmware (`firmware/esp32_smart_soil/`)

```text
firmware/
├── README.md                              # Dokumentasi arsitektur, pinout, & panduan kompilasi
└── esp32_smart_soil/
    ├── esp32_smart_soil.ino               # Orkestrator utama Dual-Core (Core 0 Sampling & Core 1 Cloud/OTA)
    ├── firmware_config.h                  # Konfigurasi terpusat: Pin GPIO, konstanta kalibrasi, API, & interval
    ├── sensor_drivers.h                   # Driver modular Sensor Tanah (pH ADC+DMS, Capacitive Moisture, DS18B20)
    ├── psram_filter_and_coulomb.h         # Filter Median-Kalman di 8MB PSRAM, Hardware WDT, & Coulomb Meter (Wh)
    ├── modem_quota_reader.h               # Pembaca & parser SMS sisa kuota/pulsa Modem 4G (ZTE/HiLink/UART AT)
    ├── local_portal.h                     # Captive Portal SoftAP, mDNS, NVS Config, & Browser Multipart OTA
    ├── offline_logger.h                   # Penyimpanan antrean JSONL di partisi LittleFS 3,375 MiB & Auto-Sync FIFO
    └── platformio.ini                     # Konfigurasi build, partisi memori N16R8, & dependensi PlatformIO
```

### Peran Setiap File Header & Modul

| File | Tanggung Jawab Utama |
| :--- | :--- |
| `esp32_smart_soil.ino` | Inisialisasi periferal, penjadwalan FreeRTOS (`SensorCore0` di Core 0 dan loop jaringan di Core 1), perakitan JSON telemetri, eksekusi *remote command* dari dashboard web, serta Cloud HTTPS OTA & ArduinoOTA. |
| `firmware_config.h` | Menyimpan seluruh pemetaan pin GPIO ESP32-S3 N16R8, identitas perangkat (`SOIL-001`), kredensial awal WiFi/Modem 4G, nilai default kalibrasi sensor, kapasitas baterai (`44.0 Wh`), dan konstanta waktu sistem. |
| `sensor_drivers.h` | Menyediakan kelas `ModularSoilPhDriver`, `ModularSoilDmsDriver`, `CapacitiveMoistureDriver`, serta detektor pin mengambang (`isAnalogPinFloating`) yang melaporkan `"not_connected"` / `NAN` bila sensor fisik dilepas. |
| `psram_filter_and_coulomb.h` | Mengelola `PsramSignalFilter` (alokasi ring buffer di 8 MB OPI PSRAM via `ps_malloc` + *Interquartile Trimmed Mean* + *1D Kalman Filter*), `CoulombEnergyMeter` (integrasi `Wh` panel surya & baterai 1S6P Li-ion ke NVS), serta *Hardware Task Watchdog* (`45 detik`). |
| `modem_quota_reader.h` | Membaca kotak masuk SMS operator seluler Indonesia dari Modem 4G LTE (WebUI ZTE MF90 UCS2 Hex, Huawei HiLink XML, atau UART2 AT Command) untuk mengekstrak sisa kuota (`MB`) dan sisa pulsa (`Rp`). |
| `local_portal.h` | Menyajikan antarmuka web lokal di `http://192.168.4.1` (SoftAP `SmartSoil-Setup`) dan `http://smartsoil.local` untuk pemantauan langsung tanpa internet, pergantian SSID/Password WiFi, kalibrasi pH/kelembapan ke NVS, serta *Wireless Firmware Update* (`.bin`). |
| `offline_logger.h` | Menyimpan hingga `2.000` paket telemetri berstempel waktu UTC ke `/offline_queue.jsonl` pada sistem berkas LittleFS 3,375 MiB pada flash 16 MB ketika koneksi Modem 4G terputus, lalu mengirimkannya kembali secara bertahap saat koneksi pulih. |

---

## 2. Arsitektur Dual-Core & Integritas Data

```mermaid
flowchart LR
  subgraph Core0["Core 0 — Real-Time Sensor Engine (100 ms)"]
    S1["pH ADC + DMS & Capacitive Moisture"] --> F["8MB OPI PSRAM\nMedian-Kalman Filter"]
    S2["DS18B20 1-Wire (tiap 2 dtk)"] --> F
    S3["2x INA226 Dual I2C\n(Panel Surya & Baterai 1S6P)"] --> F
    F --> C["Coulomb Counting (Wh)\n& Estimasi Sisa Jam"]
    C --> M["SharedSensorState\n(Mutex Protected)"]
  end

  subgraph Core1["Core 1 — Jaringan, Portal, & Cloud Sync"]
    M --> P["Local Web Portal & OTA\n(SoftAP / smartsoil.local)"]
    M --> T["Payload JSON Telemetri"]
    Q["Modem 4G SMS Reader"] --> B["Active Buzzer Alarm"]
    Q --> T
    T -->|Online| API["HTTPS POST /api/v1/telemetry"]
    T -->|Offline| LFS["3.375 MiB LittleFS Queue\n(/offline_queue.jsonl)"]
    LFS -->|Auto-Sync FIFO| API
  end
```

### Prinsip Ketat Keaslian Data Perangkat Keras
- **Tanpa Data Palsu**: Apabila sensor `INA226` tidak terdeteksi di bus I2C atau mengalami error komunikasi, firmware mengirim `null` (`NAN`) pada field tegangan, arus, daya, serta akumulasi energi (`Not Available` pada portal lokal).
- **Deteksi Sensor Terlepas**: Pin analog kelembapan dan sensor suhu 1-Wire DS18B20 diperiksa secara elektrik; bila terbuka (*floating* / `DEVICE_DISCONNECTED_C`), status dilaporkan sebagai `"not_connected"` dengan nilai `null`.
- **Hot-Plug Mandiri**: Task Core 0 memeriksa ulang dan menginisialisasi otomatis modul `INA226` setiap `3 detik` apabila sensor dipasang saat sistem sudah berjalan.

---

## 3. Peta Pinout ESP32-S3 N16R8

> [!CAUTION]
> **LARANGAN KERAS PIN OPI PSRAM:** Pada modul **ESP32-S3 N16R8** (8 MB Octal PSRAM), **GPIO 35, GPIO 36, dan GPIO 37** digunakan secara internal oleh jalur memori Octal SPI PSRAM. Jangan pernah menghubungkan sensor atau beban eksternal ke ketiga pin tersebut!

| Komponen Perangkat Keras | Pin ESP32-S3 | Antarmuka / Kanal | Keterangan Teknis |
| :--- | :---: | :--- | :--- |
| **Tombol BOOT (Setup WiFi)** | `GPIO 0` | Digital Input (`INPUT_PULLUP`) | Tahan `>= 2-3 detik` untuk mengaktifkan SoftAP `SmartSoil-Setup` |
| **DS18B20 Waterproof** | `GPIO 4` | 1-Wire Digital | Wajib pasang resistor *pull-up* eksternal `4.7 kΩ` antara DATA & `3.3V` |
| **Capacitive Soil Moisture** | `GPIO 5` | `ADC1_CH4` (12-bit) | Aman digunakan bersamaan dengan radio WiFi 2.4 GHz aktif |
| **Sensor pH Tanah (Output DMS)** | `GPIO 6` | `ADC1_CH5` (12-bit) | Membaca tegangan keluaran analog dari modul pengondisi sinyal DMS |
| **Kontrol Modul DMS** | `GPIO 7` | Digital Output | *Active LOW* (`LOW` = mengaktifkan pembacaan modul DMS) |
| **INA226 #1 — Panel Surya (SDA)** | `GPIO 8` | Hardware I2C0 (`Wire`) | Bus I2C #0 khusus INA226 sisi input surya **CN3791 MPPT** (Alamat `0x40`) |
| **INA226 #1 — Panel Surya (SCL)** | `GPIO 9` | Hardware I2C0 (`Wire`) | Jalur clock I2C #0 untuk sensor energi Panel Surya |
| **INA226 #2 — Baterai 1S6P (SDA)** | `GPIO 10` | Hardware I2C1 (`Wire1`) | Bus I2C #1 terpisah untuk INA226 sisi Baterai 1S6P Li-ion (Alamat `0x40`) |
| **INA226 #2 — Baterai 1S6P (SCL)** | `GPIO 11` | Hardware I2C1 (`Wire1`) | Jalur clock I2C #1 (tanpa perlu jumper solder alamat `0x41` pada modul) |
| **Modem 4G UART TX** *(Opsional)* | `GPIO 17` | Hardware `UART2 TX` | Dihubungkan ke pin `RX` modul 4G seri SIM7600 / A7670 / EC200U |
| **Modem 4G UART RX** *(Opsional)* | `GPIO 18` | Hardware `UART2 RX` | Dihubungkan ke pin `TX` modul 4G (mode `MODEM_SMS_UART_AT`) |
| **Active Buzzer** | `GPIO 21` | Digital Output | Berbunyi otomatis 3× saat sisa kuota/pulsa Modem 4G di bawah batas |
| **Onboard RGB LED** | `GPIO 48` / `38` | Neopixel Internal | Dimatikan otomatis saat `setup()` untuk menghemat daya baterai |

> [!NOTE]
> **Topologi Dual Hardware I2C (`Wire` & `Wire1`):** ESP32-S3 menyediakan dua pengontrol I2C perangkat keras independen. Dengan memisahkan INA226 Panel Surya ke `GPIO 8/9` (`Wire`) dan INA226 Baterai ke `GPIO 10/11` (`Wire1`), kedua modul dapat langsung dipasang menggunakan alamat pabrik `0x40` tanpa modifikasi solder pin `A0/A1` (namun tetap mendukung perubahan alamat di `firmware_config.h` bila digabung pada satu bus).

---

## 4. Panduan Kompilasi & Upload Firmware

### Opsi A — Menggunakan PlatformIO (Direkomendasikan)

Seluruh konfigurasi partisi 16 MB Flash, 8 MB OPI PSRAM, LittleFS, dan pustaka eksternal telah didefinisikan otomatis di `platformio.ini`.

1. Buka terminal pada folder `firmware/esp32_smart_soil/`:
   ```bash
   cd firmware/esp32_smart_soil
   ```
2. **Build (Kompilasi) Firmware:**
   ```bash
   pio run
   ```
3. **Upload via Kabel USB-UART:**
   ```bash
   pio run --target upload
   ```
4. **Buka Serial Monitor (`115200` baud):**
   ```bash
   pio device monitor -b 115200
   ```

---

### Opsi B — Menggunakan Arduino IDE 2.x

1. Pastikan paket board **esp32 by Espressif Systems** (versi `2.0.14` atau `3.x`) telah terpasang melalui *Boards Manager*.
2. Instal tiga pustaka berikut melalui *Library Manager*:
   - **INA226_WE** oleh *Wolfgang Ewald*
   - **OneWire** oleh *Paul Stoffregen*
   - **DallasTemperature** oleh *Miles Burton*
3. Buka file `firmware/esp32_smart_soil/esp32_smart_soil.ino` di Arduino IDE.
4. Atur menu **Tools** sesuai spesifikasi wajib **ESP32-S3 N16R8**:
   - **Board**: `ESP32S3 Dev Module`
   - **Flash Mode**: `QIO 80MHz`
   - **Flash Size**: `16MB (128Mb)`
   - **PSRAM**: `OPI PSRAM` *(Wajib dipilih agar 8 MB PSRAM aktif!)*
   - **Partition Scheme** — gunakan default_16MB.csv yang sama dengan profil PlatformIO.
   - **USB CDC On Boot**: `Disabled` (gunakan `Enabled` hanya jika memakai port USB Native `GPIO 19/20`)
   - **Upload Speed**: `921600`
5. Klik **Verify** lalu **Upload**.

---

Ikuti [panduan provisioning, format OTA dan pemulihan](../OPERASI.md).

## 5. Konfigurasi Lapangan & Pembaruan Nirkabel (OTA)

1. **Ganti WiFi / Hotspot Modem 4G lewat HP:**
   - Tahan tombol **BOOT (`GPIO 0`)** selama **3 detik** (atau tunggu 30 detik saat WiFi tidak ditemukan).
   - Sambungkan ponsel ke jaringan WiFi **`SmartSoil-Setup`** (sandi unik tersedia melalui Serial Monitor dengan perintah PORTAL_PASSWORD, pengguna portal admin).
   - Buka peramban ke **`http://192.168.4.1`** (atau **`http://smartsoil.local`** saat satu jaringan dengan modem).
2. **Tiga Jalur Wireless OTA:**
   - **Browser Portal Lokal**: Unggah paket bertanda tangan dari direktori public/firmware lewat formulir *Wireless OTA* di `http://192.168.4.1/update` atau `http://smartsoil.local`.
   - **ArduinoOTA (LAN)**: Gunakan sandi lokal dan binary aplikasi mentah dari PlatformIO/Arduino IDE ke alamat jaringan `smartsoil-esp32s3.local:3232`.
   - **Cloud HTTPS OTA**: Dipicu dari Dashboard Web melalui perintah jarak jauh `ota_update`.
