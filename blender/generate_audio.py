"""Generator Voiceover Neural TTS, Musik Latar & Timeline — Smart Soil Monitoring IoT.

Modul ini menghasilkan narasi suara Bahasa Indonesia menggunakan `edge-tts`
(`id-ID-GadisNeural`), menyintesis musik latar stereo bergaya *modern tech ambient*
beserta efek suara transisi (*whoosh* & *chime*), menerapkan *auto-ducking*
selama narasi berlangsung, dan mengekspor penanda frame presisi untuk Blender.

Prasyarat:
    - Python packages : `edge-tts`, `numpy`
    - Binary sistem   : `ffmpeg` dan `ffprobe` tersedia di `PATH`

Output:
    - `blender/audio/vo_s1.mp3` .. `vo_s6.mp3` & `.wav` (klip narasi per adegan)
    - `blender/audio/timings.json` (metadata durasi & nomor frame 30 fps)
    - `blender/audio/promo_audio.wav` (master audio stereo 48 kHz 16-bit PCM)

Cara Menjalankan:
    python blender/generate_audio.py
"""

from __future__ import annotations

import asyncio
import json
import math
import os
import subprocess
import wave
from typing import Any, Dict, List, Tuple

import edge_tts
import numpy as np

# ─── Konstanta Konfigurasi Audio & Narasi ───────────────────────────────────

BASE_DIR: str = os.path.dirname(os.path.abspath(__file__))
AUDIO_DIR: str = os.path.join(BASE_DIR, "audio")

SAMPLE_RATE: int = 48000
FPS: int = 30
VOICE: str = "id-ID-GadisNeural"
RATE: str = "+16%"

SEGMENTS: List[Tuple[str, str]] = [
    ("s1", "Masih cek pH dan kelembapan tanah secara manual?"),
    ("s2", "Tenang... kini ada Smart Soil Monitoring I O T!"),
    (
        "s3",
        "Pantau pH tanah, kelembapan D M S, dan suhu D S delapan belas B dua puluh secara real-time.",
    ),
    (
        "s4",
        "Mandiri dengan panel surya sepuluh watt dan jaringan empat G, langsung ke HP Anda.",
    ),
    ("s5", "Dari ribet, jadi serba otomatis."),
    ("s6", "Smart Soil Monitoring I O T. Pertanian cerdas di genggaman Anda."),
]

SCENE_PAUSES: Dict[str, float] = {
    "s1": 0.55,
    "s2": 0.45,
    "s3": 0.45,
    "s4": 0.45,
    "s5": 0.45,
    "s6": 1.15,
}


# ─── Utilitas Pembacaan Durasi & Narasi TTS ─────────────────────────────────

def get_duration(path: str) -> float:
    """Membaca durasi file audio dalam satuan detik menggunakan `ffprobe`."""
    cmd = [
        "ffprobe",
        "-v",
        "error",
        "-show_entries",
        "format=duration",
        "-of",
        "default=noprint_wrappers=1:nokey=1",
        path,
    ]
    out = subprocess.check_output(cmd, text=True).strip()
    return float(out)


async def generate_tts() -> List[Dict[str, Any]]:
    """Menghasilkan klip MP3 dan WAV mono 48 kHz untuk setiap segmen narasi."""
    os.makedirs(AUDIO_DIR, exist_ok=True)
    clips: List[Dict[str, Any]] = []
    for key, text in SEGMENTS:
        mp3_path = os.path.join(AUDIO_DIR, f"vo_{key}.mp3")
        wav_path = os.path.join(AUDIO_DIR, f"vo_{key}.wav")
        comm = edge_tts.Communicate(text, voice=VOICE, rate=RATE)
        await comm.save(mp3_path)
        subprocess.run(
            ["ffmpeg", "-y", "-i", mp3_path, "-ar", str(SAMPLE_RATE), "-ac", "1", wav_path],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            check=True,
        )
        dur = get_duration(wav_path)
        clips.append({"key": key, "text": text, "wav": wav_path, "dur": dur})
        print(f"TTS {key}: {dur:.2f}s — {text}")
    return clips


def read_wav_mono(path: str) -> np.ndarray:
    """Membaca file WAV PCM 16-bit mono sebagai array `float32` ternormalisasi `[-1, 1]`."""
    with wave.open(path, "rb") as wf:
        raw = wf.readframes(wf.getnframes())
    return np.frombuffer(raw, dtype=np.int16).astype(np.float32) / 32768.0


# ─── Sintesis Efek Suara (SFX) & Musik Latar (BGM) ──────────────────────────

def make_whoosh(sr: int, dur: float = 0.45) -> np.ndarray:
    """Menyintesis efek sapuan udara (*whoosh*) lembut untuk transisi antar-adegan."""
    n = int(sr * dur)
    t = np.linspace(0, dur, n, endpoint=False)
    noise = np.random.randn(n).astype(np.float32)
    env = np.sin(np.pi * t / dur) ** 1.6

    freq = np.linspace(140.0, 520.0, n)
    phase = 2 * np.pi * np.cumsum(freq) / sr
    body = 0.25 * np.sin(phase)

    kernel = np.ones(9, dtype=np.float32) / 9.0
    soft_noise = np.convolve(noise, kernel, mode="same") * 0.22
    return ((body + soft_noise) * env).astype(np.float32)


def make_chime(sr: int, freq: float = 587.33, dur: float = 0.55) -> np.ndarray:
    """Menyintesis denting harmonik jernih (*chime*) saat kartu UI masuk ke layar."""
    n = int(sr * dur)
    t = np.linspace(0, dur, n, endpoint=False)
    env = np.exp(-t * 6.5) * (1.0 - np.exp(-t * 140.0))
    sig = (
        0.55 * np.sin(2 * np.pi * freq * t)
        + 0.28 * np.sin(2 * np.pi * freq * 1.5 * t)
        + 0.14 * np.sin(2 * np.pi * freq * 2.0 * t)
    )
    return (sig * env * 0.35).astype(np.float32)


def synth_bgm(sr: int, total_dur: float) -> Tuple[np.ndarray, np.ndarray]:
    """Menyintesis pad ambient stereo modern beserta arpeggio pluck & detak ritmis."""
    n = int(sr * total_dur)
    t = np.linspace(0, total_dur, n, endpoint=False)

    # Progresi akor D mayor / B minor: Bm7 -> Gmaj7 -> Dmaj7 -> Aadd9
    chords = [
        [246.94, 293.66, 369.99, 440.00],  # Bm7
        [196.00, 246.94, 293.66, 369.99],  # Gmaj7
        [293.66, 369.99, 440.00, 554.37],  # Dmaj7
        [220.00, 277.18, 329.63, 493.88],  # Aadd9
    ]
    chord_dur = 2.6
    pad_l = np.zeros(n, dtype=np.float32)
    pad_r = np.zeros(n, dtype=np.float32)

    # Pad hangat dengan stereo detune halus + sub-bass
    for idx in range(int(math.ceil(total_dur / chord_dur))):
        start_s = int(idx * chord_dur * sr)
        end_s = min(n, int((idx + 1) * chord_dur * sr))
        if start_s >= n:
            break
        seg_t = t[start_s:end_s] - (idx * chord_dur)
        seg_len = end_s - start_s
        env = np.minimum(1.0, seg_t / 0.25) * np.minimum(1.0, (chord_dur - seg_t) / 0.25)
        env = np.clip(env, 0.0, 1.0)
        notes = chords[idx % len(chords)]
        chord_l = np.zeros(seg_len, dtype=np.float32)
        chord_r = np.zeros(seg_len, dtype=np.float32)
        for f in notes:
            chord_l += np.sin(2 * np.pi * (f * 0.9985) * seg_t) * 0.16
            chord_r += np.sin(2 * np.pi * (f * 1.0015) * seg_t) * 0.16
        root = notes[0] / 2.0
        sub = np.sin(2 * np.pi * root * seg_t) * 0.22
        pad_l[start_s:end_s] += (chord_l + sub) * env
        pad_r[start_s:end_s] += (chord_r + sub) * env

    # Pluck ritmis ringan (115 BPM -> not seperdelapan)
    step = 0.2608
    arp_notes = [587.33, 739.99, 880.00, 1108.73, 880.00, 739.99]
    num_steps = int(total_dur / step)
    for i in range(num_steps):
        st = int(i * step * sr)
        dur_p = min(0.24, total_dur - i * step)
        if dur_p <= 0.02:
            break
        ln = int(dur_p * sr)
        pt = np.linspace(0, dur_p, ln, endpoint=False)
        penv = np.exp(-pt * 14.0) * (1.0 - np.exp(-pt * 220.0))
        freq = arp_notes[i % len(arp_notes)]
        pluck = np.sin(2 * np.pi * freq * pt) * penv * 0.11
        pan = 0.62 if i % 2 == 0 else 0.38
        end = min(n, st + ln)
        pad_l[st:end] += pluck[: end - st] * pan
        pad_r[st:end] += pluck[: end - st] * (1.0 - pan)

    # Kick lembut setiap ketukan seperempat
    for i in range(0, num_steps, 2):
        st = int(i * step * sr)
        ln = min(int(0.14 * sr), n - st)
        if ln <= 10:
            break
        kt = np.linspace(0, ln / sr, ln, endpoint=False)
        kfreq = 115.0 * np.exp(-kt * 28.0) + 46.0
        kphase = 2 * np.pi * np.cumsum(kfreq) / sr
        kick = np.sin(kphase) * np.exp(-kt * 22.0) * 0.16
        pad_l[st : st + ln] += kick
        pad_r[st : st + ln] += kick

    fade_in = np.minimum(1.0, t / 0.6)
    fade_out = np.minimum(1.0, (total_dur - t) / 1.4)
    master_env = np.clip(fade_in * fade_out, 0.0, 1.0)
    return (pad_l * master_env).astype(np.float32), (pad_r * master_env).astype(np.float32)


# ─── Perakitan Timeline & Master Audio Mix ──────────────────────────────────

def main() -> None:
    """Menjalankan generasi TTS, menyusun `timings.json`, dan melakukan mixing WAV."""
    os.makedirs(AUDIO_DIR, exist_ok=True)
    clips = asyncio.run(generate_tts())

    cursor = 0.35
    timeline: Dict[str, Dict[str, Any]] = {}
    for clip in clips:
        key = clip["key"]
        start_t = cursor
        end_t = start_t + clip["dur"] + SCENE_PAUSES[key]
        timeline[key] = {
            "start": round(start_t, 3),
            "vo_end": round(start_t + clip["dur"], 3),
            "end": round(end_t, 3),
            "start_frame": int(round(start_t * FPS)) + 1,
            "end_frame": int(round(end_t * FPS)) + 1,
            "text": clip["text"],
        }
        cursor = end_t

    total_dur = round(cursor, 2)
    total_frames = int(round(total_dur * FPS))
    meta = {
        "total_dur": total_dur,
        "total_frames": total_frames,
        "fps": FPS,
        "scenes": timeline,
    }
    timings_path = os.path.join(AUDIO_DIR, "timings.json")
    with open(timings_path, "w", encoding="utf-8") as f:
        json.dump(meta, f, indent=2, ensure_ascii=False)
    print(f"Total duration: {total_dur:.2f}s ({total_frames} frames @ {FPS}fps)")

    n = int(SAMPLE_RATE * total_dur)
    bgm_l, bgm_r = synth_bgm(SAMPLE_RATE, total_dur)
    vo_track = np.zeros(n, dtype=np.float32)
    sfx_l = np.zeros(n, dtype=np.float32)
    sfx_r = np.zeros(n, dtype=np.float32)
    duck_mask = np.ones(n, dtype=np.float32)

    whoosh = make_whoosh(SAMPLE_RATE, 0.42)
    chime_notes = [587.33, 659.25, 739.99, 880.00, 987.77, 1174.66]

    for idx, clip in enumerate(clips):
        st_s = int(timeline[clip["key"]]["start"] * SAMPLE_RATE)
        vo = read_wav_mono(clip["wav"])
        end_s = min(n, st_s + len(vo))
        vo_track[st_s:end_s] += vo[: end_s - st_s] * 1.12

        # Ducking BGM halus saat narasi aktif
        d_start = max(0, st_s - int(0.12 * SAMPLE_RATE))
        d_end = min(n, end_s + int(0.15 * SAMPLE_RATE))
        duck_mask[d_start:d_end] = 0.42

        if idx > 0:
            w_st = max(0, st_s - int(0.28 * SAMPLE_RATE))
            w_end = min(n, w_st + len(whoosh))
            sfx_l[w_st:w_end] += whoosh[: w_end - w_st] * 0.78
            sfx_r[w_st:w_end] += whoosh[: w_end - w_st] * 0.78

        ch = make_chime(SAMPLE_RATE, chime_notes[idx % len(chime_notes)], 0.55)
        c_st = max(0, st_s - int(0.08 * SAMPLE_RATE))
        c_end = min(n, c_st + len(ch))
        sfx_l[c_st:c_end] += ch[: c_end - c_st] * 0.72
        sfx_r[c_st:c_end] += ch[: c_end - c_st] * 0.72

    smooth_len = int(0.12 * SAMPLE_RATE)
    k_smooth = np.ones(smooth_len, dtype=np.float32) / smooth_len
    duck_smooth = np.convolve(duck_mask, k_smooth, mode="same")

    mix_l = bgm_l * 0.30 * duck_smooth + vo_track + sfx_l
    mix_r = bgm_r * 0.30 * duck_smooth + vo_track + sfx_r

    # Soft peak limiter agar bebas clipping
    peak = max(1e-5, float(np.max(np.abs(np.concatenate([mix_l, mix_r])))))
    if peak > 0.92:
        gain = 0.92 / peak
        mix_l *= gain
        mix_r *= gain

    stereo = np.stack([mix_l, mix_r], axis=1)
    pcm = np.clip(stereo * 32767.0, -32768, 32767).astype(np.int16)

    wav_out = os.path.join(AUDIO_DIR, "promo_audio.wav")
    with wave.open(wav_out, "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(SAMPLE_RATE)
        wf.writeframes(pcm.tobytes())
    print("SAVED AUDIO:", wav_out)


if __name__ == "__main__":
    main()
