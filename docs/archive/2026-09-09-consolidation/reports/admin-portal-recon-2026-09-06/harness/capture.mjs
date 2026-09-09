// RECON CAPTURE — screenshots + DOM measurements for every portal surface.
// Fixture-driven. Every capture is labelled FIXTURE in the index it writes.
import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";
import { installMock, TOKEN } from "./mock.mjs";

const BASE = process.env.RECON_BASE || "http://127.0.0.1:4185";
const OUT = process.env.RECON_OUT || path.resolve("shots");
const VIEWPORT = { width: Number(process.env.RECON_W || 1440), height: Number(process.env.RECON_H || 900) };
const TIER = process.env.RECON_TIER || "root";
const SUFFIX = process.env.RECON_SUFFIX || "";
const ONLY = process.env.RECON_ONLY || "";

const ROUTES = [
  ["dashboard", "/dashboard"],
  ["queue-pending", "/queue"],
  ["queue-flagged", "/queue?tab=flagged"],
  ["content-detail", "/queue/item/post/9f3a-0000-c71b-4e2d-a88f-0b1d0000"],
  ["reports", "/reports"],
  ["appeals", "/appeals"],
  ["appeal-detail", "/appeals/ap-1000"],
  ["users", "/users"],
  ["user-detail", "/users/5101"],
  ["bug-reports", "/bug-reports"],
  ["bug-report-detail", "/bug-reports/bug-0000-4e2d-a88f"],
  ["feedback", "/feedback"],
  ["feedback-detail", "/feedback/fb-0000-4e2d-a88f"],
  ["performance", "/performance"],
  ["transparency", "/transparency"],
  ["audit", "/audit"],
  ["accounts", "/accounts"],
  ["policy", "/policy"],
  ["emergency", "/emergency"],
  ["system", "/system"],
  ["reservations", "/reservations"],
  ["backer-codes", "/backer-codes"],
  ["readiness", "/readiness"],
  ["support-services", "/support-services"],
  ["control-plane", "/control-plane"],
  ["operations", "/operations"],
  ["verses", "/verses"],
  ["incidents", "/incidents"],
  ["automation", "/automation"],
  ["obs-health", "/control-plane/health"],
  ["obs-systems", "/control-plane/systems"],
  ["obs-system-detail", "/control-plane/systems/moderation.queue"],
  ["obs-observer", "/control-plane/observer"],
  ["obs-observations", "/control-plane/observations"],
  ["obs-anomalies", "/control-plane/anomalies"],
  ["obs-anomaly-detail", "/control-plane/anomalies/00000000-aaaa-4e2d-a88f-0b1d00000000"],
  ["obs-analyses", "/control-plane/analyses"],
  ["obs-reports", "/control-plane/reports"],
  ["obs-recommendations", "/control-plane/recommendations"],
  ["intel-economics", "/control-plane/intelligence/economics"],
  ["intel-reliability", "/control-plane/intelligence/reliability"],
  ["intel-routing", "/control-plane/intelligence/routing"],
  ["intel-health", "/control-plane/intelligence/health"],
  ["intel-accounting", "/control-plane/intelligence/accounting"],
  ["settings", "/settings"],
];

const MEASURE = () => {
  const q = (sel) => Array.from(document.querySelectorAll(sel));
  const box = (el) => {
    const r = el.getBoundingClientRect();
    return { w: Math.round(r.width), h: Math.round(r.height) };
  };
  const desc = (el) => {
    const cls = String(el.className || "").split(/\s+/).filter(Boolean).slice(0, 3).join(".");
    return `${el.tagName.toLowerCase()}${cls ? "." + cls : ""}`;
  };

  const scrollers = [];
  const hOverflow = [];
  const tallSticky = [];
  const clipped = [];

  for (const el of q("*")) {
    const cs = getComputedStyle(el);
    const oy = cs.overflowY;
    const ox = cs.overflowX;
    const canY = oy === "auto" || oy === "scroll";
    const canX = ox === "auto" || ox === "scroll";
    if (canY && el.scrollHeight - el.clientHeight > 2) {
      scrollers.push({ el: desc(el), axis: "y", overflow: oy, scrollHeight: el.scrollHeight, clientHeight: el.clientHeight });
    }
    if (el.scrollWidth - el.clientWidth > 2) {
      hOverflow.push({ el: desc(el), scrollable: canX, overflowX: ox, scrollWidth: el.scrollWidth, clientWidth: el.clientWidth });
    }
    if (cs.position === "sticky") {
      const r = el.getBoundingClientRect();
      const own = oy === "auto" || oy === "scroll";
      tallSticky.push({ el: desc(el), height: Math.round(r.height), viewport: window.innerHeight, tallerThanViewport: r.height > window.innerHeight - 40, hasOwnScroller: own, top: cs.top });
    }
  }

  const scroller = document.querySelector(".portal-main__scroll");
  const table = document.querySelector(".table-scroll");
  const th = document.querySelector(".data-table th");

  // Does the horizontal scrollbar of a wide table sit below the fold?
  let tableScrollbarBelowFold = null;
  if (table) {
    const r = table.getBoundingClientRect();
    tableScrollbarBelowFold = r.bottom > window.innerHeight;
  }

  const interactive = q("button, a[href], input, select, textarea").filter((el) => el.offsetParent !== null).length;
  const badges = q(".status-badge").length;
  const monoRuns = q(".mono, code, pre").length;
  const jsonBlocks = q("pre.json-block").length;

  return {
    documentScrolls: document.documentElement.scrollHeight > document.documentElement.clientHeight + 2,
    mainScroller: scroller ? { scrollHeight: scroller.scrollHeight, clientHeight: scroller.clientHeight, screens: +(scroller.scrollHeight / scroller.clientHeight).toFixed(2), overflowX: getComputedStyle(scroller).overflowX, hasHorizontalOverflow: scroller.scrollWidth - scroller.clientWidth > 2 } : null,
    tableScrollIsVerticalScroller: table ? (table.scrollHeight - table.clientHeight > 2) : null,
    stickyTableHeaderCanStick: th ? (table ? table.scrollHeight - table.clientHeight > 2 : false) : null,
    tableScrollbarBelowFold,
    scrollers,
    horizontalOverflow: hOverflow,
    stickyElements: tallSticky,
    counts: { interactive, badges, monoRuns, jsonBlocks },
    title: document.title,
    h1: (document.querySelector("h1") || {}).textContent || null,
  };
};

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: 1, colorScheme: "dark" });
  const page = await context.newPage();
  const consoleErrors = [];
  page.on("console", (m) => { if (m.type() === "error") consoleErrors.push(m.text().slice(0, 300)); });
  page.on("pageerror", (e) => consoleErrors.push(`PAGEERROR ${String(e.message).slice(0, 300)}`));
  const unhandled = await installMock(page, { tier: TIER });

  const results = {};
  for (const [name, route] of ROUTES) {
    if (ONLY && !name.includes(ONLY)) continue;
    const before = consoleErrors.length;
    try {
      await page.goto(`${BASE}/p/${TOKEN}${route}`, { waitUntil: "networkidle", timeout: 30000 });
      await page.waitForTimeout(500);
      const m = await page.evaluate(MEASURE);
      m.consoleErrors = consoleErrors.slice(before);
      results[name] = m;
      const file = path.join(OUT, `${name}${SUFFIX}.png`);
      await page.screenshot({ path: file, fullPage: false });
      await page.screenshot({ path: path.join(OUT, `${name}${SUFFIX}-full.png`), fullPage: true });
      process.stdout.write(`. ${name}\n`);
    } catch (err) {
      results[name] = { error: String(err.message).slice(0, 200) };
      process.stdout.write(`X ${name}: ${err.message.slice(0, 100)}\n`);
    }
  }

  fs.writeFileSync(path.join(OUT, `measurements${SUFFIX}.json`), JSON.stringify({ viewport: VIEWPORT, tier: TIER, results, unhandledMockPaths: [...new Set(unhandled)] }, null, 2));
  await browser.close();
  console.log(`\nUnmocked paths hit: ${[...new Set(unhandled)].join(", ") || "none"}`);
})();
