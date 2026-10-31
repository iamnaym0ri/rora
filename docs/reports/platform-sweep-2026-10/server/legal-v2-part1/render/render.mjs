// Local render check (Part 1): the v2 build served by `vite preview` on 127.0.0.1:4391.
// The only API call the legal pages make (/rora/main/legal/catalog) is answered locally; every other
// non-local request is aborted, so nothing reaches production.
//   mode "dated": the notice Part 2 is expected to record (v2 ids, effectiveDate 2026-12-02)
//   mode "undated": the live record as it is today (r5/r6 ids, effectiveDate null)
import fs from "node:fs";
import { createRequire } from "node:module";
const require = createRequire("/home/iamnaym0ri/rora-legal-v2/wt/rora-frontend/package.json");
const { chromium } = require("@playwright/test");
const catalog = JSON.parse(fs.readFileSync("/home/iamnaym0ri/rora-legal-v2/wt/shared/legal/catalog.json", "utf8"));
const BASE = "http://127.0.0.1:4391";
const V2 = catalog.upcoming;
const notices = {
  dated: { terms: V2.terms, privacy: V2.privacy, path: "/legal/upcoming", noticeIntervalDays: 30, publishedAt: "2026-11-01T00:00:00Z", notifiedAt: "2026-11-01T00:00:00Z", effectiveDate: "2026-12-02" },
  undated: { terms: "terms:2026-09-08.r5:d8976c930f732319", privacy: "privacy:2026-09-09.r6:6c07fc4c65bec7d8", path: "/legal/upcoming", noticeIntervalDays: 30, publishedAt: null, notifiedAt: null, effectiveDate: null },
};
const out = {};
const browser = await chromium.launch();
for (const mode of ["dated", "undated"]) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 1000 } });
  const aborted = [];
  await ctx.route("**/*", (route) => {
    const url = route.request().url();
    if (url.includes("/rora/main/legal/catalog")) return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ...catalog, upcoming: notices[mode] }) });
    if (url.startsWith(BASE)) return route.continue();
    aborted.push(new URL(url).host + new URL(url).pathname); return route.abort();
  });
  const page = await ctx.newPage();
  // The aborted outside calls raise the app's "temporarily unavailable" layer; close it before reading.
  const closeLayer = async () => { const b = page.locator(".rora-service-layer").getByRole("button", { name: "Close" }); if (await b.count()) await b.first().click().catch(() => {}); await page.waitForTimeout(200); };
  const res = {};
  for (const [name, path] of [["privacy", "/privacy"], ["terms", "/terms"]]) {
    await page.goto(BASE + path, { waitUntil: "networkidle" });
    await page.getByText(/Read the updated/).first().waitFor({ timeout: 20000 }).catch(() => {});
    if (mode === "dated") await page.getByText(/take effect on/).first().waitFor({ timeout: 10000 }).catch(() => {});
    await closeLayer();
    const notice = await page.locator("p", { hasText: "Read the updated" }).first().innerText().catch(() => null);
    const link = await page.getByRole("link", { name: /Read the updated/ }).first().getAttribute("href").catch(() => null);
    res[name] = { notice, link };
    await page.screenshot({ path: `/home/iamnaym0ri/rora-legal-v2/render/${mode}-${name}.png` });
  }
  await page.goto(BASE + "/legal/upcoming", { waitUntil: "networkidle" });
  await page.waitForTimeout(500); await closeLayer();
  res.upcomingSummary = { status: await page.locator("p", { hasText: /Terms of Service and Privacy Policy/ }).first().innerText().catch(() => null),
    links: await page.$$eval("a[href*='/legal/upcoming?document=']", (as) => as.map((a) => ({ text: a.textContent.trim(), href: a.getAttribute("href") }))) };
  await page.screenshot({ path: `/home/iamnaym0ri/rora-legal-v2/render/${mode}-upcoming.png` });
  if (mode === "dated") {
    for (const kind of ["privacy", "terms"]) {
      const doc = catalog.documents[V2[kind]];
      await page.goto(`${BASE}/legal/upcoming?document=${encodeURIComponent(doc.id)}`, { waitUntil: "networkidle" });
      await page.waitForTimeout(500);
      await closeLayer();
      // The reader keeps every section in the DOM (only the open one is visible): read them all from the DOM.
      const shown = await page.evaluate(() => [...document.querySelectorAll("h2[id$='-title']")].map((h) => {
        const art = h.closest("section, article") || h.parentElement;
        return { id: h.id, title: h.textContent.trim(), paragraphs: art ? [...art.querySelectorAll("p")].map((p) => p.textContent) : [] }; }));
      await page.screenshot({ path: `/home/iamnaym0ri/rora-legal-v2/render/dated-doc-${kind}-first.png` });
      const expected = doc.content.sections;
      const titlesMatch = shown.length === expected.length && shown.every((s, i) => s.title === expected[i].title);
      const idsMatch = shown.every((s, i) => s.id === `${expected[i].id}-title`);
      const parasMatch = shown.every((s, i) => expected[i].paragraphs.every((p) => s.paragraphs.includes(p)));
      const header = await page.locator("p", { hasText: /^Version / }).first().innerText().catch(() => null);
      res[`doc-${kind}`] = { id: doc.id, header, sectionsShown: shown.length, sectionsExpected: expected.length, titlesMatch, idsMatch, everyParagraphRendered: parasMatch };
    }
  }
  res.abortedHosts = [...new Set(aborted)];
  out[mode] = res;
  await ctx.close();
}
await browser.close();
console.log(JSON.stringify(out, null, 1));
