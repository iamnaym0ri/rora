// R1 browser verification — the shared visual and interaction system.
//
// Contrast is MEASURED as a ratio against the rendered background, not inferred
// from an alpha value: the recon recorded alphas and said so, and W3C's
// non-text requirement is about the visual information needed to identify a
// control or its state, not about decorative hairlines.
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
const OUT = path.resolve("shots-r1-verify");
fs.mkdirSync(OUT, { recursive: true });
const out = {};

const go = async (page, route) => {
  await page.goto(`${BASE}/p/${TOKEN}${route}`, { waitUntil: "networkidle", timeout: 30000 });
  await page.waitForTimeout(400);
};

// Composite a possibly-translucent colour over its rendered backdrop, then
// return the WCAG contrast ratio. Injected into the page.
const CONTRAST_HELPERS = `
  function parseRgb(value) {
    const m = String(value).match(/rgba?\\(([^)]+)\\)/);
    if (!m) return null;
    const parts = m[1].split(",").map((p) => parseFloat(p.trim()));
    return { r: parts[0], g: parts[1], b: parts[2], a: parts.length > 3 ? parts[3] : 1 };
  }
  function over(fg, bg) {
    if (!fg) return bg;
    const a = fg.a;
    return { r: fg.r * a + bg.r * (1 - a), g: fg.g * a + bg.g * (1 - a), b: fg.b * a + bg.b * (1 - a), a: 1 };
  }
  function effectiveBackground(el) {
    let node = el;
    let stack = [];
    while (node && node !== document.documentElement) {
      const c = parseRgb(getComputedStyle(node).backgroundColor);
      if (c && c.a > 0) stack.push(c);
      node = node.parentElement;
    }
    stack.push({ r: 0, g: 0, b: 0, a: 1 });
    return stack.reverse().reduce((acc, c) => over(c, acc));
  }
  function lum({ r, g, b }) {
    const f = (v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  }
  function ratio(a, b) {
    const l1 = lum(a); const l2 = lum(b);
    return +(((Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)).toFixed(2));
  }
`;

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: "dark" });

  // ── F-34: the five control weights, measured ─────────────────────────────
  {
    const page = await ctx.newPage();
    await installMock(page, { tier: "root" });
    await go(page, "/queue");
    out.F34_variants = await page.evaluate(`(() => {
      ${CONTRAST_HELPERS}
      const seen = {};
      for (const b of document.querySelectorAll(".button")) {
        const v = Array.from(b.classList).find((c) => c.startsWith("button--")) || "(bare .button)";
        if (seen[v]) continue;
        const cs = getComputedStyle(b);
        const bg = effectiveBackground(b);
        const text = over(parseRgb(cs.color), bg);
        const border = over(parseRgb(cs.borderTopColor), bg);
        const page = effectiveBackground(b.parentElement);
        seen[v] = {
          example: b.textContent.trim().slice(0, 16),
          textContrast: ratio(text, bg),
          borderVsPage: ratio(border, page),
          hasMarker: getComputedStyle(b, "::before").content !== "none",
          borderStyle: cs.borderTopStyle,
        };
      }
      return seen;
    })()`);
    await page.screenshot({ path: path.join(OUT, "F34-button-weights.png"), clip: { x: 240, y: 180, width: 1180, height: 420 } });

    // Distinguishability: no two weights may share a resting appearance.
    out.F34_distinct = await page.evaluate(`(() => {
      ${CONTRAST_HELPERS}
      const sig = {};
      for (const b of document.querySelectorAll(".button")) {
        const v = Array.from(b.classList).find((c) => c.startsWith("button--")) || "(bare)";
        if (sig[v]) continue;
        const cs = getComputedStyle(b);
        sig[v] = [cs.borderTopColor, cs.backgroundColor, cs.color, cs.borderTopWidth, getComputedStyle(b, "::before").content].join("|");
      }
      const values = Object.values(sig);
      return { variants: Object.keys(sig), allDistinct: new Set(values).size === values.length };
    })()`);

    // F-33: a badge is the width of its label.
    await go(page, "/audit");
    out.F33_badgeWidth = await page.evaluate(() => {
      const rows = [];
      for (const cell of Array.from(document.querySelectorAll(".stacked-cell")).slice(0, 5)) {
        const badge = cell.querySelector(".status-badge");
        if (!badge) continue;
        rows.push({
          label: badge.textContent.trim(),
          badgeWidth: Math.round(badge.getBoundingClientRect().width),
          cellWidth: Math.round(cell.getBoundingClientRect().width),
        });
      }
      return { rows, anyFillsItsCell: rows.some((r) => r.badgeWidth >= r.cellWidth - 2) };
    });

    // F-25: one timestamp format, always with a zone, ISO on inspection.
    out.F25_timestamps = await page.evaluate(() => {
      const times = Array.from(document.querySelectorAll("time.portal-time"));
      const text = document.body.innerText;
      return {
        timeElements: times.length,
        allHaveIso: times.every((t) => /^\d{4}-\d{2}-\d{2}T/.test(t.getAttribute("datetime") || "")),
        allHaveTitle: times.every((t) => (t.getAttribute("title") || "").includes("shown in")),
        sample: times[0]?.textContent?.trim() || null,
        legacyUsFormat: /[A-Z][a-z]{2} \d{2}, \d{4}, \d{2}:\d{2} [AP]M/.test(text),
        bareToLocaleFormat: /\d{1,2}\/\d{1,2}\/\d{4}, \d{1,2}:\d{2}:\d{2}/.test(text),
      };
    });
    await page.screenshot({ path: path.join(OUT, "F25-F33-audit-badges-and-times.png") });
    await page.close();
  }

  // ── F-09 / F-10: Incidents and Automation are structured pages ───────────
  {
    const page = await ctx.newPage();
    await installMock(page, { tier: "root" });
    for (const [name, route] of [["incidents", "/incidents"], ["automation", "/automation"]]) {
      await go(page, route);
      out[`F09_${name}`] = await page.evaluate(() => {
        const root = document.querySelector(".portal-main__scroll > section");
        const cs = getComputedStyle(root);
        const row = document.querySelector(".control-plane-table__row");
        const rowCs = row ? getComputedStyle(row) : null;
        const kids = row ? Array.from(row.children) : [];
        const tops = new Set(kids.map((k) => Math.round(k.getBoundingClientRect().top)));
        // Words running together was the visible symptom: the title button and
        // the code fragment had no gap because the layout rule is `> span`.
        const firstCell = kids[0];
        const gap = firstCell ? getComputedStyle(firstCell).rowGap : null;
        return {
          rootClass: root.className,
          rootPadding: cs.padding,
          rootBorder: cs.borderTopStyle,
          rootBackgroundOpaque: cs.backgroundColor !== "rgba(0, 0, 0, 0)",
          hasColumnHeaders: !!document.querySelector(".control-plane-table__head"),
          trackCount: rowCs ? rowCs.gridTemplateColumns.split(" ").length : null,
          cellCount: kids.length,
          rowsOccupiedByOneRecord: tops.size,
          firstCellIsFlexColumn: firstCell ? getComputedStyle(firstCell).flexDirection === "column" : null,
          firstCellGap: gap,
        };
      });
      await page.screenshot({ path: path.join(OUT, `F09-${name}-structured.png`) });
    }
    await page.close();
  }

  // ── F-12: the emergency overlay is a real modal ──────────────────────────
  {
    const page = await ctx.newPage();
    await installMock(page, { tier: "root" });
    await go(page, "/emergency");
    await page.getByRole("button", { name: /^Activate$/ }).first().click();
    await page.waitForTimeout(400);

    out.F12_modal = await page.evaluate(() => {
      const dialog = document.querySelector('[role="dialog"]');
      const active = document.activeElement;
      return {
        open: !!dialog,
        focusMovedInside: dialog ? dialog.contains(active) : false,
        initialFocus: active ? `${active.tagName}.${active.className}`.slice(0, 60) : null,
        bodyScrollLocked: getComputedStyle(document.body).overflow === "hidden",
        labelled: !!dialog?.getAttribute("aria-labelledby"),
      };
    });

    // Tab all the way round: focus must never leave the dialog.
    const escaped = [];
    for (let i = 0; i < 26; i += 1) {
      await page.keyboard.press("Tab");
      const outside = await page.evaluate(() => {
        const dialog = document.querySelector('[role="dialog"]');
        const active = document.activeElement;
        return dialog && active && active !== document.body && !dialog.contains(active)
          ? `${active.tagName}.${active.className}`.slice(0, 60) : null;
      });
      if (outside) escaped.push(outside);
    }
    out.F12_modal.focusEscapedTo = escaped;
    out.F12_modal.focusContained = escaped.length === 0;

    await page.keyboard.press("Escape");
    await page.waitForTimeout(300);
    out.F12_modal.escapeCloses = await page.evaluate(() => !document.querySelector('[role="dialog"]'));
    out.F12_modal.focusReturned = await page.evaluate(() => {
      const active = document.activeElement;
      return active ? `${active.tagName}.${active.className}`.slice(0, 60) : null;
    });
    await page.screenshot({ path: path.join(OUT, "F12-modal-closed-focus-returned.png") });
    await page.close();
  }

  // ── F-13: keyboard focus is visible on every important control ───────────
  {
    const page = await ctx.newPage();
    await installMock(page, { tier: "root" });
    await go(page, "/accounts");
    out.F13_focus = await page.evaluate(() => {
      const results = [];
      for (const sel of [".button--accent", ".button--danger", ".button--ghost", ".portal-nav__link", ".portal-password-toggle", ".tab", ".field input"]) {
        const el = document.querySelector(sel);
        if (!el) { results.push({ sel, present: false }); continue; }
        el.focus();
        const cs = getComputedStyle(el);
        const width = parseFloat(cs.outlineWidth) || 0;
        results.push({
          sel, present: true,
          outlineStyle: cs.outlineStyle,
          outlineWidth: cs.outlineWidth,
          outlineColor: cs.outlineColor,
          hasVisibleRing: cs.outlineStyle !== "none" && width >= 1,
        });
      }
      return results;
    });
    await page.locator(".portal-password-toggle").first().focus();
    await page.screenshot({ path: path.join(OUT, "F13-password-toggle-focus.png"), clip: { x: 240, y: 100, width: 900, height: 400 } });
    await page.close();
  }

  // ── F-22: an explained badge is reachable by keyboard and touch ──────────
  {
    const page = await ctx.newPage();
    await installMock(page, { tier: "root" });
    await go(page, "/control-plane");
    out.F22_badges = await page.evaluate(() => {
      const explained = Array.from(document.querySelectorAll(".status-badge--explained"));
      return {
        availabilityBadges: document.querySelectorAll(".control-plane-availability .status-badge").length,
        explainedCount: explained.length,
        allHaveTitle: explained.every((b) => (b.getAttribute("title") || "").length > 0),
        allAreButtons: explained.every((b) => b.tagName === "BUTTON"),
      };
    });
    const badge = page.locator(".status-badge--explained").first();
    if (await badge.count()) {
      await badge.click();
      await page.waitForTimeout(200);
      out.F22_badges.explanationOpensInline = await page.evaluate(() => {
        const detail = document.querySelector(".status-badge__explanation");
        return { shown: !!detail, text: detail?.textContent?.trim().slice(0, 80) || null };
      });
    }
    await page.screenshot({ path: path.join(OUT, "F22-availability-explained.png") });
    await page.close();
  }

  // ── F-14: the refusal names the tier ─────────────────────────────────────
  {
    const page = await ctx.newPage();
    await installMock(page, { tier: "mod" });
    await go(page, "/control-plane");
    out.F14_denial = await page.evaluate(() => {
      const main = document.querySelector(".portal-main__scroll");
      return {
        text: main?.innerText.replace(/\s+/g, " ").trim().slice(0, 260) || null,
        namesRequiredTier: /needs Admin access or higher/i.test(main?.innerText || ""),
        namesCurrentTier: /signed in as Mod/i.test(main?.innerText || ""),
        saysTierIsNotTargetAuthority: /not, on its own, authority over any particular record/i.test(main?.innerText || ""),
      };
    });
    await page.screenshot({ path: path.join(OUT, "F14-denial-names-tier.png") });
    await page.close();
  }

  // ── F-45: no native dialogs remain on the two paths that used them ───────
  {
    const page = await ctx.newPage();
    await installMock(page, { tier: "root" });
    let nativeDialogs = 0;
    page.on("dialog", async (d) => { nativeDialogs += 1; await d.dismiss(); });
    await go(page, "/control-plane/recommendations");
    const dismiss = page.getByRole("button", { name: /^Dismiss$/ }).first();
    if (await dismiss.count()) {
      await dismiss.click();
      await page.waitForTimeout(400);
    }
    out.F45 = await page.evaluate(() => {
      const dialog = document.querySelector('[role="dialog"]');
      return {
        portalDialogShown: !!dialog,
        title: dialog?.querySelector("h2")?.textContent?.trim() || null,
        reasonRequired: !!Array.from(dialog?.querySelectorAll("span") || []).find((s) => /Reason \*/.test(s.textContent)),
        confirmDisabledUntilReason: dialog?.querySelector(".inline-actions .button")?.disabled ?? null,
      };
    });
    out.F45.nativeDialogsTriggered = nativeDialogs;
    await page.screenshot({ path: path.join(OUT, "F45-portal-confirm-replaces-prompt.png") });
    await page.close();
  }

  // ── F-44: reduced motion is honoured ─────────────────────────────────────
  {
    const rmCtx = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: "dark", reducedMotion: "reduce" });
    const page = await rmCtx.newPage();
    await installMock(page, { tier: "root" });
    await go(page, "/dashboard");
    out.F44_reducedMotion = await page.evaluate(() => {
      const probe = document.querySelector(".button") || document.body;
      return {
        prefersReduced: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
        transitionDuration: getComputedStyle(probe).transitionDuration,
      };
    });
    await rmCtx.close();
  }

  fs.writeFileSync(path.join(OUT, "r1-verification.json"), JSON.stringify(out, null, 2));
  console.log(JSON.stringify(out, null, 2));
  await browser.close();
})();
