# Status 50 temuan Smart Soil

Acuan awal adalah revisi 761c13a. Ruang lingkup mencakup firmware dan software. Tidak ada deployment, perubahan database jarak jauh, unggah ke perangkat, atau perubahan desain fisik. Status lokal menandakan hasil pemeriksaan pada komputer pengembangan. Status integrasi menandakan kode tersedia dan masih memerlukan uji layanan atau perangkat. Lihat [panduan operasi](OPERASI.md).

## P0

| ID | Status | Perubahan atau batas pemeriksaan |
|---|---|---|
| 01 | Hardware | Pemetaan U1 tidak diubah. Risiko pin tetap ada. |
| 02 | Hardware | Kecocokan modul pengisi dengan baterai 3S belum terverifikasi. |
| 03 | Lokal | Kolom, hak akses, RPC, daftar pengguna, konfigurasi dan antrean WA. Ketujuh migrasi diuji berurutan di PGlite. Database produksi perlu dicocokkan. |
| 04 | Lokal | Parameter RPC dan route diselaraskan. Uji commit, ACK, data historis dan demo. |
| 05 | Integrasi | Token perangkat masuk melalui serial ke NVS. Kunci statis di seed, README, binary dan fallback dihapus. Kunci lama, PIN dan rahasia yang pernah diterbitkan harus dirotasi di lingkungan aktif. |
| 06 | Integrasi | Sertifikat TLS, tanda tangan paket cloud dan portal, sandi setup, autentikasi portal dan ArduinoOTA. Uji tanda tangan di Node, kompilasi ESP32. ArduinoOTA LAN tetap memakai image mentah dan sandi. Belum uji flash. |
| 07 | Hardware | Dua konflik courtyard dan dua pad di courtyard komponen lain masih terbuka. |

## P1

| ID | Status | Perubahan atau batas pemeriksaan |
|---|---|---|
| 01 | Lokal | Riwayat memakai ringkasan SQL seluruh rentang, tabel berpaginasi, CSV per 500 sampel dan PDF per interval. Uji agregasi dan 501 baris CSV. Belum diuji pada jutaan baris. |
| 02 | Integrasi | Parameter awal dan akhir dari zona waktu konfigurasi dikirim ke server. Uji kalender pada browser masih diperlukan. |
| 03 | Lokal | Batas usia maksimum dihitung dari tiga interval, minimal 30 detik. Uji 2 dan 60 detik. |
| 04 | Integrasi | Periksa respons identitas dan konfigurasi sebelum menyatakan sukses. Dua operasi ini belum merupakan satu transaksi. |
| 05 | Integrasi | Konfirmasi alarm memeriksa baris hasil. Uji jaringan putus pada browser masih diperlukan. |
| 06 | Lokal | Tester memakai is_demo. Uji isolasi status, perintah dan alarm di database. |
| 07 | Lokal | Hapus RPC konfigurasi anonim. GET memerlukan sesi pengguna atau kunci perangkat dengan daftar kolom terbatas. |
| 08 | Lokal | Role berasal dari profil. Hilangkan eskalasi email bawaan. Verifikasi owner pertama di setiap instalasi. |
| 09 | Lokal | RLS dan API membatasi riwayat Basic, pengecekan Pro untuk ekspor. Uji hak baca Basic, Pro, Pro kedaluwarsa dan lintas akun. |
| 10 | Integrasi | Tambahkan tabel ke publikasi yang tersedia dan polling cadangan alarm. Konfirmasi publikasi Supabase aktual. |
| 11 | Integrasi | pH memeriksa rail ADC, variasi ekstrem dan input mengambang. Perlu simulasi cabut probe. |
| 12 | Lokal | Koreksi cloud nonnol mengganti koreksi lokal pada paket versi baru. Uji offset ganda. Kalibrasi fisik belum dilakukan. |
| 13 | Integrasi | read_interval_sec mengatur publikasi pembacaan tanah dalam state. Sampling cepat untuk filter dan analisis tetap berjalan. |
| 14 | Integrasi | Terapkan flag hemat daya, frekuensi CPU dan WiFi sleep. Konsumsi belum diukur. |
| 15 | Lokal | Status arah arus memakai shunt, termasuk Idle. Uji arus negatif, nol dan positif. Polaritas aktual perlu dikonfirmasi. |
| 16 | Hardware | Rentang INA226 dan shunt tidak diubah. Perlu pengukuran arus nyata. |
| 17 | Integrasi | Rekonstruksi waktu dari uptime pada boot yang sama. Arsipkan sampel tanpa waktu lintas boot untuk pemeriksaan. |
| 18 | Integrasi | Antrean streaming, cursor NVS, batch terpisah, ID unik dan tanpa format otomatis. Perlu uji mati daya serta kapasitas flash. |
| 19 | Integrasi | Satu perintah aktif per perangkat. UUID dan ACK, konflik kiriman kedua ditolak. Uji SQL ACK. Perintah gagal dapat tertahan hingga ditangani operator. |
| 20 | Lokal | AI memberi usulan, pengguna mengonfirmasi sebelum perubahan. Uji penolakan usulan tidak lengkap. |
| 21 | Lokal | Hanya kolom tanaman yang diperbarui dan updated_at diperiksa. Perlu uji dua pengguna bersamaan. |
| 22 | Lokal | Endpoint apply melaporkan gagal simpan dan konflik. Tampilan memakai hasil penyimpanan. |
| 23 | Lokal | Periksa last_seen dan timestamp sampel dengan batas yang sama. |
| 24 | Integrasi | Trigger pendaftaran dan alarm, worker terautentikasi, retry dan daftar lead. Uji antrean dan gateway tiruan. Scheduler dan penerima nyata belum diaktifkan. |
| 25 | Lokal | Satu insiden terbuka per perangkat dan jenis. Kondisi pulih menutup alarm. Uji pengulangan. Fluktuasi ambang masih dapat membuka insiden baru. |
| 26 | Integrasi | Alarm kuota dan pemeriksaan offline dengan pg_cron atau worker. Uji SQL offline dan evaluasi kuota. |
| 27 | Lokal | Tipe numerik, boolean, rentang, status dan waktu diperiksa. Uji masukan salah. |
| 28 | Lokal | Cache hanya untuk aset lokal yang diizinkan. Uji respons gagal, akses eksternal dan cache lain. |
| 29 | Hardware | Tipe listrik pin dan pustaka simbol tidak diubah. |
| 30 | Hardware | Parity skematik dan PCB tidak diubah. |
| 31 | Lokal | Next.js 15.5.29 konsisten. Instalasi dependensi dan npm ci dry-run. |
| 32 | Lokal | Tambahkan pengujian Node, migrasi PostgreSQL in-memory, ESLint dan build. Pengujian fisik dan E2E layanan aktif belum dilakukan. |

## P2

| ID | Status | Perubahan atau batas pemeriksaan |
|---|---|---|
| 01 | Lokal | Respons perintah firmware dibaca dengan cJSON. Kompilasi PlatformIO. |
| 02 | Sebagian | Topik MQTT mengikuti ID dan prefix. Komunikasi tetap HTTPS. Broker aktif belum diimplementasikan. |
| 03 | Integrasi | Pilihan mesin lokal, informasi data yang dikirim dan nama mesin. Uji fallback tanpa jaringan. Akurasi diagnosis dan ketersediaan penyedia belum diuji. |
| 04 | Lokal | Pembatas ingest ada di PostgreSQL dengan kuota live dan backfill terpisah. Uji batas dan isolasi. |
| 05 | Hardware | Library footprint tidak diubah. |
| 06 | Hardware | Silkscreen tidak diubah. |
| 07 | Dokumentasi | README mengikuti dua bus 0x40, pin dan alamat firmware tetap. |
| 08 | Dokumentasi | Jelaskan dashboard live dan sampel uji terpisah. |
| 09 | Dokumentasi | Kapasitas partisi LittleFS dikoreksi menjadi 3,375 MiB. |
| 10 | Hardware | Path generator PCB dibiarkan karena berada di folder hardware. |
| 11 | Dokumentasi | Instalasi, deployment, operasi, provisioning dan pemulihan di OPERASI.md. |

## Cara memeriksa ulang

Jalankan npm test, npm run lint, npx tsc --noEmit --incremental false, npm run build dan pio run -d firmware/esp32_smart_soil. Uji database memakai pengganti lokal auth.users dan auth.uid. Uji tanda tangan memakai paket publik dan kunci publik, tanpa mengakses kunci privat.
