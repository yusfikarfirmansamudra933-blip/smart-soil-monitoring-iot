"use client";

/**
 * Komponen: LandingPageView
 * Halaman landing komersial agritech Smart Soil Monitoring IoT untuk pengunjung
 * sebelum login (`!session`). Menampilkan keunggulan hardware ESP32-S3 N16R8,
 * Edge AI PSRAM, perbandingan Paket Dasar vs Paket Pro, FAQ Petani, dan CTA WhatsApp.
 */

import React, { useState } from "react";
import {
  Activity,
  ArrowRight,
  BatteryCharging,
  BellRing,
  Bot,
  Camera,
  Check,
  ChevronDown,
  Copy,
  Cpu,
  Droplets,
  FileSpreadsheet,
  FileText,
  Layers,
  LockOpen,
  MessageCircle,
  Moon,
  Radio,
  ShieldCheck,
  Sprout,
  Sun,
  Thermometer,
  Wifi,
  Zap,
} from "lucide-react";

import {
  buildAdminWhatsappOrderMessage,
  buildAdminWhatsappOrderUrl,
} from "@/lib/commercial-utils";
import { SmkTeknikPalBrand } from "@/components/common/SmkTeknikPalBrand";

interface LandingPageViewProps {
  onOpenAuth: (defaultMode?: "login" | "register") => void;
  darkMode?: boolean;
  onToggleDarkMode?: () => void;
}

interface FaqItem {
  id: string;
  question: string;
  answer: string;
}

const FAQ_ITEMS: FaqItem[] = [
  {
    id: "claim-pin",
    question:
      "Bagaimana cara klaim dan mengaktifkan alat baru dengan PIN 6 digit?",
    answer:
      "Setiap unit Smart Soil Station dikirim dengan stiker Device ID (misalnya SOIL-002) dan PIN Aktivasi 6 digit. Cukup daftar akun gratis, klik '+ Klaim Alat Baru' di dashboard, lalu masukkan Device ID dan PIN 6 digit tersebut. Perangkat langsung terhubung ke akun Anda dan bonus Paket Pro gratis 90 hari otomatis aktif.",
  },
  {
    id: "wifi-or-4g",
    question:
      "Apakah di kebun harus ada jaringan WiFi, atau cukup menggunakan kartu SIM 4G?",
    answer:
      "Tidak perlu WiFi sama sekali. Stasiun Smart Soil menggunakan Modem 4G LTE terintegrasi sehingga dapat dipasang di tengah sawah, kebun dataran tinggi, maupun greenhouse terpencil. Sistem juga dilengkapi Active Buzzer otomatis yang berbunyi di lapangan jika sisa pulsa atau kuota 4G menipis di bawah batas aman.",
  },
  {
    id: "pro-expired",
    question:
      "Apa yang terjadi jika masa aktif Paket Pro gratis 90 hari sudah habis?",
    answer:
      "Alat Anda tidak akan mati atau terkunci. Perangkat otomatis beralih ke Paket Dasar (Gratis Selamanya), sehingga Anda tetap dapat memantau angka sensor live hari ini (pH tanah, kelembapan, suhu DS18B20, tegangan baterai 3S, dan kuota 4G), riwayat 24 jam, serta alarm batas dasar. Fitur analitik lanjutan (Asisten AI, Dokter Daun, Edge AI PSRAM, Kalender HST, Ekspor CSV/PDF, dan riwayat 7–30 hari) akan kembali aktif begitu Anda memperpanjang Paket Pro.",
  },
  {
    id: "renew-wa",
    question:
      "Bagaimana cara memperpanjang Paket Pro (Rp 75.000/bulan) via WhatsApp Admin?",
    answer:
      "Di dalam dashboard Anda, klik tombol hijau 'Perpanjang Paket Pro via WhatsApp Admin' pada banner atau kartu fitur Pro. Pesan WhatsApp otomatis terisi lengkap dengan Device ID dan email akun Anda. Admin akan memproses pembayaran (QRIS/Transfer) dan mengaktifkan masa berlaku Pro secara instan tanpa perlu menyentuh alat di kebun.",
  },
  {
    id: "solar-battery",
    question:
      "Seberapa awet baterai dan sistem tenaga surya CN3791 saat musim hujan?",
    answer:
      "Unit ditenagai oleh panel surya dengan kontroler MPPT CN3791 serta paket baterai 3S (11.1V–12.6V) yang dipantau presisi oleh 2× sensor INA226 (panel surya & baterai). Ketika cuaca mendung berkepanjangan, firmware ESP32-S3 otomatis mengaktifkan Adaptive Power Save (CPU 80 MHz + Modem-Sleep) sehingga stasiun tetap bertahan beberapa hari tanpa sinar matahari penuh.",
  },
];

const HARDWARE_FEATURES = [
  {
    icon: BatteryCharging,
    accent: "text-amber-500 bg-amber-500/15 border-amber-500/25",
    badge: "2× INA226 + CN3791 MPPT",
    title: "Tenaga Surya Mandiri & Akurat",
    description:
      "Panen daya panel surya diatur MPPT CN3791 ke baterai 3S dengan sekering proteksi. Dua sensor INA226 (I2C 0x40 & 0x41) membaca tegangan, arus, dan sisa jam baterai secara presisi.",
  },
  {
    icon: Radio,
    accent: "text-sky-500 bg-sky-500/15 border-sky-500/25",
    badge: "Modem 4G LTE + Buzzer",
    title: "Koneksi 4G + Buzzer Peringatan Pulsa",
    description:
      "Kirim telemetri dari lahan terpencil tanpa WiFi. Dilengkapi Active Buzzer yang otomatis berbunyi ketika sisa kuota atau pulsa kartu 4G menipis di bawah ambang minimum.",
  },
  {
    icon: Cpu,
    accent: "text-violet-500 bg-violet-500/15 border-violet-500/25",
    badge: "ESP32-S3 N16R8 • 8MB PSRAM",
    title: "Edge AI Prediksi Kekeringan Lokal",
    description:
      "Core 0 ESP32-S3 mengolah hingga 81.920 sampel di 8MB OPI PSRAM untuk menghitung laju penguapan (%/jam), prediksi jam kering, serta deteksi kabel probe kendor 10 Hz.",
  },
  {
    icon: Bot,
    accent: "text-emerald-500 bg-emerald-500/15 border-emerald-500/25",
    badge: "Asisten AI + Dokter Daun",
    title: "Konsultan Agronomi & Foto Daun",
    description:
      "Gabungkan data sensor pH & kelembapan aktual dengan foto gejala daun untuk mendapatkan diagnosis hama/defisiensi nutrisi dan takaran pupuk tepat guna.",
  },
  {
    icon: Thermometer,
    accent: "text-teal-500 bg-teal-500/15 border-teal-500/25",
    badge: "DS18B20 • Kapasitif • pH ADC",
    title: "Sensor Tanah Modular Industrial",
    description:
      "Mengukur suhu tanah DS18B20 Waterproof (1-Wire), kelembapan kapasitif anti-korosi, dan pH tanah analog ADC + DMS dengan arsitektur driver modular yang mudah dikalibrasi.",
  },
  {
    icon: Layers,
    accent: "text-indigo-500 bg-indigo-500/15 border-indigo-500/25",
    badge: "Multi-Blok Lahan",
    title: "Pantau Banyak Stasiun dalam 1 Akun",
    description:
      "Kelola SOIL-001, SOIL-002, hingga puluhan titik lahan dalam satu aplikasi web & PWA Android. Pindah antar kebun seketika dan klaim unit baru pakai PIN 6 digit.",
  },
];

const BASIC_FEATURES = [
  "Pantau angka sensor live hari ini (pH, kelembapan, suhu DS18B20)",
  "Pantau tegangan/arus baterai 3S, panel surya 2× INA226 & kuota 4G",
  "Status online ESP32-S3, sinyal modem 4G, & indikator Active Buzzer",
  "Riwayat grafik telemetri 24 jam terakhir",
  "Notifikasi alarm batas pH, kekeringan, & baterai rendah",
];

const PRO_FEATURES = [
  "Semua fitur Paket Dasar (monitoring live tanpa batas)",
  "Asisten AI Agronomi & Dokter Foto Daun otomatis",
  "Kartu Edge AI 8MB PSRAM (Evapotranspirasi & Deteksi Kabel Kendor)",
  "Kalender Tanam HST (Hari Setelah Tanam) & Jadwal Pupuk",
  "Riwayat grafik jangka panjang 7 Hari & 30 Hari + Ekspor CSV",
  "Cetak Laporan Kesehatan Lahan (PDF siap bagikan ke tim/mitra)",
];

export function LandingPageView({
  onOpenAuth,
  darkMode = true,
  onToggleDarkMode,
}: LandingPageViewProps) {
  const [openFaqId, setOpenFaqId] = useState<string>("claim-pin");
  const [showWaFallback, setShowWaFallback] = useState(false);
  const [copiedOrderText, setCopiedOrderText] = useState(false);

  const orderUrl = buildAdminWhatsappOrderUrl(
    "Smart Soil Station (ESP32-S3 + Solar + 4G) + Paket Pro"
  );
  const proOrderUrl = buildAdminWhatsappOrderUrl(
    "Smart Soil Station + Paket Pro (Gratis 90 Hari)"
  );
  const fallbackOrderMessage = buildAdminWhatsappOrderMessage(
    "Smart Soil Station (ESP32-S3 + Solar + 4G) + Paket Pro"
  );

  const handleOrderFallbackClick = () => {
    setShowWaFallback(true);
    const target = document.getElementById("hubungi-admin");
    if (target) {
      target.scrollIntoView({ behavior: "smooth" });
    }
  };

  const handleCopyFallback = async () => {
    try {
      await navigator.clipboard.writeText(fallbackOrderMessage);
      setCopiedOrderText(true);
      setTimeout(() => setCopiedOrderText(false), 2500);
    } catch {
      // Abaikan jika clipboard dibatasi browser
    }
  };

  return (
    <div className="min-h-screen flex flex-col text-slate-900 dark:text-slate-100">
      {/* ─── 1. Sticky Commercial Navbar ──────────────────────────────────────── */}
      <header className="sticky top-0 z-40 glass-surface border-b border-slate-200/70 dark:border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
          {/* Brand Logo */}
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center shadow-md shadow-emerald-600/25 shrink-0">
              <Sprout className="w-5 h-5 text-white" />
            </div>
            <div className="min-w-0">
              <p className="font-extrabold text-sm sm:text-base tracking-tight text-slate-900 dark:text-white truncate">
                Smart Soil IoT
              </p>
              <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400 truncate">
                Stasiun Agronomi Cerdas
              </p>
            </div>
          </div>

          {/* Center Anchor Links (Desktop) */}
          <nav className="hidden md:flex items-center gap-6 text-xs font-semibold text-slate-600 dark:text-slate-300">
            <a
              href="#keunggulan"
              className="hover:text-emerald-600 dark:hover:text-emerald-400 transition"
            >
              Keunggulan Hardware
            </a>
            <a
              href="#paket"
              className="hover:text-emerald-600 dark:hover:text-emerald-400 transition"
            >
              Paket Langganan
            </a>
            <a
              href="#faq"
              className="hover:text-emerald-600 dark:hover:text-emerald-400 transition"
            >
              FAQ Petani
            </a>
          </nav>

          {/* Right Auth & Theme Actions */}
          <div className="flex items-center gap-2 shrink-0">
            {onToggleDarkMode && (
              <button
                type="button"
                onClick={onToggleDarkMode}
                aria-label="Ubah Tema Gelap atau Terang"
                className="p-2 rounded-xl bg-slate-100/90 dark:bg-slate-800/90 text-slate-700 dark:text-slate-200 border border-slate-200/80 dark:border-slate-700 hover:border-emerald-500/40 transition"
              >
                {darkMode ? (
                  <Sun className="w-4 h-4 text-amber-400" />
                ) : (
                  <Moon className="w-4 h-4 text-slate-700" />
                )}
              </button>
            )}

            <button
              type="button"
              onClick={() => onOpenAuth("login")}
              className="px-3.5 py-2 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-200 bg-slate-100/90 dark:bg-white/5 hover:bg-slate-200/80 dark:hover:bg-white/10 border border-slate-200/80 dark:border-white/10 transition"
            >
              Masuk
            </button>

            <button
              type="button"
              onClick={() => onOpenAuth("register")}
              className="px-4 py-2 rounded-xl text-xs font-extrabold text-white bg-emerald-600 hover:bg-emerald-500 shadow-md shadow-emerald-600/25 transition"
            >
              Daftar Gratis
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* ─── 2. Hero Section ──────────────────────────────────────────────── */}
        <section className="relative overflow-hidden py-12 sm:py-16 lg:py-20 px-4 sm:px-6 lg:px-8">
          <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            {/* Hero Copy */}
            <div className="lg:col-span-7 space-y-6">
              <div className="flex flex-wrap items-center gap-2">
                <SmkTeknikPalBrand variant="pill" />
                <div className="inline-flex flex-wrap items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-bold">
                  <Wifi className="w-3.5 h-3.5" />
                  <span>
                    IoT Agronomi Industrial • Tenaga Surya Mandiri • Koneksi 4G LTE
                  </span>
                </div>
              </div>

              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-slate-900 dark:text-white leading-[1.15]">
                Pantau Kesehatan Tanah &amp; Energi Lahan{" "}
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-emerald-500 to-sky-500">
                  Real-Time dari Kebun ke Ponsel Anda
                </span>
              </h1>

              <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-2xl">
                Stasiun <strong>Smart Soil Monitoring IoT</strong> menggabungkan
                otak <strong>ESP32-S3 N16R8</strong> (8MB OPI PSRAM Edge AI),{" "}
                <strong>Tenaga Surya CN3791 MPPT + 2× INA226</strong>,{" "}
                <strong>Modem 4G LTE + Active Buzzer Kuota</strong>, serta
                rangkaian sensor presisi{" "}
                <strong>
                  pH Tanah ADC &amp; DMS, Kelembapan Kapasitif, dan Suhu DS18B20
                  Waterproof
                </strong>
                . Siap beroperasi 24 jam tanpa kabel listrik maupun WiFi.
              </p>

              {/* Spec Pills */}
              <div className="flex flex-wrap gap-2">
                {[
                  "ESP32-S3 N16R8",
                  "CN3791 MPPT Solar",
                  "2× INA226 (0x40 & 0x41)",
                  "Modem 4G + Active Buzzer",
                  "DS18B20 + pH + Kapasitif",
                ].map((spec) => (
                  <span
                    key={spec}
                    className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-white/80 dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 border border-slate-200/80 dark:border-slate-700"
                  >
                    {spec}
                  </span>
                ))}
              </div>

              {/* Hero CTAs */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => onOpenAuth("login")}
                  className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-extrabold shadow-lg shadow-emerald-600/25 transition"
                >
                  <LockOpen className="w-4 h-4" />
                  Masuk / Aktivasi Alat
                  <ArrowRight className="w-4 h-4" />
                </button>

                {orderUrl ? (
                  <a
                    href={orderUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-white/90 dark:bg-slate-800/90 hover:bg-emerald-50 dark:hover:bg-slate-700 text-emerald-700 dark:text-emerald-300 text-sm font-extrabold border border-emerald-500/40 transition"
                  >
                    <MessageCircle className="w-4 h-4" />
                    Pesan Alat via WhatsApp
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={handleOrderFallbackClick}
                    className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-white/90 dark:bg-slate-800/90 hover:bg-emerald-50 dark:hover:bg-slate-700 text-emerald-700 dark:text-emerald-300 text-sm font-extrabold border border-emerald-500/40 transition"
                  >
                    <MessageCircle className="w-4 h-4" />
                    Pesan Alat via WhatsApp
                  </button>
                )}
              </div>

              <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
                Setiap pembelian unit baru mendapatkan{" "}
                <strong className="text-slate-700 dark:text-slate-200">
                  Gratis Paket Pro 90 Hari
                </strong>{" "}
                langsung saat klaim PIN 6 digit.
              </p>
            </div>

            {/* Hero Hardware Telemetry Showcase Card */}
            <div className="lg:col-span-5">
              <div className="rounded-2xl border border-slate-200/80 dark:border-slate-700/80 p-5 sm:p-6 space-y-4 shadow-xl">
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200/70 dark:border-white/10">
                  <div className="flex items-center gap-2.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
                    <div>
                      <p className="text-xs font-extrabold text-slate-900 dark:text-white">
                        Arsitektur Node SOIL-001
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Pratinjau Panel Stasiun Agronomi
                      </p>
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
                    PRO TRIAL 90 HR
                  </span>
                </div>

                {/* Mock Telemetry Showcase Grid */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="p-3.5 rounded-xl border border-slate-200/70 dark:border-slate-700/70 space-y-1">
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                      <Activity className="w-3.5 h-3.5 text-emerald-500" />
                      pH Tanah (ADC+DMS)
                    </span>
                    <p className="text-lg font-extrabold text-slate-900 dark:text-white">
                      6.5 <span className="text-xs font-semibold text-emerald-500">Optimal</span>
                    </p>
                  </div>

                  <div className="p-3.5 rounded-xl border border-slate-200/70 dark:border-slate-700/70 space-y-1">
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                      <Droplets className="w-3.5 h-3.5 text-sky-500" />
                      Kelembapan Kapasitif
                    </span>
                    <p className="text-lg font-extrabold text-slate-900 dark:text-white">
                      64% <span className="text-xs font-semibold text-sky-500">Lembap</span>
                    </p>
                  </div>

                  <div className="p-3.5 rounded-xl border border-slate-200/70 dark:border-slate-700/70 space-y-1">
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                      <Thermometer className="w-3.5 h-3.5 text-amber-500" />
                      Suhu DS18B20
                    </span>
                    <p className="text-lg font-extrabold text-slate-900 dark:text-white">
                      27.4°C
                    </p>
                  </div>

                  <div className="p-3.5 rounded-xl border border-slate-200/70 dark:border-slate-700/70 space-y-1">
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                      <Zap className="w-3.5 h-3.5 text-amber-400" />
                      2× INA226 &amp; CN3791
                    </span>
                    <p className="text-lg font-extrabold text-slate-900 dark:text-white">
                      12.4V <span className="text-xs font-semibold text-emerald-500">MPPT</span>
                    </p>
                  </div>
                </div>

                {/* Edge AI & Modem Buzzer Summary Bar */}
                <div className="p-3.5 rounded-xl bg-violet-500/10 border border-violet-500/25 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-violet-700 dark:text-violet-300 flex items-center gap-1.5">
                      <Cpu className="w-3.5 h-3.5" />
                      Core 0 Edge AI (8MB PSRAM)
                    </span>
                    <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                      Sinyal Bersih
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300">
                    Prediksi kekeringan, kalibrasi DMS, dan pemantauan pulsa
                    Modem 4G + Active Buzzer berjalan otomatis 24/7.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ─── 3. Keunggulan Hardware & Edge AI ─────────────────────────────── */}
        <section
          id="keunggulan"
          className="py-14 px-4 sm:px-6 lg:px-8 border-t border-slate-200/60 dark:border-white/5"
        >
          <div className="max-w-7xl mx-auto space-y-10">
            <div className="max-w-2xl space-y-2">
              <span className="text-xs font-extrabold uppercase tracking-widest text-emerald-600 dark:text-emerald-400">
                Keunggulan Hardware &amp; Edge AI
              </span>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
                Dirancang Tangguh untuk Kondisi Kebun Nyata
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300">
                Setiap komponen dipilih untuk akurasi agronomi, kemandirian
                energi surya, serta kemudahan pemantauan dari aplikasi PWA.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {HARDWARE_FEATURES.map((feat) => {
                const Icon = feat.icon;
                return (
                  <div
                    key={feat.title}
                    className="rounded-2xl border p-5 space-y-3 transition"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div
                        className={`p-2.5 rounded-xl border ${feat.accent}`}
                      >
                        <Icon className="w-5 h-5" />
                      </div>
                      <span className="px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200/80 dark:border-slate-700">
                        {feat.badge}
                      </span>
                    </div>
                    <h3 className="font-bold text-base text-slate-900 dark:text-white">
                      {feat.title}
                    </h3>
                    <p className="text-xs sm:text-[13px] text-slate-600 dark:text-slate-300 leading-relaxed">
                      {feat.description}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* ─── 4. Perbandingan Paket Langganan ──────────────────────────────── */}
        <section
          id="paket"
          className="py-14 px-4 sm:px-6 lg:px-8 border-t border-slate-200/60 dark:border-white/5"
        >
          <div className="max-w-6xl mx-auto space-y-10">
            <div className="text-center max-w-2xl mx-auto space-y-2">
              <span className="text-xs font-extrabold uppercase tracking-widest text-emerald-600 dark:text-emerald-400">
                Paket Langganan Transparan
              </span>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
                Data Sensor Live Selalu Gratis, Upgrade Pro Kapan Saja
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300">
                Petani tetap dapat membaca angka sensor harian tanpa biaya
                bulanan. Paket Pro membuka kecerdasan AI, Edge PSRAM, dan
                laporan ekspor lengkap.
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
              {/* Paket Dasar */}
              <div className="rounded-2xl border p-6 sm:p-8 flex flex-col justify-between space-y-6">
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-3 py-1 rounded-full text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700">
                      Paket Dasar
                    </span>
                    <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                      Gratis Selamanya
                    </span>
                  </div>

                  <div>
                    <p className="text-3xl font-extrabold text-slate-900 dark:text-white">
                      Rp 0
                      <span className="text-sm font-medium text-slate-500 dark:text-slate-400">
                        {" "}
                        / selamanya
                      </span>
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                      Cocok untuk pemantauan kondisi tanah &amp; daya harian
                      perangkat Anda.
                    </p>
                  </div>

                  <ul className="space-y-2.5 pt-2">
                    {BASIC_FEATURES.map((item) => (
                      <li
                        key={item}
                        className="flex items-start gap-2.5 text-xs sm:text-sm text-slate-700 dark:text-slate-200"
                      >
                        <Check className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={() => onOpenAuth("register")}
                  className="w-full py-3 rounded-xl text-sm font-bold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-white border border-slate-200 dark:border-slate-700 transition"
                >
                  Daftar Akun Gratis
                </button>
              </div>

              {/* Paket Pro */}
              <div className="rounded-2xl border-2 border-emerald-500/70 bg-gradient-to-br from-emerald-500/10 via-white/90 to-sky-500/10 dark:from-emerald-950/40 dark:via-slate-900/90 dark:to-sky-950/30 p-6 sm:p-8 flex flex-col justify-between space-y-6 shadow-xl shadow-emerald-500/10">
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="px-3 py-1 rounded-full text-xs font-extrabold bg-emerald-600 text-white">
                      Paket Pro Agronomi
                    </span>
                    <span className="px-3 py-1 rounded-full text-[11px] font-extrabold bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/35">
                      Gratis 90 Hari saat Aktivasi Unit Baru
                    </span>
                  </div>

                  <div>
                    <p className="text-3xl font-extrabold text-slate-900 dark:text-white">
                      Rp 75.000
                      <span className="text-sm font-medium text-slate-500 dark:text-slate-400">
                        {" "}
                        / bulan per stasiun
                      </span>
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                      Analitik AI penuh, prediksi kekeringan PSRAM, kalender
                      pupuk HST, &amp; laporan PDF/CSV.
                    </p>
                  </div>

                  <ul className="space-y-2.5 pt-2">
                    {PRO_FEATURES.map((item) => (
                      <li
                        key={item}
                        className="flex items-start gap-2.5 text-xs sm:text-sm text-slate-800 dark:text-slate-100 font-medium"
                      >
                        <Check className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>

                  {/* Highlight icons row */}
                  <div className="grid grid-cols-3 gap-2 pt-2">
                    <div className="p-2.5 rounded-xl bg-white/70 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700 text-center">
                      <Camera className="w-4 h-4 text-emerald-500 mx-auto mb-1" />
                      <span className="text-[10px] font-bold block">
                        Dokter Daun
                      </span>
                    </div>
                    <div className="p-2.5 rounded-xl bg-white/70 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700 text-center">
                      <FileSpreadsheet className="w-4 h-4 text-sky-500 mx-auto mb-1" />
                      <span className="text-[10px] font-bold block">
                        Ekspor CSV
                      </span>
                    </div>
                    <div className="p-2.5 rounded-xl bg-white/70 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700 text-center">
                      <FileText className="w-4 h-4 text-violet-500 mx-auto mb-1" />
                      <span className="text-[10px] font-bold block">
                        Laporan PDF
                      </span>
                    </div>
                  </div>
                </div>

                {proOrderUrl ? (
                  <a
                    href={proOrderUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full py-3.5 rounded-xl text-sm font-extrabold bg-emerald-600 hover:bg-emerald-500 text-white shadow-lg shadow-emerald-600/25 flex items-center justify-center gap-2 transition"
                  >
                    <MessageCircle className="w-4 h-4" />
                    Pesan Unit + Pro via WhatsApp
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={handleOrderFallbackClick}
                    className="w-full py-3.5 rounded-xl text-sm font-extrabold bg-emerald-600 hover:bg-emerald-500 text-white shadow-lg shadow-emerald-600/25 flex items-center justify-center gap-2 transition"
                  >
                    <MessageCircle className="w-4 h-4" />
                    Pesan Unit + Pro via WhatsApp
                  </button>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* ─── 5. FAQ Petani ────────────────────────────────────────────────── */}
        <section
          id="faq"
          className="py-14 px-4 sm:px-6 lg:px-8 border-t border-slate-200/60 dark:border-white/5"
        >
          <div className="max-w-4xl mx-auto space-y-8">
            <div className="text-center space-y-2">
              <span className="text-xs font-extrabold uppercase tracking-widest text-emerald-600 dark:text-emerald-400">
                Pertanyaan Umum Petani
              </span>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
                Informasi Pemasangan, Aktivasi PIN &amp; Langganan
              </h2>
            </div>

            <div className="space-y-3">
              {FAQ_ITEMS.map((faq) => {
                const isOpen = openFaqId === faq.id;
                return (
                  <div
                    key={faq.id}
                    className="rounded-2xl border overflow-hidden transition"
                  >
                    <button
                      type="button"
                      onClick={() => setOpenFaqId(isOpen ? "" : faq.id)}
                      aria-expanded={isOpen}
                      className="w-full px-5 py-4 text-left flex items-center justify-between gap-4 hover:bg-slate-100/60 dark:hover:bg-white/[0.03] transition"
                    >
                      <span className="font-bold text-sm text-slate-900 dark:text-white">
                        {faq.question}
                      </span>
                      <ChevronDown
                        className={`w-4 h-4 text-slate-500 shrink-0 transition-transform duration-200 ${
                          isOpen ? "rotate-180 text-emerald-500" : ""
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <div className="px-5 pb-4 pt-1 text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed border-t border-slate-200/60 dark:border-white/5">
                        {faq.answer}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* ─── Fallback Box jika NEXT_PUBLIC_ADMIN_WHATSAPP belum diset ─────── */}
        {!orderUrl && (
          <section
            id="hubungi-admin"
            className="pb-12 px-4 sm:px-6 lg:px-8"
          >
            <div
              className={`max-w-4xl mx-auto rounded-2xl border p-5 sm:p-6 space-y-3 ${
                showWaFallback
                  ? "border-amber-500/60 bg-amber-500/10"
                  : "border-slate-200 dark:border-slate-800"
              }`}
            >
              <div className="flex items-start gap-3">
                <BellRing className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
                <div className="space-y-1 flex-1">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Hubungi Admin Pemesanan Smart Soil Station
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    Nomor WhatsApp Admin (<code>NEXT_PUBLIC_ADMIN_WHATSAPP</code>)
                    belum dikonfigurasi di environment ini. Salin pesan di bawah
                    untuk menghubungi tim admin kami, atau langsung daftar akun
                    jika Anda sudah memiliki Device ID &amp; PIN aktivasi.
                  </p>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-white/80 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-200 whitespace-pre-line font-mono">
                {fallbackOrderMessage}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyFallback}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition"
                >
                  <Copy className="w-3.5 h-3.5" />
                  {copiedOrderText ? "Pesan Tersalin!" : "Salin Pesan Pemesanan"}
                </button>
                <button
                  type="button"
                  onClick={() => onOpenAuth("register")}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold border border-slate-200 dark:border-slate-700 transition"
                >
                  Sudah Punya Alat? Aktivasi Sekarang
                </button>
              </div>
            </div>
          </section>
        )}

        {/* ─── 5B. Identitas Karya Siswa SMK Teknik PAL Surabaya (XI TOI B) ─── */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-12">
          <SmkTeknikPalBrand variant="card" />
        </section>
      </main>

      {/* ─── 6. Footer ────────────────────────────────────────────────────────── */}
      <footer className="border-t border-slate-200/70 dark:border-white/10 glass-surface py-8 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Sprout className="w-4 h-4 text-emerald-500" />
              <span className="font-bold text-sm text-slate-900 dark:text-white">
                Smart Soil Monitoring IoT
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              © {new Date().getFullYear()} Smart Soil Station • ESP32-S3 N16R8 •
              2× INA226 • CN3791 MPPT • Modem 4G LTE + Active Buzzer.
            </p>
            <p className="text-xs font-semibold text-sky-700 dark:text-sky-400">
              Dibuat oleh Siswa Jurusan TOI (Teknik Otomasi Industri) Kelas XI
              TOI B — SMK Teknik PAL Surabaya.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs font-bold">
            <button
              type="button"
              onClick={() => onOpenAuth("login")}
              className="text-slate-600 dark:text-slate-300 hover:text-emerald-600 dark:hover:text-emerald-400 transition"
            >
              Masuk Akun
            </button>
            <span className="text-slate-300 dark:text-slate-700">•</span>
            <button
              type="button"
              onClick={() => onOpenAuth("register")}
              className="text-slate-600 dark:text-slate-300 hover:text-emerald-600 dark:hover:text-emerald-400 transition"
            >
              Daftar &amp; Klaim Alat
            </button>
            {orderUrl && (
              <>
                <span className="text-slate-300 dark:text-slate-700">•</span>
                <a
                  href={orderUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-emerald-600 dark:text-emerald-400 hover:underline inline-flex items-center gap-1"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  WhatsApp Admin
                </a>
              </>
            )}
          </div>
        </div>
      </footer>
    </div>
  );
}
