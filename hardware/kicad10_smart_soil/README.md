# Smart Soil v4.1 • Li-ion 1S6P

Prototipe 100 × 95 mm, dua lapis. Buka [proyek KiCad 10](smart_soil_esp32s3.kicad_pro), lalu tekan Alt+3 di PCB Editor. [Skematik](exports/schematic_smart_soil.pdf), [BOM](exports/BOM_SmartSoil_PCB.csv), [jalur kedua lapisan](exports/perbandingan_jalur.png) dan [tampilan 3D](exports/pcb_3d_isometric_front.png) berasal dari desain ini.

**Tahan fabrikasi sampai modul, proteksi dan beban diuji. J2 hanya untuk keluaran BMS Li-ion 1S. Jangan pasang baterai 3S.** Jika CN3791 pernah menerima tegangan paket 3S pada BAT, karantina modul itu. Gunakan pengisi baru yang sudah diuji atau minta teknisi menguji modul dengan simulator baterai sebelum menghubungkannya ke sel. [Datasheet CN3791](https://www.consonance-elec.com/en/static/upload/file/20220426/1650944536175148.pdf) menetapkan 4,2 V untuk pengisian dan batas absolut 6,5 V pada BAT.

## Jalur daya dan pemasangan

| Bagian | Sambungan dan pemeriksaan |
|---|---|
| J1 | Pin 1 PV+, pin 2 GND. Panel nominal 10 Wp / 12 V melewati D1 1N5822, F1, U4 dan U3. Verifikasi Voc saat dingin, Vmp berbeban setelah D1 dan Isc panel. |
| U3 | CN3791 1S aktif. Header 2,54 mm berurutan VIN, GND, GND, BAT. Empat soket JST bagian modul. Cocokkan posisi header pada modul fisik 45 × 20 mm, jarak bebas dan polaritas sebelum produksi. Jangan memberi suplai paralel dari konektor tambahan. |
| J2 | Pin 1 ke P+ dan pin 2 ke P− paket eksternal berproteksi. Jangan menyambung GND ke B− karena dapat melewati proteksi. Paket 1S6P berisi enam sel 2 Ah yang sesuai satu sama lain, nominal 3,7 V, 12 Ah, 44,4 Wh. Gunakan paket rakitan profesional dengan proteksi arus cabang, sekring dekat baterai dan pemantauan suhu. [Spesifikasi BMS](https://cncstorebandung.com/product/bms-1s-3-7v-4-2v-15a-li-ion-lithium-18650-6-mos-charger-with-protection/) menyebut batas kontinu 12 A dan deteksi arus lebih 15 A. Ukur dan validasi unit asli. |
| U4 dan U5 | VBS ke IN+. U4 R100 di Wire 8/9, U5 R010 di Wire1 10/11. Keduanya 0x40. J2+ melewati F2 ke IN+ U5. IN− U5 menuju BATT_SYS yang terhubung ke BAT U3 dan SW1. Arus positif berarti paket menyuplai beban. Arus negatif berarti paket diisi. Gunakan modul dengan rating jalur dan resistor sesuai. |
| SW1 | Terminal vertikal 2 pin pitch 3,50 mm ke sakelar SPST eksternal berating DC minimal 5 A, cek arus awal. Dua pin SW1 berada di jalur positif, jangan hubungkan ke GND. OFF memutus suplai boost, pengisi tetap terhubung ke baterai. |
| U2 | Pasang modul boost pada penyangga isolasi dengan kabel pendek ke pad 1 IN+, 2 IN−, 3 OUT+, 4 OUT−. Model hitam sekitar 18 × 9 mm hanya untuk perencanaan ruang. A dan B terbuka sesuai foto 5 V. Verifikasi 5 V dengan multimeter sebelum memasang beban, karena beberapa modul datang dalam setelan 12 V. |
| TP1 / TP2 / TP3 | GND / keluaran 5 V / BATT_SYS pada sisi sistem shunt. TP3 tidak mengukur tegangan langsung sel saat ada arus. |
| U1 dan J4–J7 | Jarak antarbaris U1 25,40 mm dan dudukan tinggi 16 mm. Uji kecocokan dua colokan USB dengan F2 dan casing. GPIO19 dan GPIO20 hanya digunakan di modul ESP32-S3, tanpa jalur eksternal di PCB utama. J4 pH/DMS, J5 kelembapan, J6 DS18B20, J7 ADS1115. Hindari suplai balik dari USB saat boost aktif. |

## Kriteria sebelum perakitan lapangan

1. Pada J4 pin 1 tersedia 5 V. Pastikan modul pH/DMS mendukung suplai ini dan kedua sinyal aman untuk logika 3,3 V. BZ1 harus kompatibel dengan GPIO 21 melalui R2 47 Ω. Hentikan pemasangan jika modul memerlukan penyesuai level atau penggerak tambahan. Cetak skala 1:1 dan cocokkan modul, polaritas, pitch kaki dan konektor. Model lokal dibuat dari referensi foto. Model BMS ada di [3dmodels](3dmodels/BMS_1S_6MOS_external.wrl) sebagai komponen paket eksternal. Pustaka lama LM2596 dan sakelar 300 mA hanya untuk revisi lama.
2. Uji dengan catu berarus terbatas dan beban elektronik. Verifikasi tegangan 5 V, riak, arus awal C1/C2, suhu serta kestabilan saat tegangan paket rendah, sensor dan WiFi aktif. [Modul pembanding](https://www.dfrobot.com/product-2584.html) mencantumkan 5 V 1 A pada 3,7 V. Belum ada bukti modul foto sanggup 2 A. Dengan asumsi efisiensi 85%, 5 V 1 A dari 3,2 V menarik sekitar 1,84 A. Beban 5 V 2 A memerlukan 3,68 A dan melampaui rancangan F2 sementara. Jika diperlukan, hitung ulang seluruh jalur daya sebelum menaikkan kapasitas beban.
3. Nilai awal F1 1 A dan F2 3 A menunggu data panel, kurva putus DC, kapasitas kabel, shunt dan rating konektor. Ukur suhu jalur baterai 1,8 mm dan via paralel pada ketebalan tembaga aktual. Batas ukur firmware 0,8 A dan 8 A mengikuti [INA226](https://www.ti.com/lit/ds/symlink/ina226.pdf). Kalibrasi dengan alat acuan sebelum digunakan.
4. Uji pengisian CC/CV, penghentian pengisian pada 4,2 V dan pengisian ulang saat beban mati dan aktif. Beban pada BAT dapat mencegah terminasi. Jika hasil gagal, gunakan rangkaian pemisah beban dan pengisian sebelum operasi tanpa pengawasan. Uji juga saat panel redup dan malam hari.
5. Ukur tegangan jatuh, temperatur, kualitas USB dan RF. ERC dan DRC memeriksa aturan desain. Keduanya tidak membuktikan kelayakan listrik atau mekanis. Simbol modul memakai pin pasif.

## Regenerasi di salinan kerja

Gunakan Python 3.11, KiCad 10.0.6, pustaka footprint dan STEP KiCad 10. Jalankan perintah berikut di salinan proyek karena generator menimpa desain. Sesuaikan KICAD10_FOOTPRINT_DIR untuk instalasi khusus.

~~~powershell
python build_3d_and_footprints.py
python build_schematic.py
python build_pcb_and_route.py
kicad-cli sch erc --severity-all --exit-code-violations -o exports/erc_report.txt smart_soil_esp32s3.kicad_sch
kicad-cli pcb drc --refill-zones --schematic-parity --all-track-errors --severity-all --exit-code-violations -o exports/drc_report.txt smart_soil_esp32s3.kicad_pcb
~~~

[Routing](routes.py) menggunakan koordinat relatif dalam mm dan sudut kelipatan 45°. Bidang GND berada pada kedua lapis. Diagram membandingkan lapisan depan dan belakang v4.1 tanpa bidang GND agar jalur terlihat. Laporan [ERC](exports/erc_report.txt) dan [DRC](exports/drc_report.txt) memuat aturan yang dijalankan dan pengecualian bawaan.
