"""Generator Tekstur Kartu UI Frosted Glass (v3) — Smart Soil Monitoring IoT.

Modul ini merender seluruh aset kartu antarmuka bergaya *frosted glassmorphism*
(2× *supersampled anti-aliasing* via Lanczos resampling) yang dipetakan ke plane
3D di dalam adegan animasi promosi Blender (`create_promo_animation.py`).

Prasyarat:
    - Python packages : `Pillow` (`PIL`), `numpy`
    - Font sistem     : Segoe UI (`segoeuib.ttf`, `seguisb.ttf`, `segoeui.ttf`)
                        dengan fallback otomatis ke font default PIL

Output:
    - `blender/textures_v3/s1_headline.png`, `s1_prob_ph.png`, `s1_prob_dms.png`, `s1_prob_manual.png`
    - `blender/textures_v3/s2_tenang.png`, `s2_logo.png`
    - `blender/textures_v3/s3_title.png`, `s3_card_ph.png`, `s3_card_dms.png`, `s3_card_temp.png`
    - `blender/textures_v3/s4_spotlight.png`
    - `blender/textures_v3/s5_ribet.png`, `s5_otomatis.png`
    - `blender/textures_v3/s6_outro.png`

Cara Menjalankan:
    python blender/generate_ui_textures.py
"""

from __future__ import annotations

import math
import os
from typing import Optional, Sequence, Tuple, Union

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

# ─── Konstanta Direktori & Tipografi ────────────────────────────────────────

BASE_DIR: str = os.path.dirname(os.path.abspath(__file__))
OUT_DIR: str = os.path.join(BASE_DIR, "textures_v3")

FONT_BOLD: str = r"C:\Windows\Fonts\segoeuib.ttf"
FONT_SEMI: str = r"C:\Windows\Fonts\seguisb.ttf"
FONT_REG: str = r"C:\Windows\Fonts\segoeui.ttf"

RGBColor = Tuple[int, int, int]
RGBAColor = Tuple[int, int, int, int]
FontType = Union[ImageFont.FreeTypeFont, ImageFont.ImageFont]


# ─── Utilitas Font, Supersampling, & Komponen Grafis ────────────────────────

def get_font(path: str, size: int) -> FontType:
    """Memuat font TrueType pada ukuran tertentu dengan fallback aman."""
    try:
        return ImageFont.truetype(path, size)
    except Exception:
        try:
            return ImageFont.truetype(FONT_BOLD, size)
        except Exception:
            return ImageFont.load_default()


def save_aa(img: Image.Image, name: str, scale: int = 2) -> None:
    """Menyimpan gambar PNG dengan downsampling Lanczos untuk tepi ekstra halus."""
    os.makedirs(OUT_DIR, exist_ok=True)
    if scale > 1:
        img = img.resize(
            (img.width // scale, img.height // scale),
            Image.Resampling.LANCZOS,
        )
    img.save(os.path.join(OUT_DIR, name))


def draw_frosted_glass_card(
    w: int,
    h: int,
    tint: RGBColor = (14, 24, 44),
    accent: RGBColor = (16, 185, 129),
    radius: int = 64,
    border_w: int = 4,
    alpha_base: int = 178,
) -> Tuple[Image.Image, ImageDraw.ImageDraw]:
    """Membuat kanvas kartu *frosted-glass* semi-transparan dengan kilau spekular."""
    mask = Image.new("L", (w, h), 0)
    mdraw = ImageDraw.Draw(mask)
    mdraw.rounded_rectangle([12, 12, w - 12, h - 12], radius=radius, fill=255)

    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    nx = xx / max(1, w)
    ny = yy / max(1, h)
    diag = (1.0 - nx) * 0.55 + (1.0 - ny) * 0.45

    rng = np.random.default_rng(42 + w + h)
    grain = rng.normal(0.0, 6.0, (h // 4, w // 4)).astype(np.float32)
    grain_img = Image.fromarray(
        np.clip(grain + 128, 0, 255).astype(np.uint8),
        mode="L",
    ).resize((w, h), Image.Resampling.BILINEAR)
    grain_arr = (np.array(grain_img, dtype=np.float32) - 128.0) * 0.55

    sheen_dist = np.abs((nx * 0.72 + ny * 0.52) - 0.34)
    sheen = np.exp(-((sheen_dist / 0.14) ** 2)) * 28.0
    glow_spot = np.exp(-(((nx - 0.82) ** 2) / 0.18 + ((ny - 0.18) ** 2) / 0.25)) * 0.28

    r = np.clip(tint[0] + diag * 24.0 + sheen + glow_spot * accent[0] + grain_arr, 0, 255)
    g = np.clip(tint[1] + diag * 28.0 + sheen + glow_spot * accent[1] + grain_arr, 0, 255)
    b = np.clip(tint[2] + diag * 34.0 + sheen + glow_spot * accent[2] + grain_arr, 0, 255)
    a = np.clip(alpha_base + diag * 26.0 + sheen * 0.6, 0, 232)

    rgba = np.stack([r, g, b, a], axis=-1).astype(np.uint8)
    card = Image.fromarray(rgba, mode="RGBA")

    img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    img.paste(card, (0, 0), mask)

    glow_layer = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    gdraw = ImageDraw.Draw(glow_layer)
    gdraw.rounded_rectangle(
        [12, 12, w - 12, h - 12],
        radius=radius,
        outline=(accent[0], accent[1], accent[2], 130),
        width=10,
    )
    glow_layer = glow_layer.filter(ImageFilter.GaussianBlur(radius=8))
    img = Image.alpha_composite(glow_layer, img)

    draw = ImageDraw.Draw(img)
    draw.rounded_rectangle(
        [12, 12, w - 12, h - 12],
        radius=radius,
        outline=(accent[0], accent[1], accent[2], 200),
        width=border_w,
    )
    draw.rounded_rectangle(
        [18, 18, w - 18, h - 18],
        radius=radius - 6,
        outline=(255, 255, 255, 62),
        width=3,
    )
    return img, draw


def draw_pill(
    draw: ImageDraw.ImageDraw,
    xy: Tuple[int, int],
    text: str,
    bg: RGBAColor,
    fg: RGBAColor,
    font: FontType,
    pad_x: int = 34,
    pad_y: int = 14,
    outline: Optional[RGBAColor] = None,
) -> Tuple[int, int]:
    """Menggambar lencana kapsul (*pill badge*) mulai dari koordinat kiri-atas `xy`."""
    bbox = draw.textbbox((0, 0), text, font=font)
    tw, th = bbox[2] - bbox[0], bbox[3] - bbox[1]
    x, y = xy
    w_box = tw + pad_x * 2
    h_box = th + pad_y * 2
    draw.rounded_rectangle(
        [x, y, x + w_box, y + h_box],
        radius=h_box // 2,
        fill=bg,
        outline=outline,
        width=3 if outline else 0,
    )
    draw.text((x + pad_x - bbox[0], y + pad_y - bbox[1]), text, fill=fg, font=font)
    return w_box, h_box


def draw_centered_pill(
    draw: ImageDraw.ImageDraw,
    cx: int,
    y: int,
    text: str,
    bg: RGBAColor,
    fg: RGBAColor,
    font: FontType,
    pad_x: int = 44,
    pad_y: int = 16,
    outline: Optional[RGBAColor] = None,
) -> Tuple[int, int]:
    """Menggambar lencana kapsul (*pill badge*) tepat di tengah sumbu horizontal `cx`."""
    bbox = draw.textbbox((0, 0), text, font=font)
    tw, th = bbox[2] - bbox[0], bbox[3] - bbox[1]
    w_box = tw + pad_x * 2
    h_box = th + pad_y * 2
    x = cx - w_box // 2
    draw.rounded_rectangle(
        [x, y, x + w_box, y + h_box],
        radius=h_box // 2,
        fill=bg,
        outline=outline,
        width=3 if outline else 0,
    )
    draw.text((x + pad_x - bbox[0], y + pad_y - bbox[1]), text, fill=fg, font=font)
    return w_box, h_box


def draw_centered_text(
    draw: ImageDraw.ImageDraw,
    cx: int,
    y: int,
    text: str,
    font: FontType,
    fill: RGBAColor,
) -> None:
    """Menggambar teks rata tengah secara presisi terhadap titik tengah `cx`."""
    bbox = draw.textbbox((0, 0), text, font=font)
    tw = bbox[2] - bbox[0]
    draw.text((cx - tw // 2 - bbox[0], y - bbox[1]), text, font=font, fill=fill)


def draw_sparkline(
    draw: ImageDraw.ImageDraw,
    x: int,
    y: int,
    w: int,
    h: int,
    points: Sequence[float],
    color: RGBAColor = (16, 185, 129, 255),
    width: int = 11,
) -> None:
    """Menggambar kurva mini (*sparkline*) bercahaya dengan titik indikator ujung."""
    min_p, max_p = min(points), max(points)
    span = max(0.001, max_p - min_p)
    coords = []
    for i, p in enumerate(points):
        px = x + (i / (len(points) - 1)) * w
        py = y + h - ((p - min_p) / span) * h
        coords.append((px, py))

    glow_col = (color[0], color[1], color[2], 85)
    draw.line(coords, fill=glow_col, width=width + 16, joint="curve")
    draw.line(coords, fill=color, width=width, joint="curve")
    lx, ly = coords[-1]
    draw.ellipse(
        [lx - 15, ly - 15, lx + 15, ly + 15],
        fill=color,
        outline=(255, 255, 255, 255),
        width=5,
    )


def draw_ring_gauge(
    draw: ImageDraw.ImageDraw,
    cx: int,
    cy: int,
    r: int,
    pct: float,
    stroke: int = 46,
    track: RGBAColor = (30, 41, 59, 175),
    active: RGBAColor = (16, 185, 129, 255),
) -> None:
    """Menggambar *circular progress ring gauge* dengan ujung membulat."""
    bbox = [cx - r, cy - r, cx + r, cy + r]
    draw.arc(bbox, 0, 360, fill=track, width=stroke)
    end_angle = -90 + (pct / 100.0) * 360.0
    draw.arc(bbox, -90, end_angle, fill=active, width=stroke)
    rad = math.radians(end_angle)
    ex = cx + (r - stroke / 2) * math.cos(rad)
    ey = cy + (r - stroke / 2) * math.sin(rad)
    cap_r = stroke / 2
    draw.ellipse([ex - cap_r, ey - cap_r, ex + cap_r, ey + cap_r], fill=active)


def draw_logo_mark(
    draw: ImageDraw.ImageDraw,
    cx: int,
    cy: int,
    r: int,
    stroke: int = 28,
) -> None:
    """Menggambar simbol identitas lingkaran ganda Smart Soil Monitoring IoT."""
    bbox = [cx - r, cy - r, cx + r, cy + r]
    draw.arc(bbox, -60, 220, fill=(16, 185, 129, 255), width=stroke)
    draw.arc(bbox, 235, 285, fill=(56, 189, 248, 255), width=stroke)
    draw.ellipse(
        [cx - r * 0.28, cy - r * 0.28, cx + r * 0.28, cy + r * 0.28],
        fill=(16, 185, 129, 255),
    )


# ─── Generator Aset Per Adegan (Scene 1 – Scene 6) ──────────────────────────

def make_scene1() -> None:
    """Merender headline pembuka dan 3 kartu masalah lapangan (Scene 1)."""
    img = Image.new("RGBA", (1800, 740), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    draw_centered_pill(
        draw, 900, 36, "MASALAH DI LAHAN",
        (245, 158, 11, 55), (253, 224, 71, 255),
        get_font(FONT_BOLD, 42), pad_x=48, pad_y=16, outline=(251, 191, 36, 190),
    )
    draw_centered_text(draw, 900, 168, "Masih cek pH tanah", get_font(FONT_BOLD, 126), (255, 255, 255, 255))
    draw_centered_text(draw, 900, 326, "secara manual?", get_font(FONT_BOLD, 132), (251, 191, 36, 255))
    draw_centered_text(draw, 900, 520, "Data tercecer, telat tahu saat tanah bermasalah.", get_font(FONT_SEMI, 50), (203, 213, 225, 255))
    save_aa(img, "s1_headline.png")

    img, draw = draw_frosted_glass_card(1260, 360, tint=(32, 24, 18), accent=(245, 158, 11), alpha_base=182)
    draw.ellipse([64, 64, 96, 96], fill=(251, 191, 36, 255))
    draw.text((122, 52), "pH TANAH TIDAK TERPANTAU", fill=(226, 232, 240, 255), font=get_font(FONT_SEMI, 40))
    draw.text((64, 150), "5.2 pH", fill=(255, 255, 255, 255), font=get_font(FONT_BOLD, 122))
    draw_pill(
        draw, (760, 178), "TERLALU ASAM",
        (245, 158, 11, 65), (253, 224, 71, 255),
        get_font(FONT_BOLD, 38), pad_x=38, pad_y=16, outline=(251, 191, 36, 180),
    )
    save_aa(img, "s1_prob_ph.png")

    img, draw = draw_frosted_glass_card(1260, 360, tint=(36, 16, 28), accent=(244, 63, 94), alpha_base=182)
    draw.ellipse([64, 64, 96, 96], fill=(251, 113, 133, 255))
    draw.text((122, 52), "KELEMBAPAN TANAH DROP", fill=(226, 232, 240, 255), font=get_font(FONT_SEMI, 40))
    draw.text((64, 150), "24 %", fill=(255, 255, 255, 255), font=get_font(FONT_BOLD, 122))
    draw_pill(
        draw, (760, 178), "TANAH KERING",
        (244, 63, 94, 65), (253, 164, 175, 255),
        get_font(FONT_BOLD, 38), pad_x=38, pad_y=16, outline=(251, 113, 133, 180),
    )
    save_aa(img, "s1_prob_dms.png")

    img, draw = draw_frosted_glass_card(1260, 320, tint=(18, 28, 48), accent=(148, 163, 184), alpha_base=182)
    draw_centered_text(draw, 630, 68, "TANPA RIWAYAT & NOTIFIKASI", get_font(FONT_SEMI, 38), (148, 163, 184, 255))
    draw_centered_text(draw, 630, 146, "Harus turun ke lahan setiap hari", get_font(FONT_BOLD, 58), (248, 250, 252, 255))
    save_aa(img, "s1_prob_manual.png")


def make_scene2() -> None:
    """Merender teks transisi solusi dan kartu logo utama Smart Soil (Scene 2)."""
    img = Image.new("RGBA", (1800, 420), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    draw_centered_text(draw, 900, 110, "Tenang, kini ada...", get_font(FONT_BOLD, 126), (226, 232, 240, 255))
    save_aa(img, "s2_tenang.png")

    img, draw = draw_frosted_glass_card(1720, 960, tint=(10, 24, 38), accent=(16, 185, 129), radius=84, border_w=5, alpha_base=168)
    draw_logo_mark(draw, 860, 215, 118, stroke=28)
    draw_centered_text(draw, 860, 390, "Smart Soil", get_font(FONT_BOLD, 172), (255, 255, 255, 255))
    draw_centered_text(draw, 860, 585, "Monitoring IoT", get_font(FONT_BOLD, 118), (52, 211, 153, 255))
    draw_centered_pill(
        draw, 860, 765,
        "ESP32  ·  MODEM 4G  ·  TENAGA SURYA",
        (16, 185, 129, 48), (167, 243, 208, 255),
        get_font(FONT_BOLD, 38), pad_x=52, pad_y=18, outline=(52, 211, 153, 170),
    )
    save_aa(img, "s2_logo.png")


def make_scene3() -> None:
    """Merender judul dan 3 kartu sensor utama lengkap dengan sparkline (Scene 3)."""
    img = Image.new("RGBA", (1800, 340), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    draw_centered_text(draw, 900, 30, "3 Sensor Tanah Real-Time", get_font(FONT_BOLD, 110), (255, 255, 255, 255))
    draw_centered_text(draw, 900, 184, "Arsitektur Driver Modular · Akurat & Terkalibrasi", get_font(FONT_SEMI, 48), (167, 243, 208, 255))
    save_aa(img, "s3_title.png")

    # Kartu A: Soil pH
    img, draw = draw_frosted_glass_card(1640, 440, tint=(10, 26, 38), accent=(16, 185, 129), alpha_base=178)
    draw.ellipse([66, 62, 98, 94], fill=(16, 185, 129, 255))
    draw.text((122, 48), "SOIL pH  ·  SENSOR pH TANAH", fill=(203, 213, 225, 255), font=get_font(FONT_SEMI, 40))
    draw_pill(draw, (1330, 44), "ONLINE", (16, 185, 129, 55), (110, 231, 183, 255), get_font(FONT_BOLD, 34), pad_x=36, pad_y=12, outline=(52, 211, 153, 160))
    draw.text((66, 148), "6.52", fill=(255, 255, 255, 255), font=get_font(FONT_BOLD, 150))
    draw.text((410, 222), "pH", fill=(148, 163, 184, 255), font=get_font(FONT_SEMI, 54))
    draw_pill(draw, (66, 330), "NETRAL · OPTIMAL", (16, 185, 129, 50), (110, 231, 183, 255), get_font(FONT_BOLD, 34), pad_x=32, pad_y=12, outline=(52, 211, 153, 140))
    draw_sparkline(draw, 780, 160, 770, 200, [6.2, 6.3, 6.42, 6.36, 6.48, 6.55, 6.50, 6.52], color=(52, 211, 153, 255))
    save_aa(img, "s3_card_ph.png")

    # Kartu B: Soil Moisture DMS
    img, draw = draw_frosted_glass_card(1640, 440, tint=(10, 24, 44), accent=(14, 165, 233), alpha_base=178)
    draw.ellipse([66, 62, 98, 94], fill=(56, 189, 248, 255))
    draw.text((122, 48), "SOIL MOISTURE  ·  SENSOR DMS", fill=(203, 213, 225, 255), font=get_font(FONT_SEMI, 40))
    draw_pill(draw, (1330, 44), "ONLINE", (14, 165, 233, 55), (125, 211, 252, 255), get_font(FONT_BOLD, 34), pad_x=36, pad_y=12, outline=(56, 189, 248, 160))
    draw.text((66, 148), "58.2", fill=(255, 255, 255, 255), font=get_font(FONT_BOLD, 150))
    draw.text((420, 222), "%", fill=(148, 163, 184, 255), font=get_font(FONT_SEMI, 54))
    draw_pill(draw, (66, 330), "NORMAL · TERKALIBRASI", (14, 165, 233, 50), (125, 211, 252, 255), get_font(FONT_BOLD, 34), pad_x=32, pad_y=12, outline=(56, 189, 248, 140))
    draw_sparkline(draw, 780, 160, 770, 200, [52, 54, 53.5, 56, 57.5, 58.8, 58.0, 58.2], color=(56, 189, 248, 255))
    save_aa(img, "s3_card_dms.png")

    # Kartu C: DS18B20 Waterproof
    img, draw = draw_frosted_glass_card(1640, 440, tint=(26, 22, 34), accent=(245, 158, 11), alpha_base=178)
    draw.ellipse([66, 62, 98, 94], fill=(251, 191, 36, 255))
    draw.text((122, 48), "SUHU TANAH  ·  DS18B20 WATERPROOF", fill=(203, 213, 225, 255), font=get_font(FONT_SEMI, 40))
    draw_pill(draw, (1330, 44), "1-WIRE", (245, 158, 11, 55), (253, 224, 71, 255), get_font(FONT_BOLD, 34), pad_x=36, pad_y=12, outline=(251, 191, 36, 160))
    draw.text((66, 148), "28.4", fill=(255, 255, 255, 255), font=get_font(FONT_BOLD, 150))
    draw.text((420, 222), "°C", fill=(148, 163, 184, 255), font=get_font(FONT_SEMI, 54))
    draw_pill(draw, (66, 330), "SUHU OPTIMAL", (245, 158, 11, 50), (253, 224, 71, 255), get_font(FONT_BOLD, 34), pad_x=32, pad_y=12, outline=(251, 191, 36, 140))
    draw_sparkline(draw, 780, 160, 770, 200, [27.5, 27.9, 28.1, 28.6, 28.3, 28.5, 28.4, 28.4], color=(251, 191, 36, 255))
    save_aa(img, "s3_card_temp.png")


def make_scene4() -> None:
    """Merender kartu sorotan kemandirian energi surya & koneksi 4G (Scene 4)."""
    img, draw = draw_frosted_glass_card(1660, 2060, tint=(10, 20, 38), accent=(16, 185, 129), radius=82, border_w=5, alpha_base=182)
    draw_centered_pill(draw, 830, 90, "MANDIRI ENERGI & KONEKSI", (16, 185, 129, 50), (110, 231, 183, 255), get_font(FONT_BOLD, 38), pad_x=44, pad_y=14, outline=(52, 211, 153, 160))
    draw_centered_text(draw, 830, 200, "Pantau dari mana saja", get_font(FONT_BOLD, 96), (255, 255, 255, 255))
    draw_centered_text(draw, 830, 325, "Panel Surya 10 Wp · Baterai 12V 7Ah · Modem 4G", get_font(FONT_SEMI, 44), (167, 243, 208, 255))

    cx, cy = 830, 815
    draw_ring_gauge(draw, cx, cy, 310, 92, stroke=48, track=(30, 41, 59, 175), active=(16, 185, 129, 255))
    draw_centered_text(draw, cx, cy - 102, "92%", get_font(FONT_BOLD, 168), (255, 255, 255, 255))
    draw_centered_text(draw, cx, cy + 92, "Indeks Kesehatan Tanah", get_font(FONT_SEMI, 42), (110, 231, 183, 255))

    rows = [
        ("Panel Surya 10 Wp + SCC PWM", "CHARGING · 12.60 V", (251, 191, 36, 255)),
        ("Baterai 12V 7Ah + DC-DC 5V", "83% · AKTIF 24 JAM", (52, 211, 153, 255)),
        ("Modem 4G LTE + Supabase Cloud", "LIVE SYNC · PWA HP", (56, 189, 248, 255)),
    ]
    ry = 1260
    for label, val, col in rows:
        draw.rounded_rectangle([96, ry, 1564, ry + 195], radius=40, fill=(15, 28, 52, 185), outline=(255, 255, 255, 48), width=3)
        draw.ellipse([148, ry + 78, 184, ry + 114], fill=col)
        draw.text((220, ry + 46), label, fill=(248, 250, 252, 255), font=get_font(FONT_BOLD, 44))
        draw.text((220, ry + 112), val, fill=col, font=get_font(FONT_SEMI, 36))
        ry += 235

    save_aa(img, "s4_spotlight.png")


def make_scene5() -> None:
    """Merender tipografi kinetik transformasi 'Dari ribet.' -> 'Jadi otomatis.' (Scene 5)."""
    img = Image.new("RGBA", (1800, 520), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    draw_centered_text(draw, 900, 140, "Dari ribet.", get_font(FONT_BOLD, 182), (203, 213, 225, 255))
    save_aa(img, "s5_ribet.png")

    img = Image.new("RGBA", (1800, 620), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    draw_centered_text(draw, 900, 85, "Jadi otomatis.", get_font(FONT_BOLD, 174), (52, 211, 153, 255))
    draw_centered_pill(
        draw, 900, 355,
        "SOIL-001  ·  LIVE REAL-TIME",
        (16, 185, 129, 55), (167, 243, 208, 255),
        get_font(FONT_BOLD, 42), pad_x=52, pad_y=18, outline=(52, 211, 153, 185),
    )
    save_aa(img, "s5_otomatis.png")


def make_scene6() -> None:
    """Merender kartu penutup Call-to-Action beserta URL aplikasi produksi (Scene 6)."""
    img, draw = draw_frosted_glass_card(1760, 1220, tint=(10, 22, 38), accent=(16, 185, 129), radius=86, border_w=5, alpha_base=172)
    draw_logo_mark(draw, 880, 220, 122, stroke=28)
    draw_centered_text(draw, 880, 398, "Smart Soil", get_font(FONT_BOLD, 168), (255, 255, 255, 255))
    draw_centered_text(draw, 880, 588, "Monitoring IoT", get_font(FONT_BOLD, 114), (52, 211, 153, 255))
    draw_centered_text(draw, 880, 770, "Pertanian cerdas di genggaman Anda.", get_font(FONT_SEMI, 54), (226, 232, 240, 255))
    draw_centered_pill(
        draw, 880, 900,
        "smart-soil-monitoring-iot.vercel.app",
        (10, 18, 34, 225), (52, 211, 153, 255),
        get_font(FONT_BOLD, 44), pad_x=58, pad_y=24, outline=(52, 211, 153, 195),
    )
    draw_centered_text(draw, 880, 1075, "PWA Ready  ·  Android & Desktop  ·  Supabase Cloud", get_font(FONT_SEMI, 38), (148, 163, 184, 255))
    save_aa(img, "s6_outro.png")


# ─── Entry Point Utama ──────────────────────────────────────────────────────

def generate_all_textures() -> None:
    """Menjalankan pembuatan seluruh tekstur UI Scene 1 hingga Scene 6."""
    os.makedirs(OUT_DIR, exist_ok=True)
    make_scene1()
    make_scene2()
    make_scene3()
    make_scene4()
    make_scene5()
    make_scene6()
    print("Generated all v3 frosted-glass centered UI textures in:", OUT_DIR)


if __name__ == "__main__":
    generate_all_textures()
