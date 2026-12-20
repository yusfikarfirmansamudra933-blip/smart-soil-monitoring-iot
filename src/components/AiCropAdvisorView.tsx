"use client";

/**
 * Komponen Utama: AiCropAdvisorView
 * Asisten AI Agronomi & Dokter Daun interaktif dengan input teks, suara Bahasa Indonesia,
 * analisis foto daun, auto-kalibrasi profil tanaman, dan integrasi sensor tanah live.
 */

import Image from "next/image";
import React, { useEffect, useRef, useState } from "react";
import {
  Bot,
  Bug,
  Camera,
  CheckCircle2,
  Loader2,
  Mic,
  MicOff,
  Send,
  Sprout,
  Volume2,
  X,
} from "lucide-react";

import { LeafColorMetrics } from "@/lib/agronomy-expert";
import { SoilDeviceConfig, SoilDeviceStatus, SoilTelemetryRecord } from "@/lib/types";
import { CropTargetSummaryHeader } from "@/components/ai/CropTargetSummaryHeader";
import {
  analyzeAndCompressLeafImage,
  BrowserSpeechRecognition,
  BrowserSpeechRecognitionEvent,
  buildQuickTopics,
  ChatMessage,
  QUICK_CROPS,
  speakIndonesian,
} from "@/components/ai/leafImageUtils";

// ─── Props Interface ────────────────────────────────────────────────────────

interface AiCropAdvisorProps {
  config: SoilDeviceConfig;
  latest: SoilTelemetryRecord | null;
  deviceStatus: SoilDeviceStatus;
  accessToken?: string | null;
  onConfigUpdated: (newCfg: SoilDeviceConfig) => void;
}

// ─── Markdown Text Renderer ─────────────────────────────────────────────────

function renderFormattedText(raw: string) {
  return raw.split("\n").map((line, i) => {
    const parts = line.split(/(\*\*[^*]+\*\*)/g);
    return (
      <p key={i} className={line.trim() === "" ? "h-2" : "leading-relaxed"}>
        {parts.map((part, idx) =>
          part.startsWith("**") && part.endsWith("**") ? (
            <strong key={idx} className="font-bold text-slate-900 dark:text-white">
              {part.slice(2, -2)}
            </strong>
          ) : (
            <span key={idx}>{part}</span>
          )
        )}
      </p>
    );
  });
}

// ─── Component ──────────────────────────────────────────────────────────────

export function AiCropAdvisorView({
  config,
  latest,
  deviceStatus,
  accessToken = null,
  onConfigUpdated,
}: AiCropAdvisorProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "welcome",
      role: "assistant",
      content:
        "Halo! Saya **Asisten AI & Dokter Daun** Anda (aktif penuh tanpa API Key).\n- **Ketik / Bicara (Mikrofon):** Sebutkan tanaman, tanya pupuk, hama, atau penyakit.\n- **Kamera Daun:** Unggah/potret foto daun tanaman sakit untuk didiagnosis bersama data sensor tanah *live*!",
    },
  ]);
  const [localOnly, setLocalOnly] = useState(false);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [autoSpeak, setAutoSpeak] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [pendingPhoto, setPendingPhoto] = useState<{
    dataUrl: string;
    metrics: LeafColorMetrics;
  } | null>(null);

  const bottomRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);

  // Auto-scroll ke pesan terbaru
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, sending]);

  // Bersihkan sesi speech synthesis / recognition saat unmount
  useEffect(() => {
    return () => {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
      recognitionRef.current?.stop();
    };
  }, []);

  const activeCropLabel = config.active_crop || "Umum";
  const quickTopics = buildQuickTopics(activeCropLabel);

  // ─── Chat API Submission ──────────────────────────────────────────────────

  const sendFarmerMessage = async (textOverride?: string) => {
    const rawText = (textOverride ?? input).trim();
    const photoSnap = pendingPhoto;
    if ((!rawText && !photoSnap) || sending) return;

    const displayContent = rawText || "Tolong periksa kondisi daun tanaman saya pada foto ini.";

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      content: displayContent,
      imagePreview: photoSnap?.dataUrl,
    };

    setMessages((prev) => [...prev, userMsg]);
    if (!textOverride) setInput("");
    setPendingPhoto(null);
    setSending(true);

    try {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (accessToken) {
        headers.Authorization = `Bearer ${accessToken}`;
      }

      const res = await fetch("/api/v1/ai/chat", {
        method: "POST",
        headers,
        body: JSON.stringify({
          device_id: deviceStatus.device_id || config.device_id,
          message: displayContent,
          local_only: localOnly,
          image_base64: photoSnap?.dataUrl || null,
          leaf_metrics: photoSnap?.metrics || null,
          history: messages.slice(-4).map((m) => ({
            role: m.role,
            content: m.content,
          })),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Gagal menghubungi Asisten AI.");
      }

      let appliedSummary: ChatMessage["appliedCrop"] | undefined;
      let outcome = "";
      if (data.proposal) {
        const p = data.proposal;
        const describe = (c: SoilDeviceConfig) =>
          [
            c.active_crop,
            "pH " + c.ph_min_alarm + "–" + c.ph_max_alarm,
            "kelembapan " + c.moisture_min_alarm + "–" + c.moisture_max_alarm + "%",
            "suhu " + c.temp_min_alarm + "–" + c.temp_max_alarm + "°C",
          ].join(", ");
        if (
          window.confirm(
            "Terapkan batas alarm baru?\nSaat ini: " + describe(config) + "\nUsulan: " + describe(p)
          )
        ) {
          const saved = await fetch("/api/v1/ai/chat", {
            method: "POST",
            headers,
            body: JSON.stringify({
              action: "apply",
              device_id: config.device_id,
              proposal: p,
              version: data.version,
            }),
          });
          const result = await saved.json();
          if (!saved.ok || !result.appliedConfig)
            throw new Error(result.error || "Target belum tersimpan");
          data.appliedConfig = result.appliedConfig;
          outcome = "Target baru tersimpan.";
        } else outcome = "Usulan tidak diterapkan. Pengaturan tetap.";
      }
      if (data.appliedConfig) {
        onConfigUpdated(data.appliedConfig as SoilDeviceConfig);
        appliedSummary = {
          cropName: data.appliedConfig.active_crop || "Tanaman",
          phMin: Number(data.appliedConfig.ph_min_alarm),
          phMax: Number(data.appliedConfig.ph_max_alarm),
          moistureMin: Number(data.appliedConfig.moisture_min_alarm),
          moistureMax: Number(data.appliedConfig.moisture_max_alarm),
          tempMin: Number(data.appliedConfig.temp_min_alarm),
          tempMax: Number(data.appliedConfig.temp_max_alarm),
        };
      }

      const source =
        data.engine === "agronomy-expert-engine"
          ? "Pakar lokal" + (photoSnap ? " · perkiraan warna daun" : "")
          : "AI cloud";
      const replyText = [source, String(data.reply || ""), outcome].filter(Boolean).join("\n\n");
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          content: replyText,
          appliedCrop: appliedSummary,
        },
      ]);

      if (autoSpeak && replyText) {
        speakIndonesian(replyText);
      }
    } catch (err: unknown) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: "assistant",
          content: `Maaf, terjadi kendala koneksi: ${
            err instanceof Error ? err.message : "Unknown error"
          }`,
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  // ─── Voice Microphone & Photo Handlers ────────────────────────────────────

  const handleToggleVoiceMic = () => {
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => BrowserSpeechRecognition;
      webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      alert(
        "Browser ini belum mendukung input suara. Gunakan Google Chrome di Android atau Desktop."
      );
      return;
    }

    const rec = new SpeechRec();
    rec.lang = "id-ID";
    rec.interimResults = true;
    rec.continuous = false;

    let finalSpoken = "";
    rec.onresult = (event: BrowserSpeechRecognitionEvent) => {
      let combined = "";
      for (let i = 0; i < event.results.length; i++) {
        combined += event.results[i][0].transcript;
        if (event.results[i].isFinal) {
          finalSpoken = combined;
        }
      }
      setInput(combined);
    };
    rec.onerror = () => setIsListening(false);
    rec.onend = () => {
      setIsListening(false);
      if (finalSpoken.trim()) {
        setInput("");
        sendFarmerMessage(finalSpoken.trim());
      }
    };

    recognitionRef.current = rec;
    setIsListening(true);
    rec.start();
  };

  const handlePhotoSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const processed = await analyzeAndCompressLeafImage(file);
      setPendingPhoto(processed);
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Gagal memproses foto daun.");
    }
  };

  const handleToggleAutoSpeak = () => {
    const next = !autoSpeak;
    setAutoSpeak(next);
    if (!next && typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
  };

  // ─── Live Non-Stale Sensor Values ─────────────────────────────────────────

  const espOnline = deviceStatus.esp32_status === "online";
  const livePh =
    espOnline && latest?.sensor_status?.ph !== "not_connected" ? (latest?.soil_ph ?? null) : null;
  const liveMoist =
    espOnline && latest?.sensor_status?.dms !== "not_connected"
      ? (latest?.soil_moisture ?? null)
      : null;
  const liveTemp =
    espOnline && latest?.sensor_status?.temperature !== "not_connected"
      ? (latest?.soil_temperature ?? null)
      : null;

  return (
    <div className="space-y-5">
      {/* Top Active Crop & Target Calibration Summary */}
      <CropTargetSummaryHeader
        activeCropLabel={activeCropLabel}
        config={config}
        autoSpeak={autoSpeak}
        onToggleAutoSpeak={handleToggleAutoSpeak}
        livePh={livePh}
        liveMoist={liveMoist}
        liveTemp={liveTemp}
      />

      {/* Chat Container */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col h-[580px]">
        {/* Quick Crop & Topic Bars */}
        <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-950/50 border-b border-slate-200 dark:border-slate-800 space-y-2">
          <div className="flex items-center gap-2 overflow-x-auto">
            <span className="text-[11px] font-bold text-slate-500 shrink-0 flex items-center gap-1">
              <Sprout className="w-3.5 h-3.5 text-emerald-500" /> Set Tanaman:
            </span>
            {QUICK_CROPS.map((crop) => (
              <button
                key={crop}
                type="button"
                disabled={sending}
                onClick={() => sendFarmerMessage(`Saya menanam ${crop}`)}
                className="px-2.5 py-1 rounded-full text-xs font-semibold bg-white dark:bg-slate-800 hover:bg-emerald-600 hover:text-white text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 shrink-0 transition disabled:opacity-50"
              >
                {crop}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 overflow-x-auto">
            <span className="text-[11px] font-bold text-slate-500 shrink-0 flex items-center gap-1">
              <Bug className="w-3.5 h-3.5 text-amber-500" /> Konsultasi:
            </span>
            {quickTopics.map((topic) => (
              <button
                key={topic.label}
                type="button"
                disabled={sending}
                onClick={() => sendFarmerMessage(topic.prompt)}
                className="px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-500/10 hover:bg-emerald-600 hover:text-white text-emerald-700 dark:text-emerald-300 border border-emerald-500/25 shrink-0 transition disabled:opacity-50"
              >
                {topic.label}
              </button>
            ))}
          </div>
        </div>

        {/* Messages Scroll Area */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
            >
              <div
                className={`max-w-[88%] sm:max-w-[78%] rounded-2xl px-4 py-3 text-xs sm:text-sm space-y-2.5 ${
                  msg.role === "user"
                    ? "bg-emerald-600 text-white rounded-br-sm"
                    : "bg-slate-100 dark:bg-slate-800/90 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-bl-sm"
                }`}
              >
                {msg.role === "assistant" && (
                  <div className="flex items-center justify-between gap-2 text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                    <span className="flex items-center gap-1.5">
                      <Bot className="w-3.5 h-3.5" />
                      Asisten AI &amp; Dokter Daun
                    </span>
                    <button
                      type="button"
                      onClick={() => speakIndonesian(msg.content)}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/15 hover:bg-emerald-500/25 text-[10px] font-bold"
                      title="Bacakan dengan suara Bahasa Indonesia"
                    >
                      <Volume2 className="w-3 h-3" /> Dengarkan
                    </button>
                  </div>
                )}

                {msg.imagePreview && (
                  <Image
                    unoptimized
                    width={192}
                    height={192}
                    src={msg.imagePreview}
                    alt="Foto daun tanaman"
                    className="rounded-xl max-h-48 w-auto object-cover border border-white/20"
                  />
                )}

                <div className="space-y-1">
                  {msg.role === "assistant" ? renderFormattedText(msg.content) : msg.content}
                </div>

                {msg.appliedCrop && (
                  <div className="mt-2 p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-xs space-y-1">
                    <div className="flex items-center gap-1.5 font-extrabold text-emerald-700 dark:text-emerald-300">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      Auto-Kalibrasi Diterapkan: {msg.appliedCrop.cropName}
                    </div>
                    <div className="grid grid-cols-3 gap-2 pt-1 font-mono text-[11px] text-slate-700 dark:text-slate-200">
                      <div>
                        pH: {msg.appliedCrop.phMin}–{msg.appliedCrop.phMax}
                      </div>
                      <div>
                        Moisture: {msg.appliedCrop.moistureMin}–{msg.appliedCrop.moistureMax}%
                      </div>
                      <div>
                        Suhu: {msg.appliedCrop.tempMin}–{msg.appliedCrop.tempMax}°C
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          ))}

          {sending && (
            <div className="flex justify-start">
              <div className="rounded-2xl rounded-bl-sm px-4 py-3 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center gap-2 text-xs text-slate-500">
                <Loader2 className="w-4 h-4 animate-spin text-emerald-500" />
                Menganalisis kondisi tanaman &amp; tanah...
              </div>
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        {/* Pending Leaf Photo Preview Bar */}
        {pendingPhoto && (
          <div className="px-4 py-2 bg-emerald-950/20 border-t border-emerald-500/30 flex items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2.5">
              <Image
                unoptimized
                width={192}
                height={192}
                src={pendingPhoto.dataUrl}
                alt="Preview daun"
                className="w-10 h-10 rounded-lg object-cover border border-emerald-500/40"
              />
              <div>
                <span className="font-bold text-emerald-600 dark:text-emerald-400 block">
                  Foto Daun Siap Dianalisis
                </span>
                <span className="text-[11px] text-slate-500">
                  Hijau {pendingPhoto.metrics.greenPct.toFixed(0)}% • Kuning{" "}
                  {pendingPhoto.metrics.yellowPct.toFixed(0)}% • Bercak{" "}
                  {pendingPhoto.metrics.brownPct.toFixed(0)}%
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setPendingPhoto(null)}
              className="p-1.5 rounded-lg bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
              title="Hapus foto"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Input Form with Camera + Voice Mic + Send */}
        <label className="text-xs">
          <input
            type="checkbox"
            checked={localOnly}
            onChange={(e) => setLocalOnly(e.target.checked)}
          />{" "}
          Hanya pakar lokal. Jika tidak dicentang, pesan, konteks sensor dan foto dikirim ke
          Pollinations.
        </label>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendFarmerMessage();
          }}
          className="p-3 bg-slate-50 dark:bg-slate-950/60 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2"
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handlePhotoSelected}
            className="hidden"
          />

          <button
            type="button"
            disabled={sending}
            onClick={() => fileInputRef.current?.click()}
            className="p-2.5 rounded-xl bg-white dark:bg-slate-900 hover:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-slate-300 dark:border-slate-700 transition shrink-0"
            title="Potret / Unggah Foto Daun (Dokter Daun AI)"
          >
            <Camera className="w-4 h-4" />
          </button>

          <button
            type="button"
            disabled={sending}
            onClick={handleToggleVoiceMic}
            className={`p-2.5 rounded-xl border transition shrink-0 ${
              isListening
                ? "bg-rose-600 text-white border-rose-500 animate-pulse"
                : "bg-white dark:bg-slate-900 hover:bg-emerald-500/15 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700"
            }`}
            title="Bicara dengan Suara Bahasa Indonesia"
          >
            {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
          </button>

          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={
              isListening
                ? "Mendengarkan suara Anda..."
                : "Ketik pesan, rekam suara, atau kirim foto daun..."
            }
            disabled={sending}
            className="flex-1 px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500"
          />

          <button
            type="submit"
            disabled={sending || (!input.trim() && !pendingPhoto)}
            className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 transition shrink-0"
          >
            <Send className="w-4 h-4" />
            <span className="hidden sm:inline">Kirim</span>
          </button>
        </form>
      </div>
    </div>
  );
}
