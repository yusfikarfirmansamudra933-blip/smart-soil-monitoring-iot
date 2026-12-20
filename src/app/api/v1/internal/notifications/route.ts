import { createClient } from "@supabase/supabase-js";
import { verifyDeviceApiKey, jsonError, jsonOk } from "@/lib/api-utils";
import { buildSignupWaMessage, sendAdminWhatsappNotification } from "@/lib/whatsapp-notifier";

export const dynamic = "force-dynamic";
export const maxDuration = 45;
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET,
    key = process.env.SUPABASE_SERVICE_ROLE_KEY,
    url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!secret || !verifyDeviceApiKey(req.headers.get("authorization"), "Bearer " + secret))
    return jsonError("Unauthorized", 401);
  if (!key || !url) return jsonError("Konfigurasi server belum lengkap", 503);
  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const offline = await db.rpc("soil_check_offline");
  if (offline.error) return jsonError("Pemeriksaan perangkat gagal", 503);
  const { data: cfg, error } = await db
    .from("soil_admin_settings")
    .select("*")
    .eq("id", 1)
    .maybeSingle();
  if (error) return jsonError("Pengaturan WA tidak tersedia", 503);
  if (!cfg?.wa_enabled || !cfg.wa_api_key) return jsonOk({ sent: 0 });
  const batch = await db.rpc("soil_take_wa");
  if (batch.error) return jsonError("Antrean tidak tersedia", 503);
  let sent = 0;
  for (const row of batch.data ?? []) {
    const result = await sendAdminWhatsappNotification({
      provider: cfg.wa_provider,
      targetPhone: cfg.wa_target_phone,
      apiKey: cfg.wa_api_key,
      message: row.payload.message ?? buildSignupWaMessage(row.payload),
    });
    const saved = await db
      .from("soil_wa_outbox")
      .update(
        result.ok
          ? { sent_at: new Date().toISOString(), last_error: null, payload: {} }
          : { last_error: "Pengiriman gagal" }
      )
      .eq("event_id", row.event_id);
    if (saved.error) return jsonError("Gagal menyimpan hasil pengiriman", 503);
    if (result.ok) sent++;
  }
  return jsonOk({ sent });
}
