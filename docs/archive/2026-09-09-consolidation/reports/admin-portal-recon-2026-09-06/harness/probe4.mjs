import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";
import { installMock, TOKEN } from "./mock.mjs";

const BASE = "http://127.0.0.1:4185";
const OUT = path.resolve("shots-state");
fs.mkdirSync(OUT, { recursive: true });
const out = {};

(async () => {
  const browser = await chromium.launch();

  // ── Error state: every read fails ────────────────────────────────────────
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: "dark" });
    const page = await ctx.newPage();
    await installMock(page, { tier: "root" });
    await page.route(`**/p/${TOKEN}/**`, async (route) => {
      const p = new URL(route.request().url()).pathname.replace(`/p/${TOKEN}`, "");
      if (p === "/auth/me" || p === "/csrf" || route.request().resourceType() === "document" || p.startsWith("/src/") || p.startsWith("/@") || p.startsWith("/node_modules")) return route.fallback();
      return route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ error: "Upstream database is unreachable (SQLSTATE 08006)." }) });
    });
    for (const [name, route] of [["readiness", "/readiness"], ["queue", "/queue"], ["control-plane", "/control-plane"], ["incidents", "/incidents"]]) {
      await page.goto(`${BASE}/p/${TOKEN}${route}`, { waitUntil: "networkidle" });
      await page.waitForTimeout(600);
      out[`error_${name}`] = await page.evaluate(() => {
        const main = document.querySelector(".portal-main__scroll");
        return {
          visibleText: main ? main.innerText.trim().replace(/\s+/g, " ").slice(0, 180) : null,
          hasErrorBlock: !!document.querySelector(".inline-error"),
          hasRetryControl: !!Array.from(document.querySelectorAll("button")).find((b) => /retry|refresh|try again/i.test(b.textContent)),
          contentHeight: main ? main.scrollHeight : null,
        };
      });
      await page.screenshot({ path: path.join(OUT, `error-${name}.png`) });
    }
    await ctx.close();
  }

  // ── Empty state: everything returns empty collections ────────────────────
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: "dark" });
    const page = await ctx.newPage();
    await installMock(page, { tier: "root" });
    await page.route(`**/p/${TOKEN}/**`, async (route) => {
      const p = new URL(route.request().url()).pathname.replace(`/p/${TOKEN}`, "");
      if (p === "/auth/me" || p === "/csrf" || route.request().resourceType() === "document" || p.startsWith("/src/") || p.startsWith("/@") || p.startsWith("/node_modules")) return route.fallback();
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ items: [], reports: [], appeals: [], events: [], accounts: [], users: [], operations: [], riskPolicy: {}, systems: [], incidents: [], counts: {}, verses: [], observations: [], anomalies: [], analyses: [], recommendations: [], policies: [], decisions: [], services: [], recent: [], open: [], versions: [] }) });
    });
    for (const [name, route] of [["queue", "/queue"], ["audit", "/audit"], ["incidents", "/incidents"], ["obs-anomalies", "/control-plane/anomalies"]]) {
      await page.goto(`${BASE}/p/${TOKEN}${route}`, { waitUntil: "networkidle" });
      await page.waitForTimeout(600);
      out[`empty_${name}`] = await page.evaluate(() => {
        const main = document.querySelector(".portal-main__scroll");
        return { visibleText: main ? main.innerText.trim().replace(/\s+/g, " ").slice(0, 200) : null, emptyStateBlocks: document.querySelectorAll(".empty-state").length };
      });
      await page.screenshot({ path: path.join(OUT, `empty-${name}.png`) });
    }
    await ctx.close();
  }

  // ── Slow state: what does a 4s read look like? ───────────────────────────
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: "dark" });
    const page = await ctx.newPage();
    await installMock(page, { tier: "root" });
    await page.route(`**/p/${TOKEN}/platform/readiness`, async (route) => { await new Promise((r) => setTimeout(r, 4000)); return route.fallback(); });
    await page.goto(`${BASE}/p/${TOKEN}/readiness`, { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(900);
    out.loading_readiness = await page.evaluate(() => {
      const main = document.querySelector(".portal-main__scroll");
      return { visibleText: main ? main.innerText.trim().replace(/\s+/g, " ").slice(0, 140) : null, hasSkeleton: !!document.querySelector("[class*=skeleton]"), hasSpinner: !!document.querySelector("[class*=spinner],[class*=pulse]") };
    });
    await page.screenshot({ path: path.join(OUT, "loading-readiness.png") });
    await ctx.close();
  }

  fs.writeFileSync(path.join(OUT, "states.json"), JSON.stringify(out, null, 2));
  console.log(JSON.stringify(out, null, 2));
  await browser.close();
})();
