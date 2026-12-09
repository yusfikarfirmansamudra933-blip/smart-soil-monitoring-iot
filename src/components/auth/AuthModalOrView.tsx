"use client";

import React, { useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  Phone,
  ShieldCheck,
  Sprout,
  User,
  X,
} from "lucide-react";
import { signInWithEmail, signUpWithEmail } from "@/lib/auth-client";
import { SmkTeknikPalBrand } from "@/components/common/SmkTeknikPalBrand";

export interface AuthModalOrViewProps {
  /** Tampilkan sebagai modal overlay (`true`) atau halaman penuh (`false`). */
  isModal?: boolean;
  /** Callback saat modal ditutup (khusus mode modal). */
  onClose?: () => void;
  /** Callback saat login atau registrasi berhasil dengan sesi aktif. */
  onAuthSuccess?: (session: Session) => void;
  /** Tab awal yang aktif saat komponen dibuka. */
  initialTab?: "login" | "register";
  /** Judul opsional untuk kustomisasi konteks. */
  title?: string;
  /** Subjudul opsional untuk kustomisasi konteks. */
  subtitle?: string;
}

type AuthTab = "login" | "register";

export default function AuthModalOrView({
  isModal = false,
  onClose,
  onAuthSuccess,
  initialTab = "login",
  title,
  subtitle,
}: AuthModalOrViewProps) {
  const [activeTab, setActiveTab] = useState<AuthTab>(initialTab);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [phoneWa, setPhoneWa] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [confirmationNotice, setConfirmationNotice] = useState<string | null>(
    null
  );

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (!isModal || !onClose) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isLoading) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isModal, onClose, isLoading]);

  function handleTabSwitch(tab: AuthTab) {
    setActiveTab(tab);
    setErrorMessage(null);
    setConfirmationNotice(null);
  }

  function validateForm(): string | null {
    const cleanEmail = email.trim();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return "Masukkan alamat email yang valid.";
    }
    if (!password || password.length < 6) {
      return "Kata sandi minimal harus terdiri dari 6 karakter.";
    }
    if (activeTab === "register") {
      if (fullName.trim().length < 2) {
        return "Masukkan nama lengkap Anda (minimal 2 karakter).";
      }
      const digitsOnly = phoneWa.replace(/\D/g, "");
      if (digitsOnly.length < 9 || digitsOnly.length > 16) {
        return "Masukkan nomor WhatsApp aktif yang valid (contoh: 081234567890).";
      }
    }
    return null;
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrorMessage(null);
    setConfirmationNotice(null);

    const validationError = validateForm();
    if (validationError) {
      setErrorMessage(validationError);
      return;
    }

    setIsLoading(true);
    try {
      if (activeTab === "login") {
        const res = await signInWithEmail(email, password);
        if (res.error) {
          setErrorMessage(res.error);
          return;
        }
        if (res.session) {
          onAuthSuccess?.(res.session);
          if (isModal) onClose?.();
        } else {
          setErrorMessage(
            "Sesi gagal dibuat. Silakan coba masuk kembali dalam beberapa saat."
          );
        }
      } else {
        const res = await signUpWithEmail({
          email,
          password,
          fullName,
          phoneWa,
        });
        if (res.error) {
          setErrorMessage(res.error);
          return;
        }
        if (res.needsEmailConfirmation) {
          setConfirmationNotice(
            `Akun berhasil dibuat untuk ${email.trim()}. Silakan buka email Anda dan klik tautan verifikasi sebelum masuk ke dashboard.`
          );
          setPassword("");
          setActiveTab("login");
          return;
        }
        if (res.session) {
          onAuthSuccess?.(res.session);
          if (isModal) onClose?.();
        }
      }
    } catch {
      setErrorMessage("Terjadi kesalahan tak terduga. Silakan coba lagi.");
    } finally {
      setIsLoading(false);
    }
  }

  const cardContent = (
    <div className="relative w-full max-w-md overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-2xl dark:border-slate-700/80 dark:bg-slate-900">
      {/* Top Accent Bar */}
      <div className="h-1.5 w-full bg-gradient-to-r from-emerald-500 via-teal-500 to-sky-500" />

      {isModal && onClose && (
        <button
          type="button"
          onClick={onClose}
          disabled={isLoading}
          aria-label="Tutup jendela masuk"
          className="absolute right-4 top-4 rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
        >
          <X className="h-5 w-5" />
        </button>
      )}

      <div className="p-6 sm:p-8">
        {/* Brand Header */}
        <div className="mb-6 flex items-start gap-3.5 pr-6">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-md shadow-emerald-600/25">
            <Sprout className="h-6 w-6" />
          </div>
          <div>
            <h2 className="text-lg font-bold tracking-tight text-slate-900 dark:text-white">
              {title || "Smart Soil Monitoring IoT"}
            </h2>
            <p className="mt-0.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              {subtitle ||
                "Masuk atau daftar akun petani untuk mengklaim unit sensor ESP32-S3 Anda dan memantau lahan secara real-time."}
            </p>
          </div>
        </div>

        {/* Mode Switch Tabs */}
        <div className="mb-5 grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1 dark:bg-slate-800/90">
          <button
            type="button"
            onClick={() => handleTabSwitch("login")}
            disabled={isLoading}
            className={`rounded-lg px-3 py-2 text-xs font-semibold transition sm:text-sm ${
              activeTab === "login"
                ? "bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white"
                : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
            }`}
          >
            Masuk
          </button>
          <button
            type="button"
            onClick={() => handleTabSwitch("register")}
            disabled={isLoading}
            className={`rounded-lg px-3 py-2 text-xs font-semibold transition sm:text-sm ${
              activeTab === "register"
                ? "bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white"
                : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
            }`}
          >
            Daftar Akun Petani
          </button>
        </div>

        {/* Notices */}
        {confirmationNotice && (
          <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs leading-relaxed text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-200">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <span>{confirmationNotice}</span>
          </div>
        )}

        {errorMessage && (
          <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs leading-relaxed text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/50 dark:text-rose-200">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Auth Form */}
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          {activeTab === "register" && (
            <>
              <div>
                <label
                  htmlFor="auth-full-name"
                  className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Nama Lengkap
                </label>
                <div className="relative">
                  <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="auth-full-name"
                    type="text"
                    autoComplete="name"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Contoh: Budi Santoso"
                    disabled={isLoading}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800/70 dark:text-white dark:placeholder:text-slate-500 dark:focus:border-emerald-500 dark:focus:bg-slate-800"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="auth-phone-wa"
                  className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Nomor WhatsApp Aktif
                </label>
                <div className="relative">
                  <Phone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="auth-phone-wa"
                    type="tel"
                    autoComplete="tel"
                    required
                    value={phoneWa}
                    onChange={(e) => setPhoneWa(e.target.value)}
                    placeholder="Contoh: 081234567890"
                    disabled={isLoading}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800/70 dark:text-white dark:placeholder:text-slate-500 dark:focus:border-emerald-500 dark:focus:bg-slate-800"
                  />
                </div>
              </div>
            </>
          )}

          <div>
            <label
              htmlFor="auth-email"
              className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Alamat Email
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                id="auth-email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nama@contoh.com"
                disabled={isLoading}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800/70 dark:text-white dark:placeholder:text-slate-500 dark:focus:border-emerald-500 dark:focus:bg-slate-800"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="auth-password"
              className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              {activeTab === "login"
                ? "Kata Sandi"
                : "Buat Kata Sandi Akun Baru"}
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                id="auth-password"
                type={showPassword ? "text" : "password"}
                autoComplete={
                  activeTab === "login" ? "current-password" : "new-password"
                }
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={
                  activeTab === "login"
                    ? "Masukkan kata sandi akun Anda"
                    : "Buat sandi bebas (minimal 6 karakter)"
                }
                disabled={isLoading}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800/70 dark:text-white dark:placeholder:text-slate-500 dark:focus:border-emerald-500 dark:focus:bg-slate-800"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                disabled={isLoading}
                aria-label={
                  showPassword
                    ? "Sembunyikan kata sandi"
                    : "Tampilkan kata sandi"
                }
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 transition hover:text-slate-700 dark:hover:text-slate-200"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={isLoading}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-md shadow-emerald-600/20 transition hover:bg-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-500/40 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isLoading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>
                  {activeTab === "login"
                    ? "Memverifikasi Akun..."
                    : "Mendaftarkan Akun..."}
                </span>
              </>
            ) : (
              <span>
                {activeTab === "login"
                  ? "Masuk ke Dashboard"
                  : "Daftar Akun Petani"}
              </span>
            )}
          </button>
        </form>

        {/* Security Footer */}
        <div className="mt-5 flex items-center justify-center gap-1.5 border-t border-slate-100 pt-4 text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
          <span>Dilindungi Enkripsi Supabase Auth &amp; Isolasi Data Multi-Tenant</span>
        </div>

        {/* School Creator Credit */}
        <SmkTeknikPalBrand variant="auth" />
      </div>
    </div>
  );

  if (isModal) {
    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
        role="dialog"
        aria-modal="true"
        aria-label="Autentikasi Smart Soil Monitoring IoT"
        onClick={(e) => {
          if (e.target === e.currentTarget && !isLoading) {
            onClose?.();
          }
        }}
      >
        {cardContent}
      </div>
    );
  }

  return (
    <div className="flex min-h-[75vh] w-full items-center justify-center px-4 py-10">
      {cardContent}
    </div>
  );
}
