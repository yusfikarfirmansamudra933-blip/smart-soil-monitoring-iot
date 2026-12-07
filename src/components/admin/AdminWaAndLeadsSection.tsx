"use client";

/**
 * Komponen: AdminWaAndLeadsSection
 * Bagian khusus di dalam OwnerAdminView untuk:
 * 1. Mengatur & menguji notifikasi WhatsApp otomatis ke Admin (087851347355)
 *    ketika ada orang mendaftar akun gratis di web (mendukung CallMeBot Gratis & Fonnte).
 * 2. Menampilkan tabel seluruh pendaftar akun gratis (Calon Pembeli / Leads)
 *    beserta Nama, Nomor WA, Email, dan tombol 1-klik Sapa/Follow-Up via WhatsApp.
 */

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  BellRing,
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  MessageCircle,
  Phone,
  RefreshCw,
  Save,
  Send,
  Users,
} from "lucide-react";

import { normalizeWhatsappNumber } from "@/lib/commercial-utils";
import type {
  AdminWaSettings,
  RegisteredLeadSummary,
  WhatsappProvider,
} from "@/lib/whatsapp-notifier";

interface AdminWaAndLeadsSectionProps {
  accessToken: string;
}

const CALLMEBOT_ACTIVATE_WA_URL =
  "https://wa.me/34644519523?text=" +
  encodeURIComponent("I allow callmebot to send me messages");

function buildLeadFollowUpWaUrl(fullName: string, phoneWa: string): string | null {
  const norm = normalizeWhatsappNumber(phoneWa);
  if (norm.length < 9) return null;
  const greetingName = fullName.trim() || "Bapak/Ibu";
  const text = [
    `Halo ${greetingName}, salam kenal dari Admin *Smart Soil Monitoring IoT*.`,
    "Terima kasih sudah mendaftar akun gratis di platform pemantauan tanah pintar kami.",
    "Apakah ada komoditas tanaman atau kebutuhan pemantauan kebun yang sedang direncanakan? Kami siap membantu info unit sensor maupun konsultasinya.",
  ].join("\n");
  return `https://wa.me/${norm}?text=${encodeURIComponent(text)}`;
}

export function AdminWaAndLeadsSection({
  accessToken,
}: AdminWaAndLeadsSectionProps) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [showKey, setShowKey] = useState(false);

  const [waEnabled, setWaEnabled] = useState(true);
  const [waProvider, setWaProvider] = useState<WhatsappProvider>("callmebot");
  const [waTargetPhone, setWaTargetPhone] = useState("6287851347355");
  const [waApiKey, setWaApiKey] = useState("");
  const [leads, setLeads] = useState<RegisteredLeadSummary[]>([]);

  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const loadData = useCallback(async () => {
    if (!accessToken) return;
    setLoading(true);
    try {
      const res = await fetch("/api/v1/admin/wa-settings", {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || "Gagal memuat data notifikasi WA & Leads.");
      }
      const s = json.settings as AdminWaSettings;
      setWaEnabled(Boolean(s.wa_enabled));
      setWaProvider(s.wa_provider === "fonnte" ? "fonnte" : "callmebot");
      setWaTargetPhone(s.wa_target_phone || "6287851347355");
      setWaApiKey(s.wa_api_key || "");
      setLeads((json.leads || []) as RegisteredLeadSummary[]);
    } catch (err: unknown) {
      setFeedback({
        type: "error",
        message:
          err instanceof Error
            ? err.message
            : "Gagal memuat pengaturan WhatsApp.",
      });
    } finally {
      setLoading(false);
    }
  }, [accessToken]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleSaveOrTest = async (action: "save" | "test") => {
    setFeedback(null);
    if (action === "test") {
      setTesting(true);
    } else {
      setSaving(true);
    }

    try {
      const res = await fetch("/api/v1/admin/wa-settings", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          action,
          wa_enabled: waEnabled,
          wa_provider: waProvider,
          wa_target_phone: waTargetPhone,
          wa_api_key: waApiKey,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(
          json.error || "Gagal menyimpan/menguji notifikasi WhatsApp."
        );
      }
      setFeedback({
        type: "success",
        message:
          json.message ||
          "Pengaturan notifikasi WhatsApp berhasil diperbarui.",
      });
    } catch (err: unknown) {
      setFeedback({
        type: "error",
        message:
          err instanceof Error
            ? err.message
            : "Terjadi kesalahan saat menghubungi gateway WhatsApp.",
      });
    } finally {
      setSaving(false);
      setTesting(false);
    }
  };

  const customerLeads = leads.filter((l) => l.role !== "owner_admin");

  return (
    <div className="space-y-6">
      {/* ─── 1. Pengaturan Notifikasi WA Otomatis Pendaftar Baru ─────────── */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-xl bg-emerald-500/15 text-emerald-500 shrink-0">
              <BellRing className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Notifikasi WhatsApp Otomatis Pendaftar Akun Baru
                </h3>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${
                    waEnabled && waApiKey.trim().length > 0
                      ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30"
                      : "bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30"
                  }`}
                >
                  {waEnabled && waApiKey.trim().length > 0
                    ? "NOTIF WA AKTIF"
                    : "MENUNGGU API KEY WA"}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Setiap ada pengunjung mendaftar akun gratis, WA Anda otomatis
                menerima Nama, Nomor WA Pendaftar (beserta link chat balik), dan
                Email.
              </p>
            </div>
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer select-none">
            <input
              type="checkbox"
              checked={waEnabled}
              onChange={(e) => setWaEnabled(e.target.checked)}
              className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
            />
            <span>Aktifkan Notif WA</span>
          </label>
        </div>

        {/* Panduan Aktivasi Cepat 1 Menit */}
        {waProvider === "callmebot" ? (
          <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/25 p-3.5 text-xs space-y-2">
            <div className="font-bold text-emerald-800 dark:text-emerald-300">
              Cara Dapat API Key CallMeBot Gratis (Hanya 1 Kali, Rp 0 Selamanya):
            </div>
            <ol className="list-decimal list-inside space-y-1 text-slate-700 dark:text-slate-300">
              <li>
                Klik tombol{" "}
                <a
                  href={CALLMEBOT_ACTIVATE_WA_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-bold text-emerald-700 dark:text-emerald-300 underline"
                >
                  Minta API Key CallMeBot via WA
                  <ExternalLink className="w-3 h-3" />
                </a>{" "}
                dari HP nomor <strong>087851347355</strong> lalu kirim pesan
                tersebut.
              </li>
              <li>
                Tunggu ~10 detik, bot akan membalas dengan angka{" "}
                <strong>APIKey</strong> Anda.
              </li>
              <li>
                Masukkan angka APIKey tersebut pada kolom di bawah, lalu klik{" "}
                <strong>Simpan &amp; Tes Kirim WA</strong>.
              </li>
            </ol>
          </div>
        ) : (
          <div className="rounded-xl bg-sky-500/10 border border-sky-500/25 p-3.5 text-xs text-slate-700 dark:text-slate-300">
            <strong>Mode Fonnte Gateway Indonesia:</strong> Buka{" "}
            <a
              href="https://fonnte.com"
              target="_blank"
              rel="noopener noreferrer"
              className="font-bold text-sky-600 dark:text-sky-400 underline"
            >
              fonnte.com
            </a>
            , hubungkan perangkat WhatsApp pengirim Anda, lalu salin{" "}
            <strong>Device Token</strong> ke kolom API Key/Token di bawah.
          </div>
        )}

        {feedback && (
          <div
            className={`p-3 rounded-xl border text-xs flex items-start gap-2 ${
              feedback.type === "success"
                ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300"
                : "bg-rose-500/10 border-rose-500/30 text-rose-700 dark:text-rose-300"
            }`}
          >
            {feedback.type === "success" ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-500" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-500" />
            )}
            <span>{feedback.message}</span>
          </div>
        )}

        {/* Form Input Gateway */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Jalur Gateway WhatsApp
            </label>
            <select
              value={waProvider}
              onChange={(e) =>
                setWaProvider(
                  e.target.value === "fonnte" ? "fonnte" : "callmebot"
                )
              }
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs font-semibold"
            >
              <option value="callmebot">
                CallMeBot (100% Gratis Pribadi)
              </option>
              <option value="fonnte">Fonnte (WA Gateway Indonesia)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Nomor WA Penerima (Admin)
            </label>
            <div className="relative">
              <Phone className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="tel"
                value={waTargetPhone}
                onChange={(e) => setWaTargetPhone(e.target.value)}
                placeholder="6287851347355"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 pl-8 pr-3 py-2 text-xs font-mono"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              {waProvider === "fonnte"
                ? "Device Token Fonnte"
                : "API Key CallMeBot"}
            </label>
            <div className="relative">
              <KeyRound className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type={showKey ? "text" : "password"}
                value={waApiKey}
                onChange={(e) => setWaApiKey(e.target.value)}
                placeholder={
                  waProvider === "fonnte"
                    ? "Tempel Token Fonnte..."
                    : "Contoh: 1234567"
                }
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 pl-8 pr-9 py-2 text-xs font-mono"
              />
              <button
                type="button"
                onClick={() => setShowKey((s) => !s)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                aria-label="Tampilkan API Key"
              >
                {showKey ? (
                  <EyeOff className="w-3.5 h-3.5" />
                ) : (
                  <Eye className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1">
          <button
            type="button"
            disabled={saving || testing}
            onClick={() => handleSaveOrTest("save")}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border border-slate-200 dark:border-slate-700 hover:border-emerald-500 text-slate-700 dark:text-slate-200 transition disabled:opacity-50"
          >
            {saving ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Save className="w-3.5 h-3.5" />
            )}
            Simpan Pengaturan
          </button>

          <button
            type="button"
            disabled={saving || testing || !waApiKey.trim()}
            onClick={() => handleSaveOrTest("test")}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white transition disabled:opacity-50 shadow-sm"
          >
            {testing ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Send className="w-3.5 h-3.5" />
            )}
            Simpan &amp; Tes Kirim WA ke Admin
          </button>
        </div>
      </section>

      {/* ─── 2. Tabel Daftar Pendaftar Akun Gratis (Calon Pembeli / Leads) ── */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-sky-500/15 text-sky-500">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Daftar Pendaftar Akun Gratis (Calon Pembeli / Leads)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Total {customerLeads.length} pendaftar pelanggan • Klik tombol
                hijau untuk langsung menyapa calon pembeli via WhatsApp
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={() => void loadData()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border border-slate-200 dark:border-slate-700 hover:border-sky-500 text-slate-600 dark:text-slate-300 transition"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`}
            />
            Segarkan Daftar
          </button>
        </div>

        {loading ? (
          <div className="py-8 flex items-center justify-center gap-2 text-xs text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin text-emerald-500" />
            <span>Memuat daftar pendaftar akun...</span>
          </div>
        ) : customerLeads.length === 0 ? (
          <div className="p-6 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-dashed border-slate-200 dark:border-slate-700 text-center text-xs text-slate-500">
            Belum ada pelanggan eksternal yang mendaftar akun gratis. Begitu ada
            pendaftar baru, nama dan nomor WhatsApp mereka otomatis muncul di
            sini dan dikirim ke WA Anda.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] uppercase text-slate-500">
                  <th className="py-2.5 pr-3 font-bold">Nama Pendaftar</th>
                  <th className="py-2.5 px-3 font-bold">Nomor WhatsApp</th>
                  <th className="py-2.5 px-3 font-bold">Email Akun</th>
                  <th className="py-2.5 px-3 font-bold">Status Alat</th>
                  <th className="py-2.5 px-3 font-bold">Waktu Daftar</th>
                  <th className="py-2.5 pl-3 font-bold text-right">
                    Aksi Follow-Up
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {customerLeads.map((lead) => {
                  const waUrl = buildLeadFollowUpWaUrl(
                    lead.full_name,
                    lead.phone_wa
                  );
                  return (
                    <tr key={lead.user_id}>
                      <td className="py-3 pr-3 font-bold text-slate-900 dark:text-white">
                        {lead.full_name || "Tanpa Nama"}
                      </td>
                      <td className="py-3 px-3 font-mono text-slate-700 dark:text-slate-300">
                        {lead.phone_wa || "—"}
                      </td>
                      <td className="py-3 px-3 text-slate-600 dark:text-slate-400">
                        {lead.email}
                      </td>
                      <td className="py-3 px-3">
                        {lead.claimed_devices_count > 0 ? (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                            Sudah Beli ({lead.claimed_devices_count} Alat)
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-600 dark:text-amber-400">
                            Akun Gratis (Prospek Baru)
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-slate-500">
                        {new Date(lead.created_at).toLocaleString("id-ID", {
                          day: "2-digit",
                          month: "short",
                          year: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </td>
                      <td className="py-3 pl-3 text-right">
                        {waUrl ? (
                          <a
                            href={waUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-bold bg-emerald-600 hover:bg-emerald-500 text-white transition"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            Sapa via WA
                          </a>
                        ) : (
                          <span className="text-slate-400 text-[11px]">
                            No. WA kosong
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
