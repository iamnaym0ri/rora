/* Showcase alternative layouts — fidelity audit, DESIGN SPEC capture.
 *
 * Read-only. Drives the two approved standalone artifacts
 * (docs/parking.html = Layout A Exhibition Promenade,
 *  docs/parking2.html = Layout B Catalogue Cabinet) through their own harness,
 * at scale 1, with annotations OFF, and records a geometry ledger plus one
 * screenshot per (layout, state, target).
 *
 * It touches no production module and writes only inside this evidence folder.
 * Run:  node docs/reports/self-verse-variant-layer/layouts/showcase-alternative-layouts-fidelity-evidence/capture-design-spec.mjs
 */
import { chromium } from "../../../../../rora-frontend/node_modules/playwright-core/index.mjs";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, "../../../../..");
const OUT = path.join(HERE, "spec");
const LEDGER = path.join(HERE, "ledger", "spec-geometry.ndjson");
fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(path.dirname(LEDGER), { recursive: true });
fs.writeFileSync(LEDGER, "");

const LAYOUTS = [
  { key: "promenade", file: "docs/parking.html", root: ".sxa" },
  { key: "cabinet", file: "docs/parking2.html", root: ".sxb" },
];
const TARGETS = [
  { name: "1440", label: "1440×900", w: 1440, h: 900 },
  { name: "1280", label: "1280×800", w: 1280, h: 800 },
  { name: "1024", label: "1024×768", w: 1024, h: 768 },
  { name: "768", label: "768×1024", w: 768, h: 1024 },
  { name: "390", label: "390×844", w: 390, h: 844 },
  { name: "320", label: "320×720", w: 320, h: 720 },
  { name: "zoom200", label: "zoom 200%", w: 720, h: 450 },
];
// state id -> harness code shown in the <i> of each state button
const STATE_CODE = {
  owner: "A1", member: "A2", public: "A3", denied: "A4",
  wall: "B1", works: "B2", series: "B3", seriesSel: "B4", materials: "B6",
  artist: "B7", work: "B8", composeNew: "B10",
  emptyOwner: "C3", dense: "C6", media: "C7",
  discPop: "D2", loading: "E1", fatal: "E2", setupPartial: "E8", setupDone: "E9",
};
const ALL_TARGET_STATES = ["emptyOwner", "setupPartial", "wall"];
const WIDE_STATES = [
  "works", "series", "seriesSel", "materials", "artist", "work", "discPop",
  "composeNew", "public", "member", "dense", "media", "denied", "loading", "fatal", "setupDone",
];
const WIDE_TARGETS = ["1440", "768", "390"];

async function selectTarget(page, label) {
  await page.evaluate((wanted) => {
    const btn = [...document.querySelectorAll(".hs-b")].find((b) => b.textContent.trim() === wanted);
    if (!btn) throw new Error("target button missing: " + wanted);
    btn.click();
  }, label);
}
async function selectState(page, code) {
  await page.evaluate((wanted) => {
    const btn = [...document.querySelectorAll(".hs-s")].find((b) => b.querySelector("i")?.textContent.trim() === wanted);
    if (!btn) throw new Error("state button missing: " + wanted);
    btn.click();
  }, code);
}
async function ensureAnnotationsOff(page) {
  await page.evaluate(() => {
    const btn = [...document.querySelectorAll(".hs-b")].find((b) => b.textContent.trim() === "ANNOTATIONS");
    if (btn && btn.getAttribute("aria-pressed") === "true") btn.click();
  });
}

/** Geometry read inside the spec frame; the harness scales the frame, so every
 *  box is divided back to CSS px before it is recorded. */
async function readGeometry(page, rootSel) {
  return page.evaluate((rootSel) => {
    const frame = document.querySelector(".hs-frame");
    const scale = frame ? frame.getBoundingClientRect().width / frame.offsetWidth : 1;
    const root = document.querySelector(rootSel);
    const un = (n) => Math.round((n / scale) * 10) / 10;
    const box = (sel, ctx = root) => {
      const el = ctx?.querySelector(sel);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      const fr = frame.getBoundingClientRect();
      const cs = getComputedStyle(el);
      return {
        x: un(r.left - fr.left), y: un(r.top - fr.top), w: un(r.width), h: un(r.height),
        font: cs.font || `${cs.fontWeight} ${cs.fontSize}/${cs.lineHeight} ${cs.fontFamily.split(",")[0]}`,
        fontSize: cs.fontSize, fontFamily: cs.fontFamily.split(",")[0].replace(/["']/g, ""),
        fontWeight: cs.fontWeight, lineHeight: cs.lineHeight, letterSpacing: cs.letterSpacing,
        overflowX: cs.overflowX, overflowY: cs.overflowY, position: cs.position, zIndex: cs.zIndex,
      };
    };
    const texts = (sel, ctx = root) => [...(ctx?.querySelectorAll(sel) || [])].map((e) => e.textContent.trim()).slice(0, 24);
    const scrollers = [...(root?.querySelectorAll("*") || [])]
      .filter((e) => { const cs = getComputedStyle(e); return /(auto|scroll)/.test(cs.overflowY) && e.scrollHeight > e.clientHeight + 2; })
      .map((e) => `${e.tagName}.${String(e.className).slice(0, 40)}`);
    const clipped = [...(root?.querySelectorAll("*") || [])]
      .filter((e) => getComputedStyle(e).overflowY === "hidden" && e.scrollHeight > e.clientHeight + 4)
      .map((e) => ({ el: `${e.tagName}.${String(e.className).slice(0, 40)}`, lost: e.scrollHeight - e.clientHeight }));
    return {
      root: box(":scope", document),
      mains: root?.querySelectorAll("main").length ?? 0,
      h1: texts("h1"), h2: texts("h2"),
      headerBox: box(".sxa-lintel, .sxb-mast"),
      headerText: (root?.querySelector(".sxa-lintel, .sxb-mast"))?.innerText.replace(/\s+/g, " ").trim().slice(0, 240) || "",
      identityBox: box(".sxa-lintel .trail, .sxb-mast .id h1"),
      buttons: [...(root?.querySelectorAll("button") || [])]
        .filter((b) => b.getBoundingClientRect().width > 0)
        .map((b) => b.innerText.replace(/\s+/g, " ").trim()).filter(Boolean).slice(0, 40),
      emptyState: box(".sw-empty"),
      emptyText: (root?.querySelector(".sw-empty"))?.innerText.replace(/\s+/g, " ").trim().slice(0, 200) || "",
      setupBox: box(".sxa-setupband, .sw-setup, [class*=setup]"),
      verticalScrollers: scrollers, verticallyClipped: clipped,
      docOverflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
      scale,
    };
  }, rootSel);
}

const browser = await chromium.launch();
const rows = [];
for (const layout of LAYOUTS) {
  const page = await browser.newPage({ viewport: { width: 1900, height: 1280 }, deviceScaleFactor: 1 });
  await page.addInitScript(() => { try { localStorage.clear(); } catch { /* file:// */ } });
  await page.goto("file://" + path.join(REPO, layout.file), { waitUntil: "load" });
  await page.waitForSelector(".hs-frame", { timeout: 60_000 });
  await page.waitForTimeout(1500);
  await ensureAnnotationsOff(page);

  const plan = [];
  for (const s of ALL_TARGET_STATES) for (const t of TARGETS) plan.push([s, t]);
  for (const s of WIDE_STATES) for (const t of TARGETS.filter((x) => WIDE_TARGETS.includes(x.name))) plan.push([s, t]);

  for (const [stateId, target] of plan) {
    await selectTarget(page, target.label);
    await selectState(page, STATE_CODE[stateId]);
    await page.waitForTimeout(320);
    const geo = await readGeometry(page, layout.root);
    const file = `${layout.key}-${stateId}-${target.name}.png`;
    await page.locator(".hs-frame").screenshot({ path: path.join(OUT, file) });
    const row = { side: "spec", layout: layout.key, state: stateId, target: target.name, w: target.w, h: target.h, file, ...geo };
    rows.push(row);
    fs.appendFileSync(LEDGER, JSON.stringify(row) + "\n");
    process.stdout.write(`spec ${layout.key} ${stateId} ${target.name} scale=${geo.scale.toFixed(2)}\n`);
  }
  await page.close();
}
await browser.close();
console.log(`\nwrote ${rows.length} spec rows -> ${LEDGER}`);
