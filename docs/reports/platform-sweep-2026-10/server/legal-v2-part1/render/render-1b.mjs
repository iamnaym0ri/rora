// Part 1b local confirmation: this build (vite preview, 127.0.0.1:4391) with the CURRENT production API response.
// The one legal-catalog request is passed through to https://api.rorasocial.com and answered with the live body
// unmodified (GET, public). No date or notice is simulated. Other outside calls are aborted; the app's
// "temporarily unavailable" layer that this raises is closed before reading.
import fs from "node:fs";
import { createRequire } from "node:module";
const require = createRequire("/home/iamnaym0ri/rora-legal-v2/wt/rora-frontend/package.json");
const { chromium } = require("@playwright/test");
const catalog = JSON.parse(fs.readFileSync("/home/iamnaym0ri/rora-legal-v2/wt/shared/legal/catalog.json", "utf8"));
const SUMMARY = JSON.parse(fs.readFileSync("/home/iamnaym0ri/rora-legal-v2/upcoming-paras.json", "utf8"));
const BASE = "http://127.0.0.1:4391";
const out = { liveCatalog: null };
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 1000 } });
const aborted = [];
await ctx.route("**/*", async (route) => {
  const url = new URL(route.request().url());
  if (url.pathname === "/rora/main/legal/catalog") {
    const live = await route.fetch({ url: "https://api.rorasocial.com/rora/main/legal/catalog", headers: { "user-agent": "Mozilla/5.0 rora-ops-local-render" } });
    const body = await live.text();
    const j = JSON.parse(body);
    out.liveCatalog = { status: live.status(), upcoming: j.upcoming, current: j.current, sha256: (await import("node:crypto")).createHash("sha256").update(body).digest("hex") };
    return route.fulfill({ response: live, body });
  }
  if (url.origin === BASE) return route.continue();
  aborted.push(url.host + url.pathname); return route.abort();
});
const page = await ctx.newPage();
const closeLayer = async () => { const b = page.locator(".rora-service-layer").getByRole("button", { name: "Close" }); if (await b.count()) await b.first().click().catch(() => {}); await page.waitForTimeout(200); };
for (const name of ["privacy", "terms"]) {
  await page.goto(`${BASE}/${name}`, { waitUntil: "networkidle" });
  await page.getByText(/Read the updated/).first().waitFor({ timeout: 20000 }).catch(() => {});
  await closeLayer();
  out[name] = { notice: await page.locator("p", { hasText: "Read the updated" }).first().innerText().catch(() => null),
    link: await page.getByRole("link", { name: /Read the updated/ }).first().getAttribute("href").catch(() => null) };
  await page.screenshot({ path: `/home/iamnaym0ri/rora-legal-v2/render/live-${name}.png` });
}
await page.goto(`${BASE}/legal/upcoming`, { waitUntil: "networkidle" }); await page.waitForTimeout(400); await closeLayer();
const summary = await page.evaluate(() => { const h = document.getElementById("what-changes-title"); const art = h?.closest("section, article") || h?.parentElement; return art ? [...art.querySelectorAll("p")].map((p) => p.textContent) : []; });
out.upcoming = { status: await page.locator("p", { hasText: /Terms of Service and Privacy Policy are published/ }).first().innerText().catch(() => null),
  summaryParagraphs: summary.filter((t) => !/^Section \d+ \/ \d+$/.test(t)),
  summaryExact: JSON.stringify(summary.filter((t) => !/^Section \d+ \/ \d+$/.test(t))) === JSON.stringify(SUMMARY),
  links: await page.$$eval("a[href*='/legal/upcoming?document=']", (as) => as.map((a) => ({ text: a.textContent.trim(), href: a.getAttribute("href") }))) };
await page.screenshot({ path: "/home/iamnaym0ri/rora-legal-v2/render/live-upcoming.png" });
for (const kind of ["privacy", "terms"]) {
  const doc = catalog.documents[catalog.upcoming[kind]];
  await page.goto(`${BASE}/legal/upcoming?document=${encodeURIComponent(doc.id)}`, { waitUntil: "networkidle" }); await page.waitForTimeout(400); await closeLayer();
  const shown = await page.evaluate(() => [...document.querySelectorAll("h2[id$='-title']")].map((h) => { const art = h.closest("section, article") || h.parentElement;
    return { id: h.id, title: h.textContent.trim(), paragraphs: art ? [...art.querySelectorAll("p")].map((p) => p.textContent) : [] }; }));
  const exp = doc.content.sections;
  out[`doc-${kind}`] = { id: doc.id, header: await page.locator("p", { hasText: /^Version / }).first().innerText().catch(() => null),
    sections: `${shown.length}/${exp.length}`, titlesMatch: shown.length === exp.length && shown.every((s, i) => s.title === exp[i].title),
    idsMatch: shown.every((s, i) => s.id === `${exp[i].id}-title`), everyParagraphRendered: shown.every((s, i) => exp[i].paragraphs.every((p) => s.paragraphs.includes(p))),
    bulletParagraphsRendered: shown.flatMap((s) => s.paragraphs).filter((p) => p.startsWith("• ")).length };
  if (kind === "privacy") {
    const entry = page.getByRole("button", { name: /Child safety: preservation/ }).first();
    if (await entry.count()) { await entry.click().catch(() => {}); await page.waitForTimeout(400); }
    await page.screenshot({ path: "/home/iamnaym0ri/rora-legal-v2/render/live-doc-privacy-p16.png" });
  }
}
out.abortedOutside = [...new Set(aborted)];
await browser.close();
console.log(JSON.stringify(out, null, 1));
