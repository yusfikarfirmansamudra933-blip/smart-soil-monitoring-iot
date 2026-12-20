import test from "node:test";
import assert from "node:assert/strict";
import { verify } from "node:crypto";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { freshnessMs } from "../src/lib/freshness";
import { extractAiDecisionJson, callKeylessCloudAgronomist } from "../src/lib/ai-agronomist";
import { sendAdminWhatsappNotification } from "../src/lib/whatsapp-notifier";
import { csvPage } from "../src/components/history/historyExportUtils";
import { normalizeTelemetryPayload } from "../src/lib/mqtt-bridge";
test("OTA asli diterima, perubahan satu byte ditolak", () => {
  const blob = readFileSync("public/firmware/esp32s3-latest.bin");
  const key = readFileSync("firmware/esp32_smart_soil/update_key.h", "utf8")
    .split('R"KEY(')[1]
    .split(')KEY"')[0];
  const valid = () => verify("sha256", blob.subarray(256), key, blob.subarray(0, 256));
  assert.equal(blob[256], 233);
  assert.ok(valid());
  blob[300] ^= 1;
  assert.ok(!valid());
  assert.equal(blob.includes("sk_soil_"), false);
});
test("jendela waktu menyesuaikan pengiriman", () => {
  assert.equal(freshnessMs(2), 30000);
  assert.equal(freshnessMs(60), 180000);
});
test("model tidak boleh membuat konfigurasi dari target kosong", () => {
  assert.equal(extractAiDecisionJson('{"should_update_crop":true,"reply":"ok"}'), null);
});
test("gateway dan AI gagal dengan aman tanpa jaringan", async () => {
  const original = globalThis.fetch;
  try {
    globalThis.fetch = async () => Response.json({ status: false });
    assert.equal(
      (
        await sendAdminWhatsappNotification({
          provider: "fonnte",
          targetPhone: "628111111111",
          apiKey: "mock",
          message: "test",
        })
      ).ok,
      false
    );
    globalThis.fetch = async () => {
      throw Error("offline");
    };
    assert.equal(
      await callKeylessCloudAgronomist({
        history: [],
        userMessage: "test",
        sensorContext: "",
        currentConfigContext: "",
        expertReferenceHint: "",
      }),
      null
    );
  } finally {
    globalThis.fetch = original;
  }
});
test("CSV menyambungkan halaman tanpa header ganda", () => {
  const rows = Array.from({ length: 501 }, () => normalizeTelemetryPayload({ soil_ph: 6 }));
  const csv = csvPage(rows.slice(0, 500), true) + csvPage(rows.slice(500), false);
  assert.equal(csv.trim().split("\n").length, 502);
});
test("cache menolak auth, API luar, dan respons gagal", async () => {
  const saved: string[] = [],
    removed: string[] = [];
  const handlers: Record<string, (e: unknown) => void> = {};
  const ctx = {
    self: {
      location: { origin: "https://app.invalid" },
      clients: { claim() {} },
      addEventListener: (name: string, cb: (e: unknown) => void) => (handlers[name] = cb),
    },
    URL,
    caches: {
      keys: async () => ["other", "smart-soil-iot-v8"],
      delete: async (name: string) => removed.push(name),
      open: async () => ({ put: async (r: Request) => saved.push(r.url) }),
    },
    fetch: async (r: Request) => new Response("ok", { status: r.url.includes("icon") ? 500 : 200 }),
  };
  vm.runInNewContext(readFileSync("public/sw.js", "utf8"), ctx);
  const tasks: Promise<unknown>[] = [];
  handlers.activate({ waitUntil: (p: Promise<unknown>) => tasks.push(p) });
  for (const url of [
    "https://db.invalid/auth/v1/user",
    "https://app.invalid/icon-192.svg",
    "https://app.invalid/manifest.json",
    "https://app.invalid/api/v1/a",
  ]) {
    handlers.fetch({
      request: new Request(url),
      respondWith: (p: Promise<unknown>) => tasks.push(p),
    });
  }
  await Promise.all(tasks);
  assert.deepEqual(saved, ["https://app.invalid/manifest.json"]);
  assert.deepEqual(removed, ["smart-soil-iot-v8"]);
});
