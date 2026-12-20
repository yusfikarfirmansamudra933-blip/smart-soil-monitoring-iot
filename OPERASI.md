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

## Layanan dan operasi

- Aktifkan pg_cron sebelum migrasi untuk penjadwalan pemeriksaan offline, atau gunakan endpoint internal di bawah ini. Batas offline adalah nilai terbesar antara 30 detik dan tiga interval pengiriman.
- Atur jadwal server setiap menit untuk GET /api/v1/internal/notifications dengan header Authorization berisi Bearer diikuti CRON_SECRET. Endpoint juga menjalankan pemeriksaan offline. Aktifkan WhatsApp dari panel admin hanya setelah memeriksa penerima, token dan persetujuan pengiriman. Fonnte dan CallMeBot memerlukan akses keluar. Antrean soil_wa_outbox memproses tiga item per panggilan, maksimum lima percobaan. Periksa last_error serta sent_at jika pengiriman tertunda. Pesan dapat terkirim ulang jika gateway berhasil tetapi pencatatan gagal.
- AI gratis untuk semua pemilik perangkat. Pilih pakar lokal bila pesan dan gambar tidak boleh dikirim ke Pollinations. Fallback lokal atas foto hanya menggunakan indikator warna. Periksa usulan sebelum menerima perubahan. Riwayat memakai zona waktu konfigurasi. PDF berisi rata-rata per interval. CSV mengambil seluruh sampel mentah dalam halaman 500 baris, sehingga rentang panjang memerlukan waktu dan memori browser.
- MQTT masih berupa rancangan topik. Telemetri operasional dikirim lewat HTTPS. Untuk Vercel, atur variabel yang sama, periksa URL firmware di firmware_config.h dan uji terlebih dahulu pada deployment staging.
- Sebelum rilis, uji pencabutan sensor, arah dan batas arus, durasi baterai, kehilangan jaringan, antrean setelah reboot, perintah dan ACK, portal, OTA, pemulihan, tampilan lintas perangkat, serta pengiriman WA ke penerima uji yang disetujui.
