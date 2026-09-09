import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";
import { installMock, TOKEN } from "./mock.mjs";

const BASE = "http://127.0.0.1:4185";
const OUT = path.resolve("shots-probe");
fs.mkdirSync(OUT, { recursive: true });
const out = {};
const go = async (page, route) => { await page.goto(`${BASE}/p/${TOKEN}${route}`, { waitUntil: "networkidle", timeout: 30000 }); await page.waitForTimeout(400); };

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: "dark" });
  const page = await ctx.newPage();
  await installMock(page, { tier: "root" });

  // ── Q1. Batch bar confirm form, correctly targeted ──────────────────────
  await go(page, "/queue");
  await page.getByRole("button", { name: /^Select$/ }).click();
  await page.waitForTimeout(200);
  for (const b of (await page.locator('.data-table tbody input[type="checkbox"]').all()).slice(0, 5)) await b.check();
  await page.waitForTimeout(200);
  await page.locator(".batch-bar").getByRole("button", { name: /^Remove$/ }).click();
  await page.waitForTimeout(400);
  out.Q1_batchConfirm = await page.evaluate(() => {
    const bar = document.querySelector(".batch-bar");
    const b = bar.getBoundingClientRect();
    const cs = getComputedStyle(bar);
    const confirm = Array.from(bar.querySelectorAll("button")).find((x) => /^confirm$/i.test(x.textContent.trim()));
    const cb = confirm ? confirm.getBoundingClientRect() : null;
    const sc = document.querySelector(".portal-main__scroll");
    return {
      barHeight: Math.round(b.height), barTop: Math.round(b.top), viewportHeight: window.innerHeight,
      overflowsAboveViewport: b.top < 0,
      percentOfViewportCovered: Math.round((Math.min(b.height, window.innerHeight) / window.innerHeight) * 100),
      barOverflowY: cs.overflowY, barMaxHeight: cs.maxHeight,
      confirmBtnTop: cb ? Math.round(cb.top) : null,
      confirmBtnFullyVisible: cb ? cb.top >= 0 && cb.bottom <= window.innerHeight : null,
      checkboxesInBar: bar.querySelectorAll('input[type="checkbox"]').length,
      scrollerBottomPadding: getComputedStyle(sc).paddingBottom,
      rowsHiddenBehindBar: Array.from(document.querySelectorAll(".data-table tbody tr")).filter((r) => { const rb = r.getBoundingClientRect(); return rb.top < window.innerHeight && rb.bottom > b.top; }).length,
    };
  });
  await page.screenshot({ path: path.join(OUT, "Q1-batch-confirm.png") });

  // ── Q2. All button variants side by side, measured ──────────────────────
  await go(page, "/queue");
  out.Q2_variants = await page.evaluate(() => {
    const seen = {};
    for (const b of document.querySelectorAll(".button")) {
      const v = Array.from(b.classList).find((c) => c.startsWith("button--")) || "(bare .button)";
      if (seen[v]) continue;
      const cs = getComputedStyle(b);
      seen[v] = { example: b.textContent.trim().slice(0, 18), border: cs.borderColor, borderWidth: cs.borderWidth, background: cs.backgroundColor, color: cs.color };
    }
    return seen;
  });

  // ── Q3. Focus ring, visually ────────────────────────────────────────────
  await go(page, "/queue");
  await page.keyboard.press("Tab"); await page.keyboard.press("Tab"); await page.keyboard.press("Tab");
  out.Q3_focused = await page.evaluate(() => { const a = document.activeElement; return a ? `${a.tagName}.${a.className}` : null; });
  await page.screenshot({ path: path.join(OUT, "Q3-focus-ring.png"), clip: { x: 0, y: 0, width: 620, height: 420 } });

  // ── Q4. user-detail: does the action bar survive scrolling? ─────────────
  await go(page, "/users/5101");
  out.Q4_userDetail = await page.evaluate(() => {
    const sc = document.querySelector(".portal-main__scroll");
    const left = document.querySelector(".detail-layout > .detail-panel:not(.detail-panel--rail)");
    const rail = document.querySelector(".detail-panel--rail");
    const actions = Array.from(document.querySelectorAll("h2")).find((h) => h.textContent.trim() === "Action bar");
    const before = actions ? Math.round(actions.getBoundingClientRect().top) : null;
    sc.scrollTop = 2000;
    return new Promise((r) => requestAnimationFrame(() => r({
      leftColumnHeight: Math.round(left.getBoundingClientRect().height),
      railHeight: Math.round(rail.getBoundingClientRect().height),
      actionBarTopBefore: before,
      actionBarTopAfter2000pxScroll: actions ? Math.round(actions.getBoundingClientRect().top) : null,
      actionBarStillVisible: actions ? actions.getBoundingClientRect().bottom > 0 : null,
      railIsSticky: getComputedStyle(rail).position,
      whichColumnIsSticky: "rail (the history), not the action bar",
    })));
  });
  await page.screenshot({ path: path.join(OUT, "Q4-user-detail-scrolled.png") });

  // ── Q5. Gate at a genuinely short viewport ──────────────────────────────
  const g = await ctx.newPage();
  await installMock(g, { tier: "root" });
  await g.route(`**/p/${TOKEN}/auth/me`, (r) => r.fulfill({ status: 401, contentType: "application/json", body: '{"error":"Unauthorized"}' }));
  for (const h of [520, 460, 400]) {
    await g.setViewportSize({ width: 1280, height: h });
    await g.goto(`${BASE}/p/${TOKEN}/`, { waitUntil: "networkidle" });
    await g.waitForTimeout(500);
    out[`Q5_gate_${h}`] = await g.evaluate(() => {
      const btn = document.querySelector(".gate-screen__submit");
      const legal = document.querySelector(".gate-screen__legal");
      return {
        viewportHeight: window.innerHeight,
        documentScrollable: document.documentElement.scrollHeight > document.documentElement.clientHeight + 2,
        rootOverflow: getComputedStyle(document.getElementById("root")).overflow,
        submitBottom: btn ? Math.round(btn.getBoundingClientRect().bottom) : null,
        submitReachable: btn ? btn.getBoundingClientRect().bottom <= window.innerHeight : null,
        legalReachable: legal ? legal.getBoundingClientRect().bottom <= window.innerHeight : null,
      };
    });
    await g.screenshot({ path: path.join(OUT, `Q5-gate-${h}px.png`) });
  }
  await g.close();

  // ── Q6. Zoom / small-laptop behaviour of the shell ──────────────────────
  for (const [w, h, label] of [[1280, 800, "1280x800"], [1920, 1080, "1920x1080"], [1024, 768, "1024x768"], [860, 900, "860x900"]]) {
    const p2 = await ctx.newPage();
    await installMock(p2, { tier: "root" });
    await p2.setViewportSize({ width: w, height: h });
    await go(p2, "/queue");
    out[`Q6_${label}`] = await p2.evaluate(() => {
      const shell = document.querySelector(".portal-shell");
      const bar = document.querySelector(".batch-bar");
      const sidebar = document.querySelector(".portal-sidebar");
      const cs = getComputedStyle(shell);
      const toolbar = document.querySelector(".toolbar");
      return {
        gridTemplateColumns: cs.gridTemplateColumns,
        sidebarVisible: sidebar ? sidebar.getBoundingClientRect().width > 0 : null,
        sidebarPosition: sidebar ? getComputedStyle(sidebar).position : null,
        drawerToggleVisible: (() => { const t = document.querySelector(".portal-drawer-toggle"); return t ? getComputedStyle(t).display !== "none" : false; })(),
        toolbarColumns: toolbar ? getComputedStyle(toolbar).gridTemplateColumns : null,
        tableMinWidthPx: (() => { const t = document.querySelector(".data-table"); return t ? Math.round(t.getBoundingClientRect().width) : null; })(),
        tableScrollClientWidth: (() => { const t = document.querySelector(".table-scroll"); return t ? t.clientWidth : null; })(),
        batchBarLeft: bar ? getComputedStyle(bar).left : "(not rendered)",
      };
    });
    await p2.screenshot({ path: path.join(OUT, `Q6-queue-${label}.png`), fullPage: false });
    await p2.close();
  }

  // ── Q7. Tablet/coarse-pointer drawer breakpoint + batch bar offset ──────
  const t = await ctx.newPage();
  await installMock(t, { tier: "root" });
  const tctx = await browser.newContext({ viewport: { width: 1024, height: 768 }, hasTouch: true, isMobile: false, colorScheme: "dark" });
  const tp = await tctx.newPage();
  await installMock(tp, { tier: "root" });
  await go(tp, "/queue");
  out.Q7_coarsePointer = await tp.evaluate(() => {
    const shell = document.querySelector(".portal-shell");
    const sidebar = document.querySelector(".portal-sidebar");
    return {
      matchesCoarseQuery: window.matchMedia("(min-width: 600px) and (max-width: 1399px) and (any-pointer: coarse)").matches,
      shellColumns: getComputedStyle(shell).gridTemplateColumns,
      sidebarPosition: getComputedStyle(sidebar).position,
      sidebarTransform: getComputedStyle(sidebar).transform,
      drawerToggleDisplay: getComputedStyle(document.querySelector(".portal-drawer-toggle")).display,
    };
  });
  await tp.getByRole("button", { name: /^Select$/ }).click();
  await tp.waitForTimeout(200);
  for (const b of (await tp.locator('.data-table tbody input[type="checkbox"]').all()).slice(0, 2)) await b.check();
  await tp.waitForTimeout(300);
  out.Q7_batchBarOnTablet = await tp.evaluate(() => {
    const bar = document.querySelector(".batch-bar");
    if (!bar) return null;
    const cs = getComputedStyle(bar);
    const b = bar.getBoundingClientRect();
    return { cssLeft: cs.left, measuredLeft: Math.round(b.left), viewportWidth: window.innerWidth, sidebarRendered: document.querySelector(".portal-sidebar").getBoundingClientRect().left >= 0 && getComputedStyle(document.querySelector(".portal-sidebar")).transform !== "none", deadSpacePx: Math.round(b.left) };
  });
  await tp.screenshot({ path: path.join(OUT, "Q7-tablet-batch-bar.png") });
  await tctx.close();
  await t.close();

  // ── Q8. Nav length + reachability ───────────────────────────────────────
  await go(page, "/dashboard");
  out.Q8_nav = await page.evaluate(() => {
    const nav = document.querySelector(".portal-nav");
    return {
      linkCount: nav.querySelectorAll("a").length,
      groups: nav.querySelectorAll(".portal-nav__group").length,
      navClientHeight: nav.clientHeight,
      navScrollHeight: nav.scrollHeight,
      navScrolls: nav.scrollHeight - nav.clientHeight > 2,
      hiddenLinks: Array.from(nav.querySelectorAll("a")).filter((a) => { const r = a.getBoundingClientRect(); const nr = nav.getBoundingClientRect(); return r.top >= nr.bottom || r.bottom <= nr.top; }).map((a) => a.textContent.trim()),
    };
  });

  // ── Q9. Timestamp formats actually rendered ─────────────────────────────
  const ts = {};
  for (const [name, route] of [["audit", "/audit"], ["incidents", "/incidents"], ["verses", "/verses"], ["accounts", "/accounts"], ["automation", "/automation"]]) {
    await go(page, route);
    ts[name] = await page.evaluate(() => {
      const text = document.body.innerText;
      const a = text.match(/[A-Z][a-z]{2} \d{2}, \d{4}, \d{2}:\d{2} [AP]M/);
      const b = text.match(/\d{1,2}\/\d{1,2}\/\d{4}, \d{1,2}:\d{2}:\d{2} [AP]M/);
      return { intlShortFormat: a ? a[0] : null, toLocaleStringFormat: b ? b[0] : null, mentionsTimezone: /UTC|GMT|[A-Z]{3}\s*[+-]\d/.test(text) };
    });
  }
  out.Q9_timestamps = ts;

  fs.writeFileSync(path.join(OUT, "probes2.json"), JSON.stringify(out, null, 2));
  console.log(JSON.stringify(out, null, 2));
  await browser.close();
})();
