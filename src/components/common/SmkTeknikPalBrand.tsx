"use client";

/**
 * Komponen Identitas Resmi Sekolah & Pembuat:
 * SMK Teknik PAL Surabaya — Karya Siswa Jurusan TOI (Teknik Otomasi Industri) Kelas XI TOI B.
 * Menampilkan logo resmi `/logo-smk-teknik-pal.png` dengan kontras tajam
 * di Mode Terang (Light Mode) maupun Mode Gelap (Dark Mode) dalam 4 varian:
 * `pill`, `sidebar`, `auth`, dan `card`.
 */

import React, { useState } from "react";
import { Award, ExternalLink, MapPin, Wrench } from "lucide-react";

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
  paddingClass?: string;
  roundedClass?: string;
}

/**
 * Menampilkan logo resmi SMK Teknik PAL Surabaya (`/logo-smk-teknik-pal.png`)
 * di atas bingkai putih lembut agar garis segilima hitam & roda gigi biru
 * terlihat tajam dan kontras baik di Mode Terang maupun Mode Gelap.
 */
export function SmkTeknikPalEmblem({
  sizeClass = "w-9 h-9",
  paddingClass = "p-1",
  roundedClass = "rounded-xl",
}: EmblemProps) {
  const [imgFailed, setImgFailed] = useState(false);

  if (!imgFailed) {
    return (
      <div
        className={`${sizeClass} ${paddingClass} ${roundedClass} bg-white border border-slate-300/90 dark:border-white/25 shadow-sm flex items-center justify-center shrink-0 overflow-hidden`}
        title="SMK Teknik PAL Surabaya — Teknik Otomasi Industri (XI TOI B)"
      >
        <img
          src="/logo-smk-teknik-pal.png"
          alt="Logo SMK Teknik PAL Surabaya"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-contain"
        />
      </div>
    );
  }

  return (
    <div
      className={`${sizeClass} ${roundedClass} bg-blue-800 text-amber-300 border border-amber-400/60 shadow-sm flex items-center justify-center shrink-0 font-extrabold text-[10px]`}
      title="SMK Teknik PAL Surabaya — Teknik Otomasi Industri (XI TOI B)"
    >
      PAL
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
      <div className="inline-flex flex-wrap items-center gap-2 px-3 py-1.5 rounded-full bg-white/95 dark:bg-sky-500/15 border border-blue-600/35 dark:border-sky-400/35 text-slate-900 dark:text-sky-100 text-xs font-bold shadow-sm">
        <SmkTeknikPalEmblem
          sizeClass="w-5 h-5"
          paddingClass="p-0.5"
          roundedClass="rounded-md"
        />
        <span>
          Karya Siswa{" "}
          <strong className="text-blue-800 dark:text-white">
            SMK Teknik PAL Surabaya
          </strong>{" "}
          • Jurusan TOI (
          <span className="text-emerald-700 dark:text-amber-300 font-extrabold">
            XI TOI B
          </span>
          )
        </span>
      </div>
    );
  }

  if (variant === "sidebar") {
    return (
      <div className="p-2.5 rounded-xl bg-blue-600/10 dark:bg-sky-500/10 border border-blue-600/25 dark:border-sky-400/25 flex items-center gap-2.5">
        <SmkTeknikPalEmblem sizeClass="w-9 h-9" paddingClass="p-1" />
        <div className="min-w-0 leading-tight">
          <div className="text-[11px] font-extrabold text-slate-900 dark:text-white truncate">
            SMK Teknik PAL Surabaya
          </div>
          <div className="text-[10px] font-bold text-blue-800 dark:text-sky-300 truncate">
            Teknik Otomasi Industri • XI TOI B
          </div>
        </div>
      </div>
    );
  }

  if (variant === "auth") {
    return (
      <div className="mt-5 pt-4 border-t border-slate-200/90 dark:border-slate-800 flex items-center justify-center gap-3 text-center">
        <SmkTeknikPalEmblem sizeClass="w-8 h-8" paddingClass="p-0.5" />
        <div className="text-left leading-tight">
          <p className="text-[11px] font-extrabold text-slate-900 dark:text-slate-100">
            Karya Siswa SMK Teknik PAL Surabaya
          </p>
          <p className="text-[10px] font-bold text-blue-800 dark:text-sky-300">
            Jurusan Teknik Otomasi Industri (Kelas XI TOI B)
          </p>
        </div>
      </div>
    );
  }

  // Variant === "card" (untuk Landing Page & About Project — tajam di Mode Terang & Mode Gelap)
  return (
    <div className="rounded-2xl border border-blue-500/35 dark:border-sky-400/30 p-5 sm:p-6 shadow-xl relative overflow-hidden">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 sm:gap-5">
          <SmkTeknikPalEmblem
            sizeClass="w-20 h-20 sm:w-24 sm:h-24"
            paddingClass="p-1.5"
            roundedClass="rounded-2xl"
          />

          <div className="space-y-2">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/15 dark:bg-amber-400/15 border border-amber-600/35 dark:border-amber-400/35 text-amber-900 dark:text-amber-300 text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wider">
              <Award className="w-3.5 h-3.5 text-amber-600 dark:text-amber-300 shrink-0" />
              <span>Inovasi Vokasi Industri • SMK Pusat Keunggulan</span>
            </div>

            <h3 className="text-lg sm:text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
              SMK Teknik PAL Surabaya — Kelas XI TOI B
            </h3>

            <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 font-semibold flex flex-wrap items-center gap-1.5 leading-relaxed">
              <Wrench className="w-4 h-4 text-blue-700 dark:text-sky-400 shrink-0" />
              <span>
                Dibuat oleh Siswa Jurusan{" "}
                <strong className="text-blue-800 dark:text-sky-300 font-extrabold">
                  TOI (Teknik Otomasi Industri)
                </strong>{" "}
                — Kelas{" "}
                <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-blue-700 text-white dark:bg-amber-400/20 dark:text-amber-300 dark:border dark:border-amber-400/35 font-extrabold text-xs">
                  XI TOI B
                </span>
              </span>
            </p>

            <p className="text-xs text-slate-600 dark:text-slate-300 font-medium flex items-start sm:items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-blue-700 dark:text-sky-400 shrink-0 mt-0.5 sm:mt-0" />
              <span>{SCHOOL_IDENTITY.address}</span>
            </p>
          </div>
        </div>

        <a
          href={SCHOOL_IDENTITY.websiteUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 dark:bg-sky-600 dark:hover:bg-sky-500 text-xs font-extrabold text-white shadow-md shadow-blue-700/20 transition shrink-0"
        >
          <span>Profil SMK Teknik PAL</span>
          <ExternalLink className="w-3.5 h-3.5 text-amber-300" />
        </a>
      </div>
    </div>
  );
}
