/**
 * Utilitas Asisten AI & Dokter Daun
 * Berisi tipe percakapan, pengenalan suara browser (Web Speech API), sintesis suara
 * Bahasa Indonesia, kompresi foto daun berbasis Canvas, dan ekstraksi metrik warna daun.
 */

import { LeafColorMetrics } from "@/lib/agronomy-expert";

// ─── Types ──────────────────────────────────────────────────────────────────

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  imagePreview?: string;
  appliedCrop?: {
    cropName: string;
    phMin: number;
    phMax: number;
    moistureMin: number;
    moistureMax: number;
    tempMin: number;
    tempMax: number;
  };
}

export interface BrowserSpeechRecognitionEvent {
  results: ArrayLike<{
    isFinal: boolean;
    0: { transcript: string };
  }>;
}

export interface BrowserSpeechRecognition {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((e: BrowserSpeechRecognitionEvent) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

// ─── Constants & Quick Prompts ──────────────────────────────────────────────

export const QUICK_CROPS = [
  "Cabai",
  "Tomat",
  "Padi",
  "Bawang Merah",
  "Jagung",
  "Melon",
  "Durian",
  "Anggur",
  "Sawit",
  "Stroberi",
];

export function buildQuickTopics(activeCropLabel: string) {
  return [
    {
      label: "Jadwal & Dosis Pupuk",
      prompt: `Apa rekomendasi jadwal dan dosis pupuk terbaik untuk tanaman ${activeCropLabel}?`,
    },
    {
      label: "Atasi Daun Keriting & Hama",
      prompt: `Bagaimana cara mengatasi hama kutu kebul, thrips, dan daun keriting pada ${activeCropLabel}?`,
    },
    {
      label: "Cegah Bunga/Buah Rontok",
      prompt: `Bagaimana cara mencegah bunga dan bakal buah ${activeCropLabel} agar tidak rontok?`,
    },
    {
      label: "Obati Layu & Busuk Buah",
      prompt: `Bagaimana cara mengatasi penyakit layu dan busuk buah/patek pada ${activeCropLabel}?`,
    },
    {
      label: "Cek Kesehatan Tanah Live",
      prompt: `Evaluasi kondisi sensor tanah saya sekarang untuk tanaman ${activeCropLabel}, apakah perlu kapur dolomit atau penyiraman?`,
    },
  ];
}

// ─── Speech Synthesis Helpers ───────────────────────────────────────────────

export function stripMarkdownForSpeech(text: string): string {
  return text
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/^[#>-]+\s*/gm, "")
    .replace(/\n+/g, ". ");
}

export function speakIndonesian(text: string): void {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel();
  const utter = new SpeechSynthesisUtterance(stripMarkdownForSpeech(text));
  utter.lang = "id-ID";
  utter.rate = 1.02;
  const voices = window.speechSynthesis.getVoices();
  const idVoice = voices.find((v) => v.lang.toLowerCase().startsWith("id"));
  if (idVoice) utter.voice = idVoice;
  window.speechSynthesis.speak(utter);
}

// ─── Leaf Image Compression & Color Analysis ────────────────────────────────

export function analyzeAndCompressLeafImage(
  file: File
): Promise<{ dataUrl: string; metrics: LeafColorMetrics }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Gagal membaca file foto."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Format gambar tidak didukung."));
      img.onload = () => {
        const maxSide = 512;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));

        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Canvas tidak tersedia."));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);

        // Analisis piksel bagian tengah daun (mengurangi background pinggir)
        const x0 = Math.floor(w * 0.15);
        const y0 = Math.floor(h * 0.15);
        const sw = Math.max(1, Math.floor(w * 0.7));
        const sh = Math.max(1, Math.floor(h * 0.7));
        const pixels = ctx.getImageData(x0, y0, sw, sh).data;

        let green = 0;
        let yellow = 0;
        let brown = 0;
        let white = 0;
        let total = 0;

        for (let i = 0; i < pixels.length; i += 16) {
          const r = pixels[i];
          const g = pixels[i + 1];
          const b = pixels[i + 2];
          total++;

          if (r > 195 && g > 195 && b > 185) {
            white++;
          } else if (g > r * 1.08 && g > b * 1.15 && g > 45) {
            green++;
          } else if (r > 130 && g > 115 && b < 100 && Math.abs(r - g) < 55) {
            yellow++;
          } else if (r > g * 1.08 && r > 60 && b < 110) {
            brown++;
          }
        }

        const denom = Math.max(1, total);
        const metrics: LeafColorMetrics = {
          greenPct: (green / denom) * 100,
          yellowPct: (yellow / denom) * 100,
          brownPct: (brown / denom) * 100,
          whitePct: (white / denom) * 100,
        };

        const dataUrl = canvas.toDataURL("image/jpeg", 0.72);
        resolve({ dataUrl, metrics });
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
