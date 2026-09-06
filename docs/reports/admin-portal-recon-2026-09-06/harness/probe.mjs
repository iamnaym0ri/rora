// RECON PROBES — behavioural checks a still screenshot cannot prove.
import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";
import { installMock, TOKEN } from "./mock.mjs";

const BASE = "http://127.0.0.1:4185";
const OUT = path.resolve("shots-probe");
fs.mkdirSync(OUT, { recursive: true });
const out = {};

const go = async (page, route) => {
  await page.goto(`${BASE}/p/${TOKEN}${route}`, { waitUntil: "networkidle", timeout: 30000 });
  await page.waitForTimeout(400);
};

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: "dark" });
  const page = await ctx.newPage();
  const errs = [];
  page.on("pageerror", (e) => errs.push(String(e.message).slice(0, 200)));
  await installMock(page, { tier: "root" });

  // ── P1. Sticky rail: is the BOTTOM of the rail ever reachable? ───────────
  for (const [name, route] of [["user-detail", "/users/5101"], ["content-detail", "/queue/item/post/x"]]) {
    await go(page, route);
    const r = await page.evaluate(() => {
      const sc = document.querySelector(".portal-main__scroll");
      const rail = document.querySelector(".detail-panel--rail");
      if (!sc || !rail) return null;
      const last = rail.lastElementChild;
      sc.scrollTop = sc.scrollHeight; // scroll as far down as the UI allows
      return new Promise((res) => requestAnimationFrame(() => {
        const rb = rail.getBoundingClientRect();
        const lb = last.getBoundingClientRect();
        res({
          railHeight: Math.round(rb.height),
          viewportHeight: window.innerHeight,
          railTopAfterMaxScroll: Math.round(rb.top),
          railBottomAfterMaxScroll: Math.round(rb.bottom),
          lastChildTop: Math.round(lb.top),
          lastChildBottom: Math.round(lb.bottom),
          lastChildVisible: lb.top < window.innerHeight && lb.bottom > 0,
          pixelsOfRailBelowViewport: Math.max(0, Math.round(rb.bottom - window.innerHeight)),
          scrolledToBottom: sc.scrollTop >= sc.scrollHeight - sc.clientHeight - 2,
        });
      }));
    });
    out[`P1_stickyRail_${name}`] = r;
    await page.screenshot({ path: path.join(OUT, `P1-sticky-rail-${name}-scrolled-to-bottom.png`) });
  }

  // ── P2. Table header: does it survive scrolling? ─────────────────────────
  await go(page, "/queue");
  out.P2_tableHeader = await page.evaluate(() => {
    const sc = document.querySelector(".portal-main__scroll");
    const th = document.querySelector(".data-table th");
    const wrap = document.querySelector(".table-scroll");
    const before = Math.round(th.getBoundingClientRect().top);
    sc.scrollTop = 2500;
    return new Promise((res) => requestAnimationFrame(() => res({
      wrapperIsVerticalScroller: wrap.scrollHeight - wrap.clientHeight > 2,
      thTopBeforeScroll: before,
      thTopAfterScroll: Math.round(th.getBoundingClientRect().top),
      thStillOnScreen: th.getBoundingClientRect().bottom > 0,
      rowsVisibleWithNoHeader: Array.from(document.querySelectorAll(".data-table tbody tr")).filter((r) => {
        const b = r.getBoundingClientRect();
        return b.top > 0 && b.bottom < window.innerHeight;
      }).length,
    })));
  });
  await page.screenshot({ path: path.join(OUT, "P2-queue-scrolled-header-gone.png") });

  // ── P3. Batch bar: does it cover the last rows / can its form be reached? ─
  await go(page, "/queue");
  await page.getByRole("button", { name: /^Select$/ }).click();
  await page.waitForTimeout(200);
  const boxes = await page.locator('.data-table tbody input[type="checkbox"]').all();
  for (const b of boxes.slice(0, 4)) await b.check();
  await page.waitForTimeout(200);
  await page.screenshot({ path: path.join(OUT, "P3a-batch-bar-open.png") });
  out.P3_batchBar = await page.evaluate(() => {
    const bar = document.querySelector(".batch-bar");
    const sc = document.querySelector(".portal-main__scroll");
    sc.scrollTop = sc.scrollHeight;
    const bb = bar.getBoundingClientRect();
    const rows = Array.from(document.querySelectorAll(".data-table tbody tr"));
    const occluded = rows.filter((r) => {
      const b = r.getBoundingClientRect();
      return b.bottom > bb.top && b.top < window.innerHeight;
    }).length;
    return {
      barLeftPx: Math.round(bb.left),
      barHeight: Math.round(bb.height),
      barTop: Math.round(bb.top),
      viewportHeight: window.innerHeight,
      scrollerBottomPadding: getComputedStyle(sc).paddingBottom,
      rowsCoveredAtMaxScroll: occluded,
    };
  });
  // now open the batch confirm form (remove -> reason codes + textarea inside a fixed bar)
  await page.getByRole("button", { name: /^Remove$/ }).first().click();
  await page.waitForTimeout(300);
  out.P3_batchConfirm = await page.evaluate(() => {
    const bar = document.querySelector(".batch-bar");
    const b = bar.getBoundingClientRect();
    const cs = getComputedStyle(bar);
    const confirmBtn = Array.from(bar.querySelectorAll("button")).find((x) => /confirm/i.test(x.textContent));
    const cb = confirmBtn ? confirmBtn.getBoundingClientRect() : null;
    return {
      barHeight: Math.round(b.height),
      barTop: Math.round(b.top),
      viewportHeight: window.innerHeight,
      barOverflowsViewportTop: b.top < 0,
      barOverflowY: cs.overflowY,
      barMaxHeight: cs.maxHeight,
      confirmButtonVisible: cb ? cb.top >= 0 && cb.bottom <= window.innerHeight : null,
      percentOfViewportCovered: Math.round((Math.min(b.height, window.innerHeight) / window.innerHeight) * 100),
    };
  });
  await page.screenshot({ path: path.join(OUT, "P3b-batch-confirm-covers-viewport.png") });

  // ── P4. Reservations search results: unwrapped table ─────────────────────
  await go(page, "/reservations");
  await page.getByRole("button", { name: /^Search$/ }).click();
  await page.waitForTimeout(400);
  out.P4_reservations = await page.evaluate(() => {
    const sc = document.querySelector(".portal-main__scroll");
    const t = document.querySelector(".data-table");
    const panel = t ? t.closest(".emergency-panel") : null;
    return {
      tableWrappedInTableScroll: !!(t && t.closest(".table-scroll")),
      tableWidth: t ? Math.round(t.getBoundingClientRect().width) : null,
      panelClientWidth: panel ? panel.clientWidth : null,
      panelScrollWidth: panel ? panel.scrollWidth : null,
      mainScrollerHorizontalOverflowPx: sc.scrollWidth - sc.clientWidth,
      mainScrollerOverflowX: getComputedStyle(sc).overflowX,
    };
  });
  await page.screenshot({ path: path.join(OUT, "P4-reservations-results-overflow.png") });

  // ── P5. In-row moderation confirm inflates a table row ───────────────────
  await go(page, "/queue");
  out.P5_rowBefore = await page.evaluate(() => Math.round(document.querySelector(".data-table tbody tr").getBoundingClientRect().height));
  await page.locator(".data-table tbody tr").first().getByRole("button", { name: /^Remove$/ }).click();
  await page.waitForTimeout(300);
  out.P5_rowAfter = await page.evaluate(() => {
    const tr = document.querySelector(".data-table tbody tr");
    return { rowHeight: Math.round(tr.getBoundingClientRect().height), checkboxesInRow: tr.querySelectorAll('input[type="checkbox"]').length };
  });
  await page.screenshot({ path: path.join(OUT, "P5-queue-row-confirm-inflation.png") });

  // ── P6. Bug report detail crash ──────────────────────────────────────────
  errs.length = 0;
  await go(page, "/bug-reports/bug-0000-4e2d-a88f");
  out.P6_bugDetail = await page.evaluate(() => ({
    rootChildCount: document.getElementById("root").childElementCount,
    bodyTextLength: document.body.innerText.trim().length,
    visibleText: document.body.innerText.trim().slice(0, 120),
  }));
  out.P6_pageErrors = [...errs];
  await page.screenshot({ path: path.join(OUT, "P6-bug-report-detail-blank.png") });

  // ── P7. Button-variant contrast at rest (destructive vs neutral) ─────────
  await go(page, "/users/5101");
  out.P7_buttonVariants = await page.evaluate(() => {
    const seen = {};
    for (const b of document.querySelectorAll(".button")) {
      const v = Array.from(b.classList).find((c) => c.startsWith("button--")) || "button (bare)";
      if (seen[v]) continue;
      const cs = getComputedStyle(b);
      seen[v] = { label: b.textContent.trim().slice(0, 22), border: cs.borderColor, background: cs.backgroundColor, color: cs.color };
    }
    return seen;
  });

  // ── P8. Keyboard focus visibility ────────────────────────────────────────
  await go(page, "/queue");
  out.P8_focus = await page.evaluate(() => {
    const results = [];
    for (const sel of [".button--accent", ".button--danger", ".portal-nav__link", ".portal-password-toggle", ".tab", ".stat-card"]) {
      const el = document.querySelector(sel);
      if (!el) { results.push({ sel, present: false }); continue; }
      el.focus();
      const cs = getComputedStyle(el);
      results.push({ sel, present: true, outlineStyle: cs.outlineStyle, outlineWidth: cs.outlineWidth, outlineColor: cs.outlineColor, boxShadow: cs.boxShadow });
    }
    return results;
  });
  await go(page, "/accounts");
  out.P8_focus_pwToggle = await page.evaluate(() => {
    const el = document.querySelector(".portal-password-toggle");
    if (!el) return { present: false };
    el.focus();
    const cs = getComputedStyle(el);
    return { present: true, outlineStyle: cs.outlineStyle, outlineWidth: cs.outlineWidth, boxShadow: cs.boxShadow };
  });

  // ── P9. Undefined custom property: paginator emphasis ────────────────────
  await go(page, "/audit");
  out.P9_paginator = await page.evaluate(() => {
    const strong = document.querySelector(".paginator__info strong");
    const info = document.querySelector(".paginator__info");
    if (!strong) return null;
    return { strongColor: getComputedStyle(strong).color, surroundingColor: getComputedStyle(info).color, identical: getComputedStyle(strong).color === getComputedStyle(info).color };
  });

  // ── P10. StatusBadge drops title= (availability text is never shown) ─────
  await go(page, "/control-plane");
  out.P10_badgeTitle = await page.evaluate(() => {
    const badges = Array.from(document.querySelectorAll(".control-plane-availability .status-badge"));
    return { badgeCount: badges.length, withTitleAttribute: badges.filter((b) => b.hasAttribute("title")).length };
  });

  // ── P11. Unstyled screens: do Incidents/Automation get panel chrome? ─────
  for (const [name, route] of [["incidents", "/incidents"], ["automation", "/automation"], ["control-plane", "/control-plane"]]) {
    await go(page, route);
    out[`P11_${name}`] = await page.evaluate(() => {
      const root = document.querySelector(".screen") || document.querySelector(".screen-panel");
      const cs = getComputedStyle(root);
      const panel = document.querySelector(".control-plane-card") || document.querySelector(".emergency-panel");
      const pcs = panel ? getComputedStyle(panel) : null;
      return {
        rootClass: root.className,
        rootPadding: cs.padding, rootBorder: cs.borderStyle, rootBackground: cs.backgroundColor,
        panelClass: panel ? panel.className : null,
        panelPadding: pcs ? pcs.padding : null, panelBorder: pcs ? pcs.borderStyle : null, panelBackground: pcs ? pcs.backgroundColor : null,
      };
    });
  }

  // ── P12. Incidents grid: 5 cells in a 4-column track ─────────────────────
  await go(page, "/incidents");
  out.P12_incidentGrid = await page.evaluate(() => {
    const row = document.querySelector(".control-plane-table__row");
    if (!row) return null;
    const cs = getComputedStyle(row);
    const kids = Array.from(row.children);
    const tops = new Set(kids.map((k) => Math.round(k.getBoundingClientRect().top)));
    return {
      gridTemplateColumns: cs.gridTemplateColumns,
      trackCount: cs.gridTemplateColumns.split(" ").length,
      cellCount: kids.length,
      distinctRowsOccupied: tops.size,
      hasColumnHeaders: !!document.querySelector(".control-plane-table__head"),
    };
  });

  // ── P13. Login screen at a short viewport: can it scroll? ────────────────
  const short = await ctx.newPage();
  await installMock(short, { tier: "root" });
  await short.route(`**/p/${TOKEN}/auth/me`, (r) => r.fulfill({ status: 401, contentType: "application/json", body: '{"error":"Unauthorized"}' }));
  await short.setViewportSize({ width: 1280, height: 560 });
  await short.goto(`${BASE}/p/${TOKEN}/`, { waitUntil: "networkidle" });
  await short.waitForTimeout(600);
  out.P13_gate = await short.evaluate(() => {
    const form = document.querySelector(".gate-screen__form");
    const btn = document.querySelector(".gate-screen__submit");
    return {
      documentOverflow: getComputedStyle(document.documentElement).overflow,
      documentScrollable: document.documentElement.scrollHeight > document.documentElement.clientHeight + 2,
      formHeight: form ? Math.round(form.getBoundingClientRect().height) : null,
      viewportHeight: window.innerHeight,
      submitBottom: btn ? Math.round(btn.getBoundingClientRect().bottom) : null,
      submitFullyVisible: btn ? btn.getBoundingClientRect().bottom <= window.innerHeight : null,
    };
  });
  await short.screenshot({ path: path.join(OUT, "P13-gate-short-viewport.png") });
  await short.close();

  // ── P14. Emergency overlay: focus containment + escape ───────────────────
  await go(page, "/emergency");
  await page.getByRole("button", { name: /^Activate$/ }).first().click();
  await page.waitForTimeout(300);
  out.P14_overlay = await page.evaluate(() => ({ activeElementOnOpen: document.activeElement ? document.activeElement.tagName + "." + (document.activeElement.className || "") : null }));
  await page.keyboard.press("Escape");
  await page.waitForTimeout(250);
  out.P14_overlay.stillOpenAfterEscape = await page.evaluate(() => !!document.querySelector(".overlay-shell"));
  // tab out of the dialog and see where focus lands
  out.P14_overlay.canTabOutOfDialog = await page.evaluate(async () => {
    const dialog = document.querySelector('[role="dialog"]');
    const focusables = Array.from(document.querySelectorAll('button,input,select,textarea,a[href]')).filter((e) => e.offsetParent !== null);
    const outside = focusables.filter((e) => !dialog.contains(e));
    if (!outside.length) return "no focusable elements outside the dialog";
    outside[0].focus();
    return document.activeElement === outside[0] ? `yes — focus reached ${outside[0].tagName}.${outside[0].className}` : "no";
  });
  await page.screenshot({ path: path.join(OUT, "P14-emergency-overlay.png") });

  fs.writeFileSync(path.join(OUT, "probes.json"), JSON.stringify(out, null, 2));
  console.log(JSON.stringify(out, null, 2));
  await browser.close();
})();
