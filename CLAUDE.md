# Smart Soil Monitoring IoT — Claude Code Project Instructions

Proyek ini adalah aplikasi web & firmware IoT **Smart Soil Monitoring IoT** berbasis **Next.js 15 (App Router) + TypeScript + Tailwind CSS + Recharts + Supabase PostgreSQL + PWA + ESP32-S3 N16R8 Modular Firmware + KiCad 10 Hardware PCB**.

## 1. Informasi Integrasi Produksi
- **Supabase Project ID**: `omrjqsolejpxiduogzfn` (`https://omrjqsolejpxiduogzfn.supabase.co`)
- **GitHub Repository**: `https://github.com/yusfikarfirmansamudra933-blip/smart-soil-monitoring-iot`
- **Vercel Production URL**: `https://smart-soil-monitoring-iot.vercel.app`
- **Default Device ID**: `SOIL-001`

## 2. Ketentuan Teknis Hardware & Sensor (Wajib Dipatuhi)
1. **Otak Utama (MCU)**: **ESP32-S3 N16R8** (16MB QIO Flash, 8MB OPI PSRAM, I2C, ADC1, UART).
   - **PENTING**: `GPIO 35`, `GPIO 36`, dan `GPIO 37` digunakan secara internal oleh bus **8MB OPI PSRAM** pada modul ESP32-S3 N16R8 — **JANGAN PERNAH** digunakan untuk sensor atau periferal.
2. **Monitoring Energi (2× Sensor Arus & Tegangan DC)**: **2× INA226**
   - Bus `I2C0` (`SDA=GPIO 8`, `SCL=GPIO 9`, Addr `0x40`) untuk **Panel Surya**
   - Bus `I2C1` (`SDA=GPIO 10`, `SCL=GPIO 11`, Addr `0x41`) untuk **Baterai 3S**
3. **Solar Charge Controller & Power**: **CN3791** (MPPT Solar Charge Controller 3S) + **LM2596 Buck Converter** (`12V → 5.0V`) + Dioda Blocking Surya (`D1: SS34/1N5822` di sisi atas PCB) + 2× Sekering `BLX-A 5×20mm 3A`.
4. **Sensor Tanah (3 Konektor JST-XH di PCB)**:
   - **DS18B20 Waterproof** (`GPIO 4`, suhu tanah 1-Wire + pull-up `4.7kΩ`)
   - **Capacitive Soil Moisture Sensor** (`GPIO 5`, kelembapan tanah kapasitif ADC1)
   - **Sensor pH Tanah Output Analog ADC + Modul DMS Depoinovasi** (`GPIO 6` untuk `PH_ADC`, `GPIO 7` untuk `DMS_CTRL`; kabel probe pH: **Putih = GND**, **Hitam = Input Sinyal DMS**)
5. **Konektivitas & Peringatan Pulsa**: **Modem 4G LTE** + **Active Buzzer** (`GPIO 21` dengan resistor seri `47Ω` tanpa transistor, berbunyi otomatis saat sisa pulsa/kuota Modem 4G menipis di bawah batas minimum).
6. **Aturan Integritas Data**:
   - Pertahankan arsitektur **Driver Sensor Modular** (`src/lib/sensor-drivers.ts` & `firmware/esp32_smart_soil/sensor_drivers.h`).
   - Jangan pernah membuat data energi/pulsa palsu (`Not Available` / `null` jika sensor INA226 atau pembacaan pulsa belum terpasang) dan jangan menampilkan data lama seolah-olah real-time.
   - Pisahkan selalu data **DEMO** (`is_demo: true`) dari data perangkat nyata (`is_demo: false`).
   - Jangan mengaktifkan mode hemat daya (*Power Save Mode*) yang menyebabkan jeda/freeze pengiriman telemetri real-time.

## 3. Struktur Direktori Utama
- `src/app/` — Next.js 15 App Router (`page.tsx` dan REST API `/api/v1/telemetry`, `/api/v1/device/config`, `/api/v1/device/status`, `/api/v1/device/command`, `/api/v1/ai/chat`).
- `src/components/` — Komponen UI modular (`DashboardOverview`, `AiCropAdvisorView`, `SoilMonitoringCards`, `EnergyMonitoringView`, `HistoryAndChartsView`, `AlertsView`, `DeviceManagementView`).
- `src/hooks/` — Custom hooks telemetri real-time (`useSoilTelemetry.ts`, `useAppEnvironment.ts`).
- `src/lib/` — Driver sensor modular (`sensor-drivers.ts`), asisten agronomi & dokter daun (`agronomy-expert.ts`, `ai-agronomist.ts`, `crop-profiles.ts`), klien Supabase (`supabase.ts`), dan evaluator alarm (`telemetry-alerts.ts`).
- `firmware/esp32_smart_soil/` — Firmware modular ESP32-S3 N16R8 Dual-Core FreeRTOS (`esp32_smart_soil.ino`, `firmware_config.h`, `sensor_drivers.h`, `psram_filter_and_coulomb.h`, `local_portal.h`, `modem_quota_reader.h`, `offline_logger.h`).
- `hardware/kicad10_smart_soil/` — Proyek KiCad 10 (`smart_soil_esp32s3.kicad_pro`, skematik `.kicad_sch`, desain PCB 2-layer compact `100×95 mm` `.kicad_pcb`, model 3D `.wrl`, BOM, dan paket Gerber `exports/gerber_jlcpcb_smart_soil.zip`).

## 4. Perintah Umum (Build, Dev, Firmware, & KiCad)
Karena kebijakan PowerShell ExecutionPolicy Windows, gunakan `npm.cmd` atau `npx.cmd` saat menjalankan perintah di PowerShell:
- **Jalankan Dev Server Web**: `npm.cmd run dev`
- **Build & Cek TypeScript Web**: `npm.cmd run build`
- **Lint Kode Web**: `npm.cmd run lint`
- **Compile Firmware ESP32-S3 N16R8**:
  `arduino-cli compile --fqbn esp32:esp32:esp32s3:FlashSize=16M,PSRAM=opi,PartitionScheme=default_16MB firmware/esp32_smart_soil`
- **Upload Firmware via USB (mis. COM13)**:
  `arduino-cli upload -p COM13 --fqbn esp32:esp32:esp32s3:FlashSize=16M,PSRAM=opi,PartitionScheme=default_16MB firmware/esp32_smart_soil`
