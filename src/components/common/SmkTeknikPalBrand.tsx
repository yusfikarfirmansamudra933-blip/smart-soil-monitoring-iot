"use client";

/**
 * Komponen Identitas Resmi Sekolah & Pembuat:
 * SMK Teknik PAL Surabaya — Karya Siswa Jurusan TOI (Teknik Otomasi Industri) Kelas XI TOI B.
 * Menyediakan emblem vektor SVG tajam bertema Teknik Otomasi & Maritim PAL
 * (serta otomatis mendukung file `/logo-smk-teknik-pal.png` bila suatu saat ditaruh di `public/`),
 * dalam 4 varian tampilan: `pill`, `sidebar`, `footer`, dan `card`.
 */

import React, { useState } from "react";
import { Award, ExternalLink, GraduationCap, MapPin, Wrench } from "lucide-react";

export const SCHOOL_IDENTITY = {
  schoolName: "SMK Teknik PAL Surabaya",
  departmentShort: "TOI",
  departmentFull: "Teknik Otomasi Industri",
  className: "XI TOI B",
  creatorLine:
    "Dibuat oleh Siswa Jurusan TOI (Teknik Otomasi Industri) — Kelas XI TOI B",
  shortBadge: "Karya Siswa SMK Teknik PAL Surabaya • XI TOI B",
  address:
    "Komplek PT PAL Indonesia, Jl. Ujung, Kec. Pabean Cantian, Kota Surabaya, Jawa Timur",
  websiteUrl: "https://smkteknikpal.sch.id",
} as const;

interface EmblemProps {
  sizeClass?: string;
}

/**
 * Emblem Perisai Vektor SVG SMK Teknik PAL Surabaya (Roda Gigi Otomasi Industri + Jangkar Maritim PAL).
 * Jika pengguna menambahkan `/logo-smk-teknik-pal.png` ke folder `public/`, gambar resmi akan dipakai otomatis.
 */
export function SmkTeknikPalEmblem({ sizeClass = "w-9 h-9" }: EmblemProps) {
  const [imgFailed, setImgFailed] = useState(true);
  // Default menggunakan SVG vektor presisi tinggi agar bebas broken-image request;
  // pengguna cukup mengganti state awal ke `false` bila menaruh logo PNG di `public/`.
  if (!imgFailed) {
    return (
      <img
        src="/logo-smk-teknik-pal.png"
        alt="Logo SMK Teknik PAL Surabaya"
        onError={() => setImgFailed(true)}
        className={`${sizeClass} object-contain shrink-0`}
      />
    );
  }

  return (
    <div
      className={`${sizeClass} rounded-xl bg-gradient-to-br from-sky-700 via-blue-800 to-slate-900 border border-amber-400/50 shadow-md shadow-blue-900/25 flex items-center justify-center shrink-0 relative overflow-hidden`}
      title="SMK Teknik PAL Surabaya — Teknik Otomasi Industri (XI TOI B)"
    >
      <svg
        viewBox="0 0 64 64"
        className="w-[78%] h-[78%]"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        {/* Perisai Luar Emas */}
        <path
          d="M32 5L54 13V30C54 44.5 44.4 54.8 32 59C19.6 54.8 10 44.5 10 30V13L32 5Z"
          stroke="#FBBF24"
          strokeWidth="3.2"
          fill="#0F172A"
          fillOpacity="0.45"
        />
        {/* Lingkaran Roda Gigi Otomasi Industri */}
        <circle
          cx="32"
          cy="29"
          r="11.5"
          stroke="#38BDF8"
          strokeWidth="2.8"
          strokeDasharray="4.2 2.6"
        />
        {/* Silang Jangkar & Sirkuit Teknik PAL */}
        <path
          d="M32 19V39M25 25H39M23 34C25.2 37.8 28.4 39.5 32 39.5C35.6 39.5 38.8 37.8 41 34"
          stroke="#FDE68A"
          strokeWidth="2.6"
          strokeLinecap="round"
        />
        {/* Pita Singkatan PAL */}
        <text
          x="32"
          y="51"
          textAnchor="middle"
          fill="#FBBF24"
          fontSize="9.5"
          fontWeight="900"
          fontFamily="Arial, sans-serif"
          letterSpacing="1"
        >
          PAL
        </text>
      </svg>
    </div>
  );
}

interface SmkTeknikPalBrandProps {
  variant?: "pill" | "sidebar" | "auth" | "card";
}

export function SmkTeknikPalBrand({
  variant = "pill",
}: SmkTeknikPalBrandProps) {
  if (variant === "pill") {
    return (
      <div className="inline-flex flex-wrap items-center gap-2 px-3.5 py-1.5 rounded-full bg-blue-600/10 dark:bg-sky-500/15 border border-blue-600/25 dark:border-sky-400/30 text-blue-800 dark:text-sky-200 text-xs font-bold shadow-sm">
        <GraduationCap className="w-4 h-4 text-amber-500 shrink-0" />
        <span>
          Karya Siswa <strong>SMK Teknik PAL Surabaya</strong> • Jurusan TOI (
          <span className="text-emerald-700 dark:text-emerald-300 font-extrabold">
            XI TOI B
          </span>
          )
        </span>
      </div>
    );
  }

  if (variant === "sidebar") {
    return (
      <div className="p-2.5 rounded-xl bg-gradient-to-r from-blue-600/10 via-sky-500/10 to-emerald-500/10 border border-sky-500/25 flex items-center gap-2.5">
        <SmkTeknikPalEmblem sizeClass="w-8 h-8" />
        <div className="min-w-0 leading-tight">
          <div className="text-[11px] font-extrabold text-slate-900 dark:text-white truncate">
            SMK Teknik PAL Surabaya
          </div>
          <div className="text-[10px] font-semibold text-sky-700 dark:text-sky-300 truncate">
            Teknik Otomasi Industri • XI TOI B
          </div>
        </div>
      </div>
    );
  }

  if (variant === "auth") {
    return (
      <div className="mt-5 pt-4 border-t border-slate-200/80 dark:border-slate-800 flex items-center justify-center gap-2.5 text-center">
        <SmkTeknikPalEmblem sizeClass="w-7 h-7" />
        <div className="text-left leading-tight">
          <p className="text-[11px] font-extrabold text-slate-800 dark:text-slate-100">
            Karya Siswa SMK Teknik PAL Surabaya
          </p>
          <p className="text-[10px] font-medium text-sky-700 dark:text-sky-400">
            Jurusan Teknik Otomasi Industri (Kelas XI TOI B)
          </p>
        </div>
      </div>
    );
  }

  // Variant === "card" (untuk Landing Page & About Project)
  return (
    <div className="rounded-2xl bg-gradient-to-br from-slate-900 via-blue-950 to-slate-900 text-white border border-sky-500/30 p-6 shadow-xl relative overflow-hidden">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
        <div className="flex items-start sm:items-center gap-4">
          <SmkTeknikPalEmblem sizeClass="w-16 h-16" />
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-400/15 border border-amber-400/35 text-amber-300 text-[10px] font-extrabold uppercase tracking-wider">
              <Award className="w-3.5 h-3.5" />
              Inovasi Vokasi Industri • SMK Pusat Keunggulan
            </div>
            <h3 className="text-lg sm:text-xl font-extrabold tracking-tight text-white">
              SMK Teknik PAL Surabaya — Kelas XI TOI B
            </h3>
            <p className="text-xs sm:text-sm text-sky-200 font-semibold flex flex-wrap items-center gap-1.5">
              <Wrench className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span>
                Dibuat oleh Siswa Jurusan{" "}
                <strong className="text-white">
                  TOI (Teknik Otomasi Industri)
                </strong>{" "}
                — Kelas <strong className="text-amber-300">XI TOI B</strong>
              </span>
            </p>
            <p className="text-xs text-slate-300 flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-sky-400 shrink-0" />
              <span>{SCHOOL_IDENTITY.address}</span>
            </p>
          </div>
        </div>

        <a
          href={SCHOOL_IDENTITY.websiteUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-xs font-bold text-white transition shrink-0"
        >
          <span>Profil SMK Teknik PAL</span>
          <ExternalLink className="w-3.5 h-3.5 text-amber-300" />
        </a>
      </div>
    </div>
  );
}
