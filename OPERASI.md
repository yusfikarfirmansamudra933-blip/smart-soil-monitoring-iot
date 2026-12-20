# Operasi Smart Soil

## Instalasi dan pemeriksaan

Gunakan Node.js 24, npm, PlatformIO dan proyek Supabase uji yang terpisah. Jalankan dari root.

~~~powershell
npm ci
npm test
npm run lint
npm run build
npm run dev
~~~

Atur NEXT_PUBLIC_SUPABASE_URL dan NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (atau NEXT_PUBLIC_SUPABASE_ANON_KEY) di .env.local dan pengaturan Vercel. NEXT_PUBLIC_DEFAULT_DEVICE_ID bersifat opsional. Pastikan proyek Supabase benar sebelum masuk. Gunakan SUPABASE_SERVICE_ROLE_KEY dan CRON_SECRET hanya di server. Jangan menambahkan awalan NEXT_PUBLIC pada kedua rahasia itu.

## Database dan akses

Cadangkan database sebelum migrasi. Instalasi kosong menjalankan seluruh berkas supabase/migrations menurut urutan nama. Pada instalasi lama, cocokkan riwayat migrasi, overload RPC dan tipe kolom terlebih dahulu di staging. Jangan mengulang seed lama. Migrasi 20261205231000 hanya menambah kolom jika belum tersedia, sebelum pemberian hak akses. Migrasi 20261206000000 juga memuat penambahan tersebut untuk instalasi yang sudah melewati migrasi pencabutan hak akses. Terapkan migrasi 20261206 berikutnya untuk riwayat dan WhatsApp. Pemutakhiran mengganti kontrak RPC telemetri, jadi terapkan backend dan migrasi pada jendela pemeliharaan yang sama.

### Peralihan ke akses gratis

Setelah migrasi 20261206, buat cadangan lengkap dan uji pemulihan pada salinan terpisah. Bandingkan jumlah akun, perangkat, pasangan pemilik dan perangkat, konfigurasi, telemetri serta peringatan sebelum dan sesudah migrasi. Hentikan rilis jika tidak cocok.

1. Terapkan 20261220000000_free_community_access.sql saat pemeliharaan. Migrasi mengunci tabel perangkat, menyalin nilai paket lama ke soil_archive.legacy_device_access dan memeriksa salinan sebelum menghapus kolom aktif. Biarkan schema arsip privat dan sertakan dalam cadangan berikutnya.
2. Terapkan 20261220001000_public_program.sql. Rilis web dan API yang sesuai bersama migrasi. Jika perlu kembali ke versi lama, pulihkan cadangan yang cocok dengan rilis itu pada salinan terpisah dan rekonsiliasi data baru sebelum beralih.
3. Periksa akses riwayat lebih dari 24 jam, CSV, PDF, AI, klaim PIN dan isolasi antar akun. Uji editor Kelola Program sebagai admin. Publikasikan hanya materi berizin karena teks dan foto dapat dibaca tanpa masuk. Periksa kontak WhatsApp sebelum publikasi.
4. Setelah build, jalankan npm run test:profile dengan Chrome lokal. Atur CHROME_PATH bila lokasi berbeda. Uji memakai profil simulasi tanpa mengirim data keluar.

Daftarkan akun pertama lalu verifikasi alamatnya. Dengan akses pengelola database, periksa UUID dan tetapkan role owner_admin pada baris soil_user_profiles yang benar. Tidak ada email yang otomatis menjadi admin. Pastikan perangkat awal SOIL-001 memiliki pemilik yang benar. Uji dengan akun peserta, pemilik perangkat, dan admin. Pastikan publikasi supabase_realtime memuat soil_devices, soil_telemetry dan soil_alerts.

Pada instalasi lama, ganti kunci perangkat yang pernah dipublikasikan serta PIN klaim lama sebelum mengaktifkan kembali pengiriman. Gunakan token acak berbeda untuk setiap perangkat. Migrasi tidak memutus koneksi dengan memutar kredensial produksi secara otomatis. Periksa juga rahasia WiFi dan modem lama. Mengganti kode tidak mencabut kunci di riwayat Git atau deployment sebelumnya.

## Firmware dan rilis

Build dilakukan pada profil esp32-s3-n16r8. Pin, bus, dan pemetaan perangkat keras tidak berubah. Jangan menganggap hasil build sebagai verifikasi PCB atau sistem pengisian.

~~~powershell
node scripts/firmware-release.cjs prepare
pio run -d firmware/esp32_smart_soil
node scripts/firmware-release.cjs publish
npm test
~~~

Simpan cadangan terenkripsi dari .smartsoil-signing.pem di direktori home komputer penandatangan. Jangan masukkan ke Git, server web, atau berkas yang dibagikan. Perintah prepare memerlukan kunci asli bila update_key.h sudah ada. Kompilasi saja tidak memerlukan kunci privat. Jika kunci hilang, lakukan rotasi kunci publik lewat pemrograman lokal yang dipercaya pada setiap unit. Perbarui trust_roots.h dari akar tepercaya Node ketika rantai sertifikat hosting berubah.

Firmware pertama atau migrasi dari versi lama memerlukan unggah lokal melalui USB. Gunakan image mentah hasil PlatformIO. Jangan gunakan paket publik dengan bootloader atau klien OTA lama. Di Serial Monitor 115200 dengan akhir baris LF, jalankan PROVISION <ID> <TOKEN> pada koneksi fisik privat, tanpa tanda kurung sudut. Perintah yang sama dengan ID yang sama dapat mengganti token. PORTAL_PASSWORD menampilkan sandi unik untuk WiFi setup, portal pengguna admin, dan ArduinoOTA. MODEM_PASSWORD <SANDI> mengatur login web modem, lalu perangkat reboot. Hindari merekam keluaran serial. Sandi WiFi diatur di portal lokal. Gunakan hanya jaringan tepercaya karena portal lokal memakai HTTP.

Partisi LittleFS pada default_16MB.csv berukuran 3,375 MiB. Format otomatis dimatikan. FORMAT_EMPTY_FS hanya untuk flash kosong yang telah diverifikasi, karena format dapat menghapus data. Bila mounting gagal pada unit terpakai, cadangkan isi flash dahulu. Sampel sebelum NTP direkonstruksi memakai uptime untuk sesi boot yang sama. Bila waktu tidak dapat ditentukan setelah restart, periksa /offline_review.jsonl. Ekspor arsip secara berkala agar flash tidak penuh.

Cloud dan portal browser menerima public/firmware/esp32s3-1s6p.bin untuk v4 atau public/firmware/esp32s3-latest.bin untuk versi lama dengan prefiks tanda tangan RSA 256 byte dan image aplikasi. Gunakan URL HTTPS langsung tanpa pengalihan. ArduinoOTA LAN memakai image mentah dan sandi, sehingga tidak mendapat pemeriksaan tanda tangan aplikasi yang sama. Pembaruan melalui LAN hanya untuk jaringan pemeliharaan tepercaya. Jika pembaruan gagal, periksa sertifikat, jam NTP dan kunci publik. Pulihkan melalui USB bila perangkat tidak dapat boot. Perintah dikonfirmasi melalui command_ack. Bila perintah tidak dapat dijalankan, periksa perangkat sebelum membatalkan perintah tertunda. Jangan mengirim perintah baru ke unit lama yang belum mendukung ACK.

## Layanan dan operasi

- Aktifkan pg_cron sebelum migrasi untuk penjadwalan pemeriksaan offline, atau gunakan endpoint internal di bawah ini. Batas offline adalah nilai terbesar antara 30 detik dan tiga interval pengiriman.
- Atur jadwal server setiap menit untuk GET /api/v1/internal/notifications dengan header Authorization berisi Bearer diikuti CRON_SECRET. Endpoint juga menjalankan pemeriksaan offline. Aktifkan WhatsApp dari panel admin hanya setelah memeriksa penerima, token dan persetujuan pengiriman. Fonnte dan CallMeBot memerlukan akses keluar. Antrean soil_wa_outbox memproses tiga item per panggilan, maksimum lima percobaan. Periksa last_error serta sent_at jika pengiriman tertunda. Pesan dapat terkirim ulang jika gateway berhasil tetapi pencatatan gagal.
- AI gratis untuk semua pemilik perangkat. Pilih pakar lokal bila pesan dan gambar tidak boleh dikirim ke Pollinations. Fallback lokal atas foto hanya menggunakan indikator warna. Periksa usulan sebelum menerima perubahan. Riwayat memakai zona waktu konfigurasi. PDF berisi rata-rata per interval. CSV mengambil seluruh sampel mentah dalam halaman 500 baris, sehingga rentang panjang memerlukan waktu dan memori browser.
- MQTT masih berupa rancangan topik. Telemetri operasional dikirim lewat HTTPS. Untuk Vercel, atur variabel yang sama, periksa URL firmware di firmware_config.h dan uji terlebih dahulu pada deployment staging.
- Sebelum rilis, uji pencabutan sensor, arah dan batas arus, durasi baterai, kehilangan jaringan, antrean setelah reboot, perintah dan ACK, portal, OTA, pemulihan, tampilan lintas perangkat, serta pengiriman WA ke penerima uji yang disetujui.


## Transisi 1S6P

Cadangkan database sebelum penerapan. Terapkan 20261221000000_battery_profiles.sql sebelum web baru. Konfigurasi lama mempertahankan profil 3S beserta nilai alarm perangkat. Perangkat baru mendapat profil 1S6P dan alarm 3,6 V. Pada perangkat yang benar-benar beralih, pilih 1S6P dan simpan batas di menu alarm. Penanda di sensor_status.battery_profile pada telemetri baru mengatur evaluasi sampel tanpa mengubah rekaman lama. Verifikasi arus saat mengisi dan melepas daya, alarm, riwayat, koneksi ulang sensor dan kanal OTA yang sesuai sebelum aktivasi di lapangan.
