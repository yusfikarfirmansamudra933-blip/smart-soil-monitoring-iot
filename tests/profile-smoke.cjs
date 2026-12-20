const { chromium } = require("playwright-core");
const assert = require("node:assert/strict");
async function run() {
  const app = require("next")({ dev: false, hostname: "127.0.0.1" });
  await app.prepare();
  const server = require("node:http").createServer(app.getRequestHandler());
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  let browser;
  try {
    browser = await chromium.launch({
      executablePath:
        process.env.CHROME_PATH || "C:/Program Files/Google/Chrome/Application/chrome.exe",
      headless: true,
    });
    const url = "http://127.0.0.1:" + server.address().port;
    for (const width of [1440, 390, 320]) {
      const page = await browser.newPage({
        viewport: { width, height: 860 },
        serviceWorkers: "block",
      });
      page.setDefaultTimeout(6000);
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await page.route("**/*", (route) => {
        const u = new URL(route.request().url());
        if (u.pathname.endsWith("/rest/v1/soil_program"))
          return width === 320
            ? route.abort()
            : route.fulfill({
                json: {
                  intro: "Profil uji",
                  team: "Tim contoh",
                  impact: "",
                  photos: [],
                  version: "test",
                },
              });
        return u.origin === url ? route.continue() : route.abort();
      });
      await page.goto(url, { waitUntil: "networkidle" });
      await page.locator(".program h1").waitFor();
      if (width !== 320) await page.getByText("Profil uji", { exact: true }).waitFor();
      if (process.env.PROFILE_PREVIEW)
        await page.screenshot({
          path: require("node:path").join(
            require("node:os").tmpdir(),
            "soil-preview-" + width + ".png"
          ),
        });
      assert.ok(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        "overflow " + width
      );
      if (width < 500) {
        await page.getByLabel("Menu navigasi").click();
        await page.locator(".program nav a").first().click();
      }
      await page.getByLabel("Ganti tema").click();
      const tab = page.locator(".p-tabs button").last();
      await tab.click();
      assert.equal(await tab.getAttribute("aria-pressed"), "true");
      await page.locator(".p-gallery button").first().click();
      await page.getByLabel("Tutup gambar").click();
      await page.locator(".p-header .compact").click();
      await page.locator("input[type=email]").waitFor();
      await page.getByLabel("Tutup jendela masuk").click();
      await page.getByText("Daftar gratis").click();
      await page.locator("input[type=tel]").waitFor();
      assert.deepEqual(errors, []);
      console.log("Profil OK", width);
      await page.close();
    }
  } finally {
    await browser?.close();
    server.close();
    await app.close();
  }
}
run().then(
  () => process.exit(0),
  (e) => {
    console.error(e);
    process.exit(1);
  }
);
