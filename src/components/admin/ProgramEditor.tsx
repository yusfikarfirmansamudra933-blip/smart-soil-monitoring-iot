"use client";
import { useEffect, useState } from "react";
import Image from "next/image";
import { getAuthBrowserClient } from "@/lib/auth-client";
import { readProfile, defaultIntro, Profile } from "../program/profile";
export function ProgramEditor({
  participants,
  stations,
  online,
}: {
  participants: number;
  stations: number;
  online: number;
}) {
  const [draft, setDraft] = useState<Profile | null>(null);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  async function load() {
    try {
      setDraft(await readProfile());
      setNotice("");
    } catch {
      setNotice("Profil belum dapat dimuat. Periksa koneksi dan migrasi program.");
    }
  }
  useEffect(() => {
    void load();
  }, []);
  async function upload(file: File) {
    if (!draft) return;
    setBusy(true);
    try {
      if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 10000000)
        throw Error();
      const bitmap = await createImageBitmap(file);
      const canvas = document.createElement("canvas");
      const scale = Math.min(1, 1024 / Math.max(bitmap.width, bitmap.height));
      canvas.width = bitmap.width * scale;
      canvas.height = bitmap.height * scale;
      canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      bitmap.close();
      const src = canvas.toDataURL("image/webp", 0.76);
      if (!src.startsWith("data:image/webp;") || src.length > 240000) throw Error();
      setDraft({ ...draft, photos: [...draft.photos, { src, caption: "" }] });
      setNotice("Isi keterangan lalu terbitkan.");
    } catch {
      setNotice("Pilih foto JPG, PNG atau WebP yang lebih kecil.");
    } finally {
      setBusy(false);
    }
  }
  async function publish() {
    if (!draft) return;
    setBusy(true);
    try {
      const version = crypto.randomUUID();
      const { data, error } = await getAuthBrowserClient()
        .from("soil_program")
        .update({ ...draft, version })
        .eq("id", 1)
        .eq("version", draft.version)
        .select("version")
        .maybeSingle();
      if (error || !data) throw Error();
      setDraft({ ...draft, version });
      setNotice("Profil telah diterbitkan.");
    } catch {
      setNotice("Gagal menyimpan. Salin perubahan Anda lalu muat ulang profil.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <details className="rounded-2xl bg-white dark:bg-slate-900 border border-emerald-600/40 p-5">
      <summary className="cursor-pointer font-bold">
        Profil publik, tim, galeri dan laporan program
      </summary>
      <p role="status" className="my-3">
        {notice}
      </p>
      <button type="button" className="underline text-sm" disabled={busy} onClick={load}>
        Muat ulang profil
      </button>
      {draft && (
        <form
          className="space-y-4 mt-4"
          onSubmit={(e) => {
            e.preventDefault();
            void publish();
          }}
        >
          <fieldset disabled={busy} className="space-y-3">
            <p className="text-sm">
              Semua isi formulir akan terlihat oleh publik. Gunakan foto dengan izin dan hindari
              alamat lahan, PIN atau data pribadi.
            </p>
            {(["intro", "team", "impact"] as const).map((k) => (
              <label className="block font-semibold" key={k}>
                {
                  {
                    intro: "Pengantar",
                    team: "Tim, peran, pembimbing dan mitra",
                    impact: "Kegiatan dan dampak yang sudah diverifikasi",
                  }[k]
                }
                <textarea
                  className="mt-1 w-full rounded-lg border p-3 bg-transparent font-normal"
                  rows={3}
                  value={draft[k]}
                  placeholder={k === "intro" ? defaultIntro : ""}
                  maxLength={{ intro: 600, team: 1200, impact: 800 }[k]}
                  onChange={(e) => setDraft({ ...draft, [k]: e.target.value })}
                />
              </label>
            ))}
            {draft.photos.map((p, i) => (
              <div key={i} className="flex flex-wrap gap-3 items-center">
                <Image src={p.src} width={96} height={64} alt="" unoptimized />
                <input
                  required
                  aria-label="Keterangan foto"
                  maxLength={120}
                  className="border p-2 flex-1 bg-transparent rounded"
                  placeholder="Keterangan foto"
                  value={p.caption}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      photos: draft.photos.map((v, j) =>
                        i === j ? { ...v, caption: e.target.value } : v
                      ),
                    })
                  }
                />
                <button
                  type="button"
                  onClick={() =>
                    setDraft({ ...draft, photos: draft.photos.filter((_, j) => i !== j) })
                  }
                >
                  Hapus foto
                </button>
              </div>
            ))}
            {draft.photos.length < 6 && (
              <label className="block">
                Foto kegiatan (maksimal 6)
                <input
                  type="file"
                  className="block max-w-full text-sm my-2"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void upload(f);
                    e.target.value = "";
                  }}
                />
              </label>
            )}
            <button className="bg-emerald-700 text-white rounded-lg px-4 py-2">
              {busy ? "Memproses…" : "Terbitkan profil"}
            </button>
            <button
              type="button"
              className="ml-4 underline"
              onClick={() => {
                const win = window.open("", "_blank");
                if (!win) return;
                win.document.title = "Laporan Pengabdian Smart Soil";
                const text = win.document.createElement("article");
                text.style.cssText = "white-space:pre-wrap;font:16px/1.6 sans-serif;margin:3em";
                text.textContent = [
                  "SMART SOIL · SMK Teknik PAL Surabaya",
                  "Laporan program pengabdian masyarakat",
                  new Date().toLocaleDateString("id-ID"),
                  draft.intro || defaultIntro,
                  stations +
                    " perangkat · " +
                    online +
                    " online · " +
                    participants +
                    " akun pemilik perangkat",
                  draft.impact,
                  draft.team,
                ].join("\n\n");
                win.document.body.append(text);
                win.print();
              }}
            >
              Cetak laporan / PDF
            </button>
          </fieldset>
        </form>
      )}
    </details>
  );
}
