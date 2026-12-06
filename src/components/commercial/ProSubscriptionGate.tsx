"use client";

/**
 * Komponen: ProSubscriptionGate
 * Pembungkus fitur berbayar (Paket Pro Rp 75.000/bulan) untuk pelanggan.
 * - Jika `isProActive === true`: merender `children` secara penuh tanpa wrapper tambahan.
 * - Jika `isProActive === false`: menampilkan layar/kartu/panel terkunci yang ramah petani,
 *   menegaskan bahwa sensor live hari ini tetap gratis, serta tombol WhatsApp Admin
 *   dengan isian otomatis Device ID & email akun pelanggan.
 */

import React, { useState } from "react";
import {
  Check,
  Copy,
  Crown,
  Lock,
  MessageCircle,
  ShieldCheck,
  Sparkles,
} from "lucide-react";

import {
  buildAdminWhatsappRenewMessage,
  buildAdminWhatsappRenewUrl,
  formatProExpiryDate,
} from "@/lib/commercial-utils";

interface ProSubscriptionGateProps {
  isProActive: boolean;
  featureName: string;
  featureDescription?: string;
  deviceId?: string | null;
  userEmail?: string | null;
  proExpiresAt?: string | null;
  children: React.ReactNode;
  variant?: "card" | "page" | "inline";
}

export function ProSubscriptionGate({
  isProActive,
  featureName,
  featureDescription,
  deviceId,
  userEmail,
  proExpiresAt,
  children,
  variant = "card",
}: ProSubscriptionGateProps) {
  const [copiedFallback, setCopiedFallback] = useState(false);

  if (isProActive) {
    return <>{children}</>;
  }

  const safeDeviceId = deviceId?.trim() || "Belum dipilih";
  const safeEmail = userEmail?.trim() || "-";

  const renewUrl = buildAdminWhatsappRenewUrl({
    deviceId: safeDeviceId,
    userEmail: safeEmail,
  });

  const renewFallbackText = buildAdminWhatsappRenewMessage({
    deviceId: safeDeviceId,
    userEmail: safeEmail,
  });

  const expiryStatusText = proExpiresAt
    ? `Masa aktif Pro berakhir pada ${formatProExpiryDate(proExpiresAt)}`
    : "Stasiun saat ini berada pada Paket Dasar (Gratis)";

  const handleCopyRenewText = async () => {
    try {
      await navigator.clipboard.writeText(renewFallbackText);
      setCopiedFallback(true);
      setTimeout(() => setCopiedFallback(false), 2500);
    } catch {
      // Abaikan jika browser membatasi akses clipboard
    }
  };

  const renderRenewAction = (compactAction = false) => {
    if (renewUrl) {
      return (
        <a
          href={renewUrl}
          target="_blank"
          rel="noopener noreferrer"
          className={`inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold shadow-lg shadow-emerald-600/20 transition ${
            compactAction ? "px-3.5 py-2 text-xs" : "px-5 py-3 text-xs sm:text-sm"
          }`}
        >
          <MessageCircle className="w-4 h-4 shrink-0" />
          <span>Perpanjang Paket Pro via WhatsApp Admin</span>
        </a>
      );
    }

    return (
      <div className="w-full rounded-xl bg-amber-500/10 border border-amber-500/30 p-3.5 space-y-2.5 text-left">
        <p className="text-xs font-bold text-amber-700 dark:text-amber-300">
          Nomor WhatsApp Admin (<code>NEXT_PUBLIC_ADMIN_WHATSAPP</code>) belum
          diset. Salin pesan perpanjangan berikut dan kirimkan ke Admin:
        </p>
        <pre className="p-2.5 rounded-lg bg-white/80 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-700 text-[11px] font-mono text-slate-700 dark:text-slate-200 whitespace-pre-wrap break-words">
          {renewFallbackText}
        </pre>
        <button
          type="button"
          onClick={handleCopyRenewText}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition"
        >
          {copiedFallback ? (
            <>
              <Check className="w-3.5 h-3.5" />
              Teks Perpanjangan Tersalin!
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5" />
              Salin Pesan Perpanjangan
            </>
          )}
        </button>
      </div>
    );
  };

  /* ─── Variant: inline ───────────────────────────────────────────────────── */
  if (variant === "inline") {
    return (
      <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-3.5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <div className="p-2 rounded-lg bg-amber-500/20 text-amber-600 dark:text-amber-300 shrink-0">
              <Lock className="w-4 h-4" />
            </div>
            <div className="space-y-0.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs font-extrabold text-slate-900 dark:text-white">
                  {featureName}
                </span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-600 text-white">
                  PAKET PRO • Rp 75.000/bln
                </span>
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-300">
                {featureDescription ||
                  `Fitur ${featureName} tersedia pada Paket Pro. Data sensor live hari ini tetap aktif diakses gratis.`}
              </p>
            </div>
          </div>

          {renewUrl && <div className="shrink-0">{renderRenewAction(true)}</div>}
        </div>

        {!renewUrl && renderRenewAction(true)}
      </div>
    );
  }

  /* ─── Variant: page ─────────────────────────────────────────────────────── */
  if (variant === "page") {
    return (
      <div className="max-w-2xl mx-auto my-6 sm:my-10 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 sm:p-8 text-center space-y-6">
        <div className="mx-auto w-14 h-14 rounded-2xl bg-gradient-to-br from-amber-500/20 to-emerald-500/20 border border-amber-500/30 flex items-center justify-center">
          <Crown className="w-7 h-7 text-amber-500" />
        </div>

        <div className="space-y-2">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-extrabold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
            <Lock className="w-3 h-3" />
            FITUR PAKET PRO (Rp 75.000 / BULAN)
          </div>
          <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white">
            {featureName}
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 max-w-lg mx-auto leading-relaxed">
            {featureDescription ||
              `Aktifkan Paket Pro untuk membuka ${featureName} beserta Asisten AI Agronomi, Dokter Foto Daun, Edge AI 8MB PSRAM, Kalender Tanam HST, Riwayat 7–30 Hari, dan Ekspor CSV/PDF.`}
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-left">
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 space-y-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Stasiun &amp; Akun
            </span>
            <p className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
              {safeDeviceId} • {safeEmail}
            </p>
            <p className="text-[11px] text-amber-600 dark:text-amber-400">
              {expiryStatusText}
            </p>
          </div>

          <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 space-y-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300 flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5" />
              Sensor Live Tetap Aktif
            </span>
            <p className="text-[11px] text-slate-700 dark:text-slate-200 leading-snug">
              Pembacaan sensor live hari ini (pH, kelembapan, suhu DS18B20,
              baterai &amp; kuota 4G) tetap dapat dipantau gratis selamanya.
            </p>
          </div>
        </div>

        <div className="flex flex-col items-center gap-3 pt-1">
          {renderRenewAction(false)}
          <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-emerald-500" />
            Pesan WhatsApp otomatis mencantumkan Device ID &amp; email akun Anda.
          </p>
        </div>
      </div>
    );
  }

  /* ─── Variant: card (default) ───────────────────────────────────────────── */
  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-xl bg-amber-500/15 text-amber-500 border border-amber-500/30 shrink-0">
            <Lock className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-extrabold text-sm text-slate-900 dark:text-white">
                {featureName}
              </h3>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                PAKET PRO • Rp 75.000/bln
              </span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {featureDescription ||
                `${featureName} merupakan fitur eksklusif Paket Pro. Angka pembacaan sensor live hari ini tetap tersedia gratis tanpa batasan.`}
            </p>
          </div>
        </div>
      </div>

      <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-700/70 flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <span className="text-slate-600 dark:text-slate-300">
          Unit: <strong className="text-slate-900 dark:text-white">{safeDeviceId}</strong>
          {safeEmail !== "-" ? ` • ${safeEmail}` : ""}
        </span>
        <span className="font-semibold text-amber-600 dark:text-amber-400">
          {expiryStatusText}
        </span>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        {renderRenewAction(false)}
      </div>
    </div>
  );
}
