import { supabase } from "@/lib/supabase";
export const defaultIntro =
  "Siswa SMK Teknik PAL Surabaya mengembangkan alat pemantau tanah bersama program pengabdian masyarakat. Petani dapat memeriksa kondisi lahan dari ponsel dan menggunakan seluruh fitur web secara gratis.";
export type Photo = { src: string; caption: string };
export type Profile = {
  intro: string;
  team: string;
  impact: string;
  photos: Photo[];
  version: string;
};
export async function readProfile(): Promise<Profile> {
  const { data, error } = await supabase
    .from("soil_program")
    .select("intro,team,impact,photos,version")
    .eq("id", 1)
    .single();
  if (error) throw error;
  return {
    ...data,
    photos: data.photos.filter(
      (p: Photo) =>
        typeof p?.caption === "string" &&
        typeof p.src === "string" &&
        p.src.startsWith("data:image/webp;base64,")
    ),
  };
}
