"use client";

/**
 * Custom Hook: useAppEnvironment
 * Mengelola tema Dark/Light Mode, registrasi Service Worker PWA, status jaringan
 * browser (online/offline), dan prompt instalasi aplikasi PWA Android/Desktop.
 */

import { useCallback, useEffect, useState } from "react";

// ─── Types ──────────────────────────────────────────────────────────────────

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

// ─── Hook Implementation ────────────────────────────────────────────────────

export function useAppEnvironment() {
  const [darkMode, setDarkMode] = useState(true);
  const [isBrowserOffline, setIsBrowserOffline] = useState(false);
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);

  // Sinkronisasi class "dark" pada elemen <html>
  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
  }, [darkMode]);

  // Registrasi Service Worker & event listener Offline/Install PWA
  useEffect(() => {
    if (typeof window === "undefined") return;

    setIsBrowserOffline(!navigator.onLine);
    const handleOnline = () => setIsBrowserOffline(false);
    const handleOffline = () => setIsBrowserOffline(true);

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {
        // Registrasi Service Worker opsional pada mode pengembangan
      });
    }

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener(
        "beforeinstallprompt",
        handleBeforeInstallPrompt
      );
    };
  }, []);

  const toggleDarkMode = useCallback(() => {
    setDarkMode((prev) => !prev);
  }, []);

  const handleInstallPwa = useCallback(async () => {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      setDeferredPrompt(null);
    } else {
      alert(
        "Aplikasi PWA sudah siap! Di Android Chrome, ketuk menu titik tiga (⋮) lalu pilih 'Tambahkan ke Layar Utama / Install App'."
      );
    }
  }, [deferredPrompt]);

  return {
    darkMode,
    toggleDarkMode,
    isBrowserOffline,
    canInstallPwa: Boolean(deferredPrompt),
    handleInstallPwa,
  };
}
