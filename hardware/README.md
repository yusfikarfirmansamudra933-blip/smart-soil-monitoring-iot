# Hardware & Desain PCB — Smart Soil Monitoring IoT

Direktori ini berisi generator Python dan proyek skematik serta tata letak papan sirkuit cetak (**PCB 2-Layer 150 mm × 90 mm**) berformat **Autodesk EAGLE 6.5+** untuk unit keras lapangan **Smart Soil Monitoring IoT**.

---

## Struktur Direktori

```text
hardware/
├── README.md                              # Dokumentasi perangkat keras & PCB
└── eagle/
    ├── generate_eagle_project.py          # Generator otomatis skematik (.sch) & PCB (.brd)
    └── smart_soil_iot/
        ├── smart_soil_iot.sch             # Skematik sirkuit lengkap (EAGLE XML v6.5)
        └── smart_soil_iot.brd             # Layout papan PCB 150×90 mm (EAGLE XML v6.5)
```

---

## Spesifikasi Papan PCB (`150 mm × 90 mm`)

Desain papan disusun secara **landscape (15 cm × 9 cm)** dengan 4 lubang *mounting* M3 (`Ø 3.2 mm`) di keempat sudut serta pembagian zona fungsional yang rapi:

1. **Zona Proteksi & Manajemen Daya Surya (Kiri Atas & Tengah)**
   - **3× Sekering Proteksi (`F1_BATT` 5A, `F2_5V` 3A, `F3_PV` 2A)** + dioda Schottky proteksi polaritas balik **`SS34 3A` (`D_PV`)**.
   - **2× Modul INA226 (`U_INA_PV` & `U_INA_BATT`)** untuk pembacaan arus, tegangan, dan daya *high-side* Panel Surya serta Baterai secara *real-time*.
   - **CN3791 MPPT Solar Charge Controller (`U_CN3791`)** dan **DC-DC Buck Converter 5V 3A (`U_DCDC5V`)** beserta kapasitor filter (`1000 µF`, `470 µF`, `100 nF`).
2. **Zona Mikrokontroler, Antena, & Alarm Lokal (Kanan Atas & Tengah)**
   - **ESP32-S3 N16R8 (`U_ESP32`)** dipasang horizontal dengan **Area Antena (`tRestrict`, x = 129..148 mm)** bebas tembaga agar pancaran WiFi ke Modem 4G ZTE MF90 optimal.
   - **Active Buzzer 5V (`BZ1`)** dikendalikan transistor NPN **`S8050` (`Q1`)** + resistor basis `1 kΩ` (`R_BUZ`) pada `GPIO 21` untuk peringatan kuota/pulsa Modem 4G menipis.
   - Resistor *pull-up* `4.7 kΩ` (`R_DS18`) terintegrasi untuk jalur komunikasi 1-Wire sensor suhu `DS18B20`.
3. **Zona Terminal Input & Output Sejajar (Sisi Bawah, `y = 10 mm`)**
   - Seluruh 7 blok terminal sekrup ditempatkan sejajar di tepi bawah agar pengkabelan di dalam boks *outdoor* tahan air (*weatherproof enclosure*) rapi dan mudah dirawat:
     - `J_PV` — Input Panel Surya (`PV+`, `GND`)
     - `J_BATT` — Konektor Baterai (`BAT+`, `GND`)
     - `J_OUT5V` — Suplai Daya 5V Stabil ke Modem 4G MiFi Bolt ZTE MF90 (`5V`, `GND`)
     - `J_DS18B20` — Sensor Suhu Tanah Waterproof (`3V3`, `GPIO 4`, `GND`)
     - `J_CAP` — Capacitive Soil Moisture Sensor (`3V3`, `GPIO 5`, `GND`)
     - `J_DMS` — Modul DMS + Sensor pH Tanah (`3V3`, `GPIO 6`, `GPIO 7`, `GND`)
     - `J_PH_GND` — Terminal Ground Referensi Probe pH (`GND`)

---

## Cara Membuka & Meregenerasi File Proyek EAGLE

File `.sch` dan `.brd` di dalam `eagle/smart_soil_iot/` sudah menyertakan pustaka komponen mandiri (**`smart_soil_lib`**) di dalam dokumen XML sehingga dapat langsung dibuka **tanpa perlu menginstal file `.lbr` eksternal**:

- **Autodesk EAGLE / Fusion 360 Electronics**: Buka `smart_soil_iot.sch` atau `smart_soil_iot.brd` secara langsung, lalu jalankan *Ratsnest* / *Autorouter* sesuai kebutuhan jalur fabrikasi.
- **KiCad 7 / 8**: Pilih **File → Import Non-KiCad Project → Import EAGLE Project...**, lalu arahkan ke `smart_soil_iot.sch`.

Untuk meregenerasi ulang skematik dan layout PCB dari definisi kode Python:

```bash
python hardware/eagle/generate_eagle_project.py
```
