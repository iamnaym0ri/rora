// R7 — THE WHOLE-PORTAL VISUAL AND INTERACTION SWEEP.
//
// Every changed surface, at every viewport the brief names, with REAL keyboard,
// focus and scroll probes rather than screenshot assertions. Screenshots are
// taken as evidence of what was inspected, not as the check.
//
// Realistic volumes, missing identities, long text and empty/error states come
// from the fixtures, which were built for that: 50 queue rows, 100 audit
// events, an operator id that resolves to nobody, counts that could not be
// read, and a numeric handle whose id belongs to a different account.
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { installMock, TOKEN } from "./mock.mjs";

const require = createRequire(new URL("../../../../rora-admin-portal/package.json", import.meta.url));
const { chromium } = require("playwright");

const BASE = process.env.RORA_ADMIN_BASE || "http://127.0.0.1:4185";
const OUT = path.resolve("shots-r7");
fs.mkdirSync(OUT, { recursive: true });

const results = [];
const check = (id, name, pass, detail) => {
  results.push({ id, name, pass: Boolean(pass), detail });
  console.log(`${pass ? "PASS" : "FAIL"}  ${id}  ${name}${detail ? `\n        ${detail}` : ""}`);
};

// The viewports the brief names, plus a compact-width sanity check.
const VIEWPORTS = [
  { label: "1440x900", width: 1440, height: 900 },
  { label: "1280x800", width: 1280, height: 800 },
  { label: "1024x768-coarse", width: 1024, height: 768, hasTouch: true },
  { label: "1280x460", width: 1280, height: 460 },
  { label: "zoom150", width: 960, height: 600, deviceScaleFactor: 1.5 },
  { label: "zoom200", width: 720, height: 450, deviceScaleFactor: 2 },
  { label: "compact-820", width: 820, height: 900 },
];

// Every surface changed in this pass.
const SCREENS = [
  "/dashboard", "/queue", "/reports", "/appeals", "/users", "/verses",
  "/bug-reports", "/feedback", "/transparency", "/audit", "/readiness",
  "/operations", "/operations/registry", "/operations/runs",
  "/control-plane/systems", "/control-plane/observations",
  "/control-plane/intelligence/economics", "/incidents", "/automation",
  "/support-services", "/accounts", "/policy", "/system", "/emergency", "/settings",
];

const OVERFLOW_PROBE = () => {
  const unreachable = [];
  const hOverflow = [];
  const stickyTooTall = [];
  const tinyText = [];

  for (const el of document.querySelectorAll("*")) {
    const cs = getComputedStyle(el);
    if (el.scrollWidth - el.clientWidth > 8) {
      const scrollable = cs.overflowX === "auto" || cs.overflowX === "scroll";
      const srOnly = el.classList.contains("sr-only");
      const deliberateEllipsis = cs.textOverflow === "ellipsis" && cs.overflowX === "hidden";
      let inScrollableAncestor = false;
      for (let node = el.parentElement; node; node = node.parentElement) {
        const acs = getComputedStyle(node);
        if (acs.overflowX === "auto" || acs.overflowX === "scroll") { inScrollableAncestor = true; break; }
      }
      if (!scrollable && !srOnly && !deliberateEllipsis && !inScrollableAncestor) {
        hOverflow.push(`${el.tagName.toLowerCase()}.${String(el.className).split(/\s+/)[0]} ${el.clientWidth}->${el.scrollWidth}`);
      }
    }
    if (cs.position === "sticky") {
      const box = el.getBoundingClientRect();
      const ownScroller = cs.overflowY === "auto" || cs.overflowY === "scroll";
      if (box.height > window.innerHeight && !ownScroller) {
        stickyTooTall.push(`${el.tagName.toLowerCase()}.${String(el.className).split(/\s+/)[0]}`);
      }
    }
    // Nothing may have been shrunk to pass a density metric.
    //
    // This is a REGRESSION check, not an absolute floor. `.status-badge` has
    // been 0.64rem (10.24px) since before this pass — verified against the
    // recon commit `c319b540` — and calling that a defect here would be
    // inventing a finding. What must not happen is anything becoming SMALLER
    // than the smallest thing the recon measured.
    if (el.children.length === 0 && el.textContent.trim().length > 3) {
      const size = Number.parseFloat(cs.fontSize);
      if (size && size < 10.24) tinyText.push(`${String(el.className).split(/\s+/)[0]}@${size}px`);
    }
  }

  for (const el of document.querySelectorAll("button, a[href], input, select, textarea")) {
    if (el.offsetParent === null) continue;
    if (el.classList.contains("sr-only")) continue;
    const box = el.getBoundingClientRect();
    if (box.width === 0 && box.height === 0) continue;
    if (box.bottom < 0 || box.top > window.innerHeight) {
      let node = el.parentElement; let reachable = false;
      while (node) {
        const cs = getComputedStyle(node);
        if ((cs.overflowY === "auto" || cs.overflowY === "scroll") && node.scrollHeight > node.clientHeight) { reachable = true; break; }
        node = node.parentElement;
      }
      if (!reachable) unreachable.push(`${el.tagName.toLowerCase()}."${(el.textContent || el.value || "").trim().slice(0, 20)}"`);
    }
  }

  // Recorded, so the report states the sizes actually in use rather than only
  // asserting a bound.
  const sizes = {};
  for (const selector of [".data-table td", ".status-badge", "body", "h1", ".portal-nav__link"]) {
    const el = document.querySelector(selector);
    if (el) sizes[selector] = getComputedStyle(el).fontSize;
  }

  const main = document.querySelector(".portal-main__scroll");
  return {
    fontSizes: sizes,
    unreachableControls: unreachable,
    unscrollableHorizontalOverflow: hOverflow,
    stickyTallerThanViewportWithNoScroller: stickyTooTall,
    tinyText: [...new Set(tinyText)],
    screens: main ? +(main.scrollHeight / main.clientHeight).toFixed(2) : null,
    documentScrolls: document.documentElement.scrollHeight > document.documentElement.clientHeight + 2,
  };
};

const browser = await chromium.launch();
const measurements = {};

for (const viewport of VIEWPORTS) {
  const context = await browser.newContext({
    viewport: { width: viewport.width, height: viewport.height },
    deviceScaleFactor: viewport.deviceScaleFactor || 1,
    hasTouch: Boolean(viewport.hasTouch),
    colorScheme: "dark",
  });
  const page = await context.newPage();
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(String(error).slice(0, 140)));
  await installMock(page, { tier: "root" });

  const problems = [];
  const perScreen = {};

  for (const screen of SCREENS) {
    await page.goto(`${BASE}/p/${TOKEN}${screen}`, { waitUntil: "networkidle", timeout: 30000 });
    await page.waitForTimeout(160);

    // A coarse-pointer or narrow layout hides the rail behind a drawer; its
    // controls are reachable THROUGH it, so open it before probing.
    const drawer = await page.locator(".portal-drawer-toggle").isVisible().catch(() => false);
    if (drawer) { await page.locator(".portal-drawer-toggle").click(); await page.waitForTimeout(250); }

    const probe = await page.evaluate(OVERFLOW_PROBE);
    perScreen[screen] = probe;
    if (probe.unreachableControls.length) problems.push(`${screen}: unreachable ${probe.unreachableControls.slice(0, 3).join(", ")}`);
    if (probe.unscrollableHorizontalOverflow.length) problems.push(`${screen}: overflow ${probe.unscrollableHorizontalOverflow.slice(0, 3).join(", ")}`);
    if (probe.stickyTallerThanViewportWithNoScroller.length) problems.push(`${screen}: sticky ${probe.stickyTallerThanViewportWithNoScroller.join(", ")}`);
    if (probe.tinyText.length) problems.push(`${screen}: tiny text ${probe.tinyText.slice(0, 3).join(", ")}`);
    if (probe.documentScrolls) problems.push(`${screen}: the document itself scrolls`);

    if (drawer) { await page.locator(".portal-drawer-toggle").click(); await page.waitForTimeout(150); }
  }

  measurements[viewport.label] = perScreen;
  check(`R7-V:${viewport.label}`, `${SCREENS.length} screens clean at ${viewport.label}`,
    problems.length === 0, problems.slice(0, 5).join(" | ") || "no unreachable controls, no unscrollable overflow, no shrunken text");
  check(`R7-VE:${viewport.label}`, `No page error at ${viewport.label}`,
    pageErrors.length === 0, pageErrors.slice(0, 2).join(" | ") || "clean");

  await page.goto(`${BASE}/p/${TOKEN}/queue`, { waitUntil: "networkidle" });
  await page.waitForTimeout(250);
  await page.screenshot({ path: path.join(OUT, `queue-${viewport.label}.png`) });
  await context.close();
}

// ── Real keyboard and focus, not a screenshot ───────────────────────────────
{
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  await installMock(page, { tier: "root" });
  await page.goto(`${BASE}/p/${TOKEN}/queue`, { waitUntil: "networkidle" });
  await page.waitForTimeout(300);

  // Tab through the first 25 stops and confirm every focused element is
  // visible and has a focus ring.
  const focusTrail = [];
  for (let index = 0; index < 25; index += 1) {
    await page.keyboard.press("Tab");
    const state = await page.evaluate(() => {
      const el = document.activeElement;
      if (!el || el === document.body) return null;
      const box = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      return {
        tag: el.tagName.toLowerCase(),
        label: (el.textContent || el.value || el.getAttribute("aria-label") || "").trim().slice(0, 24),
        inViewport: box.top >= -2 && box.bottom <= window.innerHeight + 2 && box.width > 0,
        hasRing: cs.outlineStyle !== "none" && Number.parseFloat(cs.outlineWidth) > 0,
      };
    });
    if (state) focusTrail.push(state);
  }
  const offscreen = focusTrail.filter((entry) => !entry.inViewport);
  const ringless = focusTrail.filter((entry) => !entry.hasRing);
  check("R7-K1", "Every keyboard stop in the first 25 is on screen",
    offscreen.length === 0, offscreen.map((entry) => `${entry.tag}"${entry.label}"`).join(", ") || `${focusTrail.length} stops`);
  check("R7-K2", "Every keyboard stop shows a focus ring",
    ringless.length === 0, ringless.map((entry) => `${entry.tag}"${entry.label}"`).join(", ") || `${focusTrail.length} stops`);

  // A modal contains focus and returns it.
  await page.goto(`${BASE}/p/${TOKEN}/verses`, { waitUntil: "networkidle" });
  await page.waitForTimeout(400);
  const rowButton = page.locator(".control-plane-table__row button").first();
  if (await rowButton.count()) {
    await rowButton.focus();
    await rowButton.press("Enter");
    await page.waitForTimeout(400);
    const modalOpen = await page.locator("[role=dialog]").count();
    if (modalOpen) {
      const contained = await page.evaluate(() => {
        const dialog = document.querySelector("[role=dialog]");
        return dialog ? dialog.contains(document.activeElement) : null;
      });
      check("R7-K3", "An opened dialog contains focus", contained === true, `contained=${contained}`);
      await page.keyboard.press("Escape");
      await page.waitForTimeout(300);
      const returned = await page.evaluate(() => document.activeElement?.closest(".control-plane-table__row") !== null);
      check("R7-K4", "Escape closes it and returns focus to what opened it", returned === true, `returned=${returned}`);
    } else {
      check("R7-K3", "An opened dialog contains focus", false, "no dialog opened");
    }
  }
  await context.close();
}

await browser.close();

fs.writeFileSync(path.join(OUT, "visual-measurements.json"), JSON.stringify(measurements, null, 2));
const failed = results.filter((result) => !result.pass);
fs.writeFileSync(path.join(OUT, "visual-results.json"), JSON.stringify({ results, failed: failed.length }, null, 2));
console.log(`\n${results.length - failed.length}/${results.length} checks passed.`);
if (failed.length) {
  console.log("FAILED:");
  for (const result of failed) console.log(`  ${result.id} ${result.name} — ${result.detail || ""}`);
  process.exit(1);
}
