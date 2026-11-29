# Blender 3D Promo Animation Pipeline — Smart Soil Monitoring IoT

Direktori ini berisi *pipeline* berbasis Python untuk menghasilkan video promosi 3D vertikal (**720×1280 @ 30 fps**, bergaya *Frosted Glassmorphism*) lengkap dengan narasi suara Bahasa Indonesia, musik latar sintetis, dan koreografi kamera otomatis di **Blender EEVEE**.

---

## Struktur Direktori & Penjelasan Versi Aset

```text
blender/
├── README.md                      # Dokumentasi pipeline animasi 3D & struktur aset
├── generate_audio.py              # Tahap 1: Narasi TTS (edge-tts), BGM stereo, SFX & timings.json
├── generate_ui_textures.py        # Tahap 2: Generator kartu UI frosted-glass 2x supersampled (PIL)
├── create_promo_animation.py      # Tahap 3: Builder adegan 3D & renderer animasi Blender (bpy)
├── smart_soil_promo.blend         # File proyek utama Blender (seluruh tekstur aktif ter-pack)
├── audio/
│   ├── vo_s1.mp3 .. vo_s6.wav     # Klip narasi suara per adegan (Scene 1 – Scene 6)
│   ├── timings.json               # Metadata durasi detik & penanda frame presisi (30 fps)
│   └── promo_audio.wav            # Master audio stereo 48 kHz (VO + auto-ducked BGM + SFX)
├── textures_v3/                   # [AKTIF] Tekstur kartu UI Frosted Glass v3 (dipakai script utama)
├── textures_v2/                   # [ARSIP] Iterasi tekstur desain v2 (flat dark cards)
├── textures/                      # [ARSIP] Iterasi tekstur prototipe awal v1
└── output/
    ├── smart_soil_promo.mp4       # Video promosi final (visual 3D + master audio)
    ├── preview_grid_v3.png        # Grid pratinjau 6 adegan aktif (v3 Frosted Glass)
    └── preview_grid*.png          # Pratinjau iterasi desain sebelumnya
```

> **Catatan Aset Aktif**: Script `generate_ui_textures.py` dan `create_promo_animation.py` secara eksklusif menggunakan folder **`textures_v3/`**. File cadangan otomatis Blender (`*.blend1`) diabaikan melalui `.gitignore`.

---

## Prasyarat Lingkungan

1. **Python 3.10+** dengan paket berikut untuk tahap audio & tekstur:
   ```bash
   pip install edge-tts numpy Pillow
   ```
2. **FFmpeg & FFprobe** tersedia di `PATH` sistem (untuk konversi klip suara dan penggabungan audio-video).
3. **Blender 4.x** tersedia di `PATH` sistem untuk mengeksekusi `create_promo_animation.py` secara *headless* (`--background`).

---

## Urutan Eksekusi Pipeline (End-to-End)

### Tahap 1 — Bangun Narasi Suara, BGM & Penanda Frame (`timings.json`)
Menghasilkan narasi `id-ID-GadisNeural`, menyintesis musik latar + efek *whoosh/chime*, serta menyimpan `audio/promo_audio.wav` dan `audio/timings.json`:

```bash
python blender/generate_audio.py
```

### Tahap 2 — Render Tekstur Kartu UI Frosted Glass (`textures_v3/`)
Menghasilkan 14 aset PNG transparan beresolusi tinggi (2× *supersampling* Lanczos) untuk Scene 1 hingga Scene 6:

```bash
python blender/generate_ui_textures.py
```

### Tahap 3 — Rakit Adegan 3D Blender & Render Video
Membangun file `smart_soil_promo.blend` dan merender animasi EEVEE ke `output/smart_soil_promo_silent.mp4`:

```bash
blender --background --python blender/create_promo_animation.py
```

Untuk merender **6 gambar pratinjau cepat** tanpa merender video penuh (PowerShell):

```powershell
$env:PREVIEW_ONLY = "1"
blender --background --python blender/create_promo_animation.py
```

### Tahap 4 — Gabungkan Video 3D dengan Master Audio (`FFmpeg`)
Menggabungkan hasil render visual Blender dengan `audio/promo_audio.wav` menjadi video siap publikasi:

```bash
ffmpeg -y -i blender/output/smart_soil_promo_silent.mp4 -i blender/audio/promo_audio.wav -c:v copy -c:a aac -b:a 192k -shortest blender/output/smart_soil_promo.mp4
```
