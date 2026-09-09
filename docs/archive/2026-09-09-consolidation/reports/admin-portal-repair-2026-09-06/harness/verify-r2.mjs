import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { installMock, TOKEN } from "./mock.mjs";

// Playwright lives in the portal's own node_modules. Node resolves a bare
// specifier from the IMPORTING FILE's directory, not the cwd, so this harness —
// which sits in the report packet rather than inside the app — resolves it
// explicitly instead of relying on where it was invoked from.
const require = createRequire(new URL("../../../../rora-admin-portal/package.json", import.meta.url));
const { chromium } = require("playwright");


const BASE = "http://127.0.0.1:4185";
const OUT = path.resolve("shots-r2");
fs.mkdirSync(OUT, { recursive: true });
const out = {};
const go = async (page, route) => { await page.goto(`${BASE}/p/${TOKEN}${route}`, { waitUntil: "networkidle", timeout: 30000 }); await page.waitForTimeout(450); };

const OVERFLOW_PROBE = () => {
  const unreachable = [];
  const hOverflow = [];
  const stickyTooTall = [];
  for (const el of document.querySelectorAll("*")) {
    const cs = getComputedStyle(el);
    if (el.scrollWidth - el.clientWidth > 8) {
      const scrollable = cs.overflowX === "auto" || cs.overflowX === "scroll";
      // Not defects: a visually-hidden element is 1px wide by construction; a
      // deliberate ellipsis clips on purpose and keeps the full value on the
      // element and in the panel; and a child of a scrollable ancestor is
      // already reachable through that ancestor.
      const srOnly = el.classList.contains("sr-only");
      const deliberateEllipsis = cs.textOverflow === "ellipsis" && cs.overflowX === "hidden";
      let inScrollableAncestor = false;
      for (let n = el.parentElement; n; n = n.parentElement) {
        const acs = getComputedStyle(n);
        if (acs.overflowX === "auto" || acs.overflowX === "scroll") { inScrollableAncestor = true; break; }
      }
      if (!scrollable && !srOnly && !deliberateEllipsis && !inScrollableAncestor) {
        hOverflow.push(`${el.tagName.toLowerCase()}.${String(el.className).split(/\s+/)[0]} ${el.clientWidth}->${el.scrollWidth}`);
      }
    }
    if (cs.position === "sticky") {
      const r = el.getBoundingClientRect();
      const ownScroller = cs.overflowY === "auto" || cs.overflowY === "scroll";
      if (r.height > window.innerHeight && !ownScroller) {
        stickyTooTall.push(`${el.tagName.toLowerCase()}.${String(el.className).split(/\s+/)[0]} ${Math.round(r.height)}px`);
      }
    }
  }
  // Any visible control whose box lies entirely outside the viewport with no
  // scroll path to it.
  for (const el of document.querySelectorAll("button, a[href], input, select, textarea")) {
    if (el.offsetParent === null) continue;
    if (el.classList.contains("sr-only")) continue;
    const r = el.getBoundingClientRect();
    if (r.width === 0 && r.height === 0) continue;
    if (r.bottom < 0 || r.top > window.innerHeight) {
      // Reachable if some ancestor can scroll to it.
      let node = el.parentElement; let reachable = false;
      while (node) {
        const cs = getComputedStyle(node);
        if ((cs.overflowY === "auto" || cs.overflowY === "scroll") && node.scrollHeight > node.clientHeight) { reachable = true; break; }
        node = node.parentElement;
      }
      if (!reachable) unreachable.push(`${el.tagName.toLowerCase()}.${String(el.className).split(/\s+/)[0]} "${(el.textContent||el.value||"").trim().slice(0,24)}"`);
    }
  }
  const main = document.querySelector(".portal-main__scroll");
  return {
    unreachableControls: unreachable,
    unscrollableHorizontalOverflow: hOverflow,
    stickyTallerThanViewportWithNoScroller: stickyTooTall,
    mainScrollerScreens: main ? +(main.scrollHeight / main.clientHeight).toFixed(2) : null,
    documentScrolls: document.documentElement.scrollHeight > document.documentElement.clientHeight + 2,
  };
};

(async () => {
  const browser = await chromium.launch();

  const VIEWPORTS = [
    { w: 1440, h: 900, label: "1440x900" },
    { w: 1280, h: 800, label: "1280x800" },
    { w: 1024, h: 768, label: "1024x768-coarse", touch: true },
    { w: 1280, h: 460, label: "1280x460-short" },
    { w: 860, h: 900, label: "860x900-compact" },
  ];
  const ROUTES = ["/queue", "/support-services", "/reservations", "/users/5101", "/verses", "/audit", "/readiness"];

  for (const vp of VIEWPORTS) {
    const ctx = await browser.newContext({ viewport: { width: vp.w, height: vp.h }, colorScheme: "dark", hasTouch: !!vp.touch });
    const page = await ctx.newPage();
    await installMock(page, { tier: "root" });
    out[vp.label] = {};
    for (const route of ROUTES) {
      await go(page, route);
      // Reservations needs a search before its table exists.
      if (route === "/reservations") {
        const search = page.getByRole("button", { name: /^Search$/ });
        if (await search.count()) { await search.click(); await page.waitForTimeout(500); }
      }
      out[vp.label][route] = await page.evaluate(OVERFLOW_PROBE);
    }
    await page.screenshot({ path: path.join(OUT, `R2-${vp.label}-queue.png`) });
    await go(page, "/queue");
    await page.screenshot({ path: path.join(OUT, `R2-${vp.label}-queue.png`) });
    await ctx.close();
  }

  // ── F-07: the gate at short viewports and increased zoom ────────────────
  for (const [w, h, label] of [[1280, 520, "520"], [1280, 460, "460"], [1280, 400, "400"]]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, colorScheme: "dark" });
    const page = await ctx.newPage();
    await installMock(page, { tier: "root" });
    await page.route(`**/p/${TOKEN}/auth/me`, (r) => r.fulfill({ status: 401, contentType: "application/json", body: '{"error":"Unauthorized"}' }));
    await page.goto(`${BASE}/p/${TOKEN}/`, { waitUntil: "networkidle" });
    await page.waitForTimeout(500);
    out[`gate_${label}`] = await page.evaluate(() => {
      const btn = document.querySelector(".gate-screen__submit");
      const root = document.getElementById("root");
      const scroller = [root, document.querySelector(".gate-screen")].find((n) => n && n.scrollHeight > n.clientHeight + 2);
      if (scroller) scroller.scrollTop = scroller.scrollHeight;
      const b = btn.getBoundingClientRect();
      return {
        viewportHeight: window.innerHeight,
        scrollPathExists: !!scroller,
        submitReachableAfterScroll: b.top >= 0 && b.bottom <= window.innerHeight + 1,
        submitBottom: Math.round(b.bottom),
      };
    });
    await page.screenshot({ path: path.join(OUT, `R2-gate-${label}px.png`) });
    await ctx.close();
  }

  // ── Increased zoom on the authenticated shell ────────────────────────────
  //
  // CORRECTED EMULATION. This used `document.documentElement.style.zoom`, which
  // does NOT re-evaluate media queries: the page renders larger but every
  // breakpoint still believes it is on a 1440px viewport, so the measurement
  // was wrong in both directions. Real browser zoom is a SMALLER CSS viewport
  // at a higher device scale factor — 1440x900 at 150% is 960x600 at dsf 1.5 —
  // and at that CSS width the shell is correctly in its drawer layout, so the
  // rail's own controls are behind the drawer toggle by design. The probe opens
  // it, because "reachable" means reachable, not "already on screen".
  {
    const ctx = await browser.newContext({ viewport: { width: 960, height: 600 }, colorScheme: "dark", deviceScaleFactor: 1.5 });
    const page = await ctx.newPage();
    await installMock(page, { tier: "root" });
    await go(page, "/queue");

    const drawerActive = await page.evaluate(() =>
      getComputedStyle(document.querySelector(".portal-drawer-toggle")).display !== "none");
    if (drawerActive) {
      await page.locator(".portal-drawer-toggle").click();
      await page.waitForTimeout(350);
    }
    out.zoom150_drawerLayout = drawerActive;
    out.zoom150_queue = await page.evaluate(OVERFLOW_PROBE);
    await page.screenshot({ path: path.join(OUT, "R2-zoom150-queue.png") });
    await ctx.close();
  }

  // ── F-06: the batch bar's replacement clears the rail correctly ──────────
  {
    const ctx = await browser.newContext({ viewport: { width: 1024, height: 768 }, colorScheme: "dark", hasTouch: true });
    const page = await ctx.newPage();
    await installMock(page, { tier: "root" });
    await go(page, "/queue");
    await page.getByRole("button", { name: /^Select$/ }).click();
    await page.waitForTimeout(300);
    out.F06_tablet = await page.evaluate(() => {
      const panel = document.querySelector(".queue-panel");
      const bar = document.querySelector(".batch-bar");
      return {
        legacyFixedBarStillUsed: !!bar,
        panelInFlow: panel ? getComputedStyle(panel).position : null,
        railWidthToken: getComputedStyle(document.documentElement).getPropertyValue("--portal-rail-width").trim(),
        drawerActive: getComputedStyle(document.querySelector(".portal-sidebar")).position === "fixed",
      };
    });
    await page.screenshot({ path: path.join(OUT, "R2-tablet-batch.png") });
    await ctx.close();
  }

  fs.writeFileSync(path.join(OUT, "r2-verification.json"), JSON.stringify(out, null, 2));
  // Compact console summary.
  for (const [label, routes] of Object.entries(out)) {
    if (label.startsWith("gate_") || label.startsWith("F06") || label.startsWith("zoom")) continue;
    const problems = Object.entries(routes).filter(([, v]) =>
      v.unreachableControls.length || v.unscrollableHorizontalOverflow.length || v.stickyTallerThanViewportWithNoScroller.length);
    console.log(`${label}: ${problems.length ? "ISSUES" : "clean"}`);
    for (const [route, v] of problems) {
      console.log(`   ${route}`,
        v.unreachableControls.length ? `unreachable=${JSON.stringify(v.unreachableControls.slice(0,3))}` : "",
        v.unscrollableHorizontalOverflow.length ? `hOverflow=${JSON.stringify(v.unscrollableHorizontalOverflow.slice(0,3))}` : "",
        v.stickyTallerThanViewportWithNoScroller.length ? `sticky=${JSON.stringify(v.stickyTallerThanViewportWithNoScroller)}` : "");
    }
  }
  console.log("\ngate:", JSON.stringify({ g520: out.gate_520, g460: out.gate_460, g400: out.gate_400 }, null, 1));
  console.log("zoom150 (960x600 @dsf1.5, drawer layout =", out.zoom150_drawerLayout, "):", JSON.stringify(out.zoom150_queue));
  console.log("tablet:", JSON.stringify(out.F06_tablet));
  await browser.close();
})();
