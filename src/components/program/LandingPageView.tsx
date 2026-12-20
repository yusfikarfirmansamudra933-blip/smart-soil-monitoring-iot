"use client";
import React, { useEffect, useState } from "react";
import Image from "next/image";
import {
  ArrowUpRight,
  ArrowDown,
  ArrowRight,
  Sun,
  Moon,
  Menu,
  X,
  Leaf,
  ChartNoAxesCombined,
  CloudSun,
  BookOpen,
  Radio,
  MessageCircle,
  MonitorSmartphone,
  ScanLine,
  School,
  ChevronDown,
  UsersRound,
  MapPin,
} from "lucide-react";
import { getConfiguredAdminWhatsapp } from "@/lib/contact";
import { readProfile, defaultIntro, Profile } from "./profile";
import "@fontsource-variable/plus-jakarta-sans/index.css";
import "./program.css";

const links = ["Tentang", "Teknologi", "Galeri", "Tim", "Kontak"];
const features = [
  [
    Leaf,
    "Mengenal kondisi tanah",
    "Sensor mengukur pH, kadar air, dan suhu di titik tanam. Bandingkan hasilnya dengan kebutuhan tanaman.",
  ],
  [
    CloudSun,
    "Memantau daya di kebun",
    "Panel surya menyuplai energi ke stasiun. Dashboard menampilkan kondisi baterai dan daya yang dihasilkan panel.",
  ],
  [
    Radio,
    "Mengirim data dari lahan",
    "ESP32-S3 mengirim bacaan melalui modem 4G. Antrean lokal menyimpan sampel saat jaringan terputus.",
  ],
  [
    ChartNoAxesCombined,
    "Membaca pola harian",
    "Grafik dan riwayat hingga 30 hari membantu membandingkan kondisi sebelum dan sesudah penyiraman. Unduh CSV atau PDF.",
  ],
  [
    ScanLine,
    "Memeriksa gejala pada daun",
    "Unggah foto untuk mendapat petunjuk awal dari asisten agronomi. Periksa kembali gejalanya bersama penyuluh.",
  ],
  [
    MonitorSmartphone,
    "Merawat tanaman bersama",
    "Atur batas peringatan, pantau umur tanaman, dan lihat jadwal perawatan dari ponsel atau komputer.",
  ],
] as const;
const faq = [
  [
    "Apakah semua fitur web gratis?",
    "Ya. Setiap pengguna memiliki akses gratis ke grafik, laporan, kalender tanam, analisis daun, dan asisten AI untuk perangkatnya. Ketersediaan alat dan koneksi internet bergantung pada pelaksanaan program.",
  ],
  [
    "Bagaimana cara menghubungkan alat?",
    "Daftar atau masuk, pilih Klaim Alat Baru, lalu masukkan Device ID dan PIN enam digit yang diberikan pengelola. Simpan PIN dan kunci alat secara pribadi.",
  ],
  [
    "Apakah saya bisa belajar tanpa alat?",
    "Bisa. Coba simulasi di halaman ini. Untuk melihat data nyata, hubungkan stasiun milik Anda atau hubungi tim untuk kegiatan pendampingan.",
  ],
  [
    "Bagaimana cara merawat sensor?",
    "Bersihkan sisa tanah sesuai panduan sensor, periksa konektor dan kabel, lalu lakukan kalibrasi berkala. Jika data terlihat janggal, bandingkan dengan pengukuran manual sebelum mengambil tindakan.",
  ],
  [
    "Apa yang terjadi ketika internet terputus?",
    "Selama tersedia daya dan ruang penyimpanan, alat dapat mengantrekan pengukuran untuk sinkronisasi berikutnya. Dashboard memerlukan koneksi untuk memperbarui data.",
  ],
] as const;
const renders = [
  ["isometric_front", "Rancangan stasiun dari depan"],
  ["isometric_side", "Susunan modul dari samping"],
  ["top_view", "Tata letak komponen dari atas"],
].map(([view, caption]) => ({ src: "/program/" + view + ".png", caption }));
const scenarios = [
  {
    title: "Sebelum disiram",
    water: 29,
    ph: 6.4,
    temp: 30,
    hint: "Kelembapan di bawah batas contoh 40%. Periksa tanah di sekitar akar sebelum menambah air.",
  },
  {
    title: "Setelah disiram",
    water: 62,
    ph: 6.4,
    temp: 28,
    hint: "Kelembapan meningkat dan berada dalam rentang contoh 40–75%. Amati berapa lama tanah mempertahankan air.",
  },
  {
    title: "Setelah hujan",
    water: 86,
    ph: 6.2,
    temp: 26,
    hint: "Kelembapan melampaui batas contoh 75%. Periksa apakah air menggenang dan amati drainase lahan.",
  },
];
type Props = {
  darkMode: boolean;
  onToggleDarkMode: () => void;
  onOpenAuth: (tab?: "login" | "register") => void;
  signedIn?: boolean;
};
export function LandingPageView({ darkMode, onToggleDarkMode, onOpenAuth, signedIn }: Props) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [menu, setMenu] = useState(false);
  const [chosen, setChosen] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [topic, setTopic] = useState("Pendampingan penggunaan alat");
  const [note, setNote] = useState("");
  const sample = scenarios[chosen];
  const gallery = [...(profile?.photos ?? []), ...renders];
  useEffect(() => {
    let active = true;
    readProfile()
      .then((p) => {
        if (active) setProfile(p);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);
  function login() {
    setMenu(false);
    onOpenAuth("login");
  }
  return (
    <div
      className={"program " + (darkMode ? "evening " : "") + (signedIn ? "embedded" : "")}
      id="beranda"
    >
      <header>
        <div className="p-wrap p-header">
          <a href="#beranda" className="p-brand">
            <span>
              <Leaf size={24} />
            </span>
            Smart Soil
          </a>
          <nav className={menu ? "open" : ""}>
            {links.map((l) => (
              <a key={l} onClick={() => setMenu(false)} href={"#" + l.toLowerCase()}>
                {l}
              </a>
            ))}
          </nav>
          <button className="p-icon" aria-label="Ganti tema" onClick={onToggleDarkMode}>
            {darkMode ? <Sun /> : <Moon />}
          </button>
          <button className="p-btn compact" onClick={login}>
            {signedIn ? "Dashboard" : "Masuk"}
            <ArrowUpRight size={17} />
          </button>
          <button
            className="p-icon menu"
            aria-expanded={menu}
            aria-label="Menu navigasi"
            onClick={() => setMenu(!menu)}
          >
            {menu ? <X /> : <Menu />}
          </button>
        </div>
      </header>
      <div className="p-wrap">
        <section className="p-hero">
          <div>
            <div className="p-kicker">
              <span />
              Pengabdian masyarakat
            </div>
            <h1>
              Smart Soil
              <br />
              <em>Plant Monitoring</em>
            </h1>
            <p>{profile?.intro || defaultIntro}</p>
            <div className="p-actions">
              <a className="p-btn" href="#tentang">
                Jelajahi proyek <ArrowDown size={17} />
              </a>
              <button className="p-link" onClick={login}>
                {signedIn ? "Kembali ke dashboard" : "Masuk dashboard"}
                <ArrowUpRight size={18} />
              </button>
            </div>
          </div>
          <Image
            className="p-art"
            src="/program/lahan.svg"
            width={680}
            height={540}
            priority
            alt="Ilustrasi stasiun sensor bertenaga surya di lahan pertanian bertingkat"
          />
        </section>
        <div className="p-credit">
          <Image
            src="/logo-smk-teknik-pal.png"
            width={52}
            height={52}
            alt="Logo sekolah"
            unoptimized
          />
          <div>
            <small>Inisiatif siswa</small>
            <strong>SMK Teknik PAL Surabaya</strong>
          </div>
          <div>
            <small>Program keahlian</small>
            <strong>Teknik Otomasi Industri</strong>
          </div>
          <div>
            <small>Pengguna</small>
            <strong>Petani, pelajar, dan masyarakat</strong>
          </div>
        </div>
        <section id="tentang" className="p-section p-split">
          <div>
            <div className="p-kicker">Tentang proyek</div>
            <h2>Kapan tanah perlu disiram?</h2>
            <p>
              Permukaan tanah bisa terlihat kering sementara bagian di sekitar akar masih lembap.
              Smart Soil membantu petani membandingkan pengamatan di kebun dengan data sensor
              sebelum menentukan waktu penyiraman.
            </p>
            <p>
              Lewat praktik bersama, siswa dan petani dapat mencatat perubahan pH, suhu, dan
              kelembapan dari waktu ke waktu. Tujuannya agar masyarakat bisa membaca dan merawat
              alat secara mandiri.
            </p>
            <a className="p-link" href="#kontak">
              Ajukan kegiatan bersama <ArrowRight size={18} />
            </a>
          </div>
          <div className="p-sim">
            <div className="p-kicker">
              <BookOpen size={18} />
              Simulasi edukasi
            </div>
            <h3>Coba baca sensor tanah</h3>
            <div className="p-tabs">
              {scenarios.map((s, i) => (
                <button key={i} aria-pressed={chosen === i} onClick={() => setChosen(i)}>
                  {s.title}
                </button>
              ))}
            </div>
            <div aria-live="polite">
              <div className="p-values">
                <div>
                  <small>Kelembapan</small>
                  {sample.water}%
                </div>
                <div>
                  <small>pH tanah</small>
                  {sample.ph.toFixed(1).replace(".", ",")}
                </div>
                <div>
                  <small>Suhu</small>
                  {sample.temp}°C
                </div>
              </div>
              <div className="p-meter">
                <div style={{ width: sample.water + "%" }} />
              </div>
              <p>{sample.hint}</p>
            </div>
            <small>Data ilustrasi. Kebutuhan air berbeda menurut tanaman dan jenis tanah.</small>
          </div>
        </section>
        <section id="teknologi" className="p-section">
          <div className="p-kicker">Teknologi & manfaat</div>
          <h2>Dari sensor ke ponsel petani</h2>
          <div className="p-grid">
            {features.map(([Icon, title, body]) => (
              <article key={title}>
                <Icon />
                <h3>{title}</h3>
                <p>{body}</p>
              </article>
            ))}
          </div>
          <div className="p-flow">
            {["Sensor tanah", "ESP32-S3", "Modem 4G", "Basis data", "Dashboard & AI"].map(
              (t, i) => (
                <React.Fragment key={t}>
                  {i > 0 && <ArrowRight size={16} />}
                  {t}
                </React.Fragment>
              )
            )}
          </div>
        </section>
        <section id="galeri" className="p-section">
          <div className="p-kicker">Galeri proyek</div>
          <h2>Di balik alat pemantau</h2>
          <p>
            Gambar 3D memperlihatkan rancangan elektronik dari beberapa sudut. Pilih gambar untuk
            melihat detail.
          </p>
          <div className="p-gallery">
            {gallery.map((img, i) => (
              <button key={i} onClick={() => setSelected(i)}>
                <Image src={img.src} alt={img.caption} width={640} height={450} unoptimized />
                <span>
                  {img.caption}
                  <ArrowUpRight size={17} />
                </span>
              </button>
            ))}
          </div>
          {selected !== null && gallery[selected] && (
            <dialog
              ref={(el) => {
                if (el && !el.open) el.showModal();
              }}
              onClose={() => setSelected(null)}
              onClick={(e) => {
                if (e.target === e.currentTarget) setSelected(null);
              }}
            >
              <button
                className="p-icon"
                aria-label="Tutup gambar"
                onClick={() => setSelected(null)}
              >
                <X />
              </button>
              <Image
                width={1200}
                height={800}
                alt={gallery[selected].caption}
                src={gallery[selected].src}
                unoptimized
              />
              <p>{gallery[selected].caption}</p>
            </dialog>
          )}
        </section>
        <section id="tim" className="p-section p-split">
          <div>
            <div className="p-kicker">
              <School size={19} />
              Tim pengembang
            </div>
            <h2>Belajar bersama masyarakat</h2>
            <p>
              Siswa kelas XI TOI B dari SMK Teknik PAL Surabaya menggabungkan pemrograman,
              elektronika, dan otomasi untuk membantu pemantauan lahan.
            </p>
            {profile?.team && <p className="whitespace-pre-line">{profile.team}</p>}
          </div>
          <div className="p-impact">
            <UsersRound />
            <h3>{profile?.impact ? "Kegiatan dan dampak" : "Tujuan pendampingan"}</h3>
            <p className="whitespace-pre-line">
              {profile?.impact ||
                "Bersama kelompok tani dan sekolah, tim ingin membantu pengguna memasang sensor, membaca grafik, dan mencatat hasil perawatan tanaman. Hubungi tim untuk merencanakan praktik di kebun Anda."}
            </p>
            <div className="p-link">
              <MapPin size={18} />
              Surabaya, Jawa Timur
            </div>
          </div>
        </section>
        <section className="p-section p-split">
          <div>
            <div className="p-kicker">Panduan penggunaan</div>
            <h2>Pertanyaan umum</h2>
            {!signedIn && (
              <button className="p-btn" onClick={() => onOpenAuth("register")}>
                Daftar gratis <ArrowRight size={18} />
              </button>
            )}
          </div>
          <div>
            {faq.map(([q, a]) => (
              <details key={q}>
                <summary>
                  {q}
                  <ChevronDown size={18} />
                </summary>
                <p>{a}</p>
              </details>
            ))}
          </div>
        </section>
        <section id="kontak" className="p-contact p-split">
          <div>
            <div className="p-kicker">
              <MessageCircle size={18} />
              Kontak tim
            </div>
            <h2>Mari bekerja sama</h2>
            <p>
              Sampaikan kebutuhan kelompok tani, sekolah, atau komunitas Anda. Pesan dapat ditinjau
              sebelum dikirim melalui WhatsApp.
            </p>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              window.open(
                "https://wa.me/" +
                  getConfiguredAdminWhatsapp() +
                  "?text=" +
                  encodeURIComponent(
                    "Halo tim Smart Soil, saya ingin berdiskusi tentang " +
                      topic.toLowerCase() +
                      ". " +
                      note.trim()
                  ),
                "_blank",
                "noopener,noreferrer"
              );
            }}
          >
            <label>
              Topik
              <select value={topic} onChange={(e) => setTopic(e.target.value)}>
                {[
                  "Pendampingan penggunaan alat",
                  "Kerja sama pengabdian",
                  "Kunjungan dan edukasi",
                  "Bantuan teknis",
                ].map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </label>
            <label>
              Pesan
              <textarea
                value={note}
                maxLength={600}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Ceritakan kebutuhan Anda…"
                rows={3}
              />
            </label>
            <button className="p-btn">
              Buka WhatsApp <ArrowUpRight size={18} />
            </button>
          </form>
        </section>
        <footer>
          Smart Soil · SMK Teknik PAL Surabaya<a href="#beranda">Kembali ke atas ↑</a>
        </footer>
      </div>
    </div>
  );
}
