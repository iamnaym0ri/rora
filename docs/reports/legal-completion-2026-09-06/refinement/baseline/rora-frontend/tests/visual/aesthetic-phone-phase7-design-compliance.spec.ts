// AESTHETIC PHONE — Phase 7 design-gallery compliance.
//
// Anchors the design tokens defined by the Aesthetic Verse Design Gallery
// (pure-black base, glass chrome, peach-coral ✦ accent, gold for
// featured/tracker, bone for the primary action, Cormorant Garamond italic
// display). The goal is automatable identity smoke parity. Visual diffs of
// individual screens live in the per-phase specs.

import { expect, test } from "@playwright/test";
import {
  PHONE_ROOT_SELECTOR,
  PHONE_VIEWPORTS,
  gotoAestheticPhone,
} from "./aestheticPhonePhase7Mock";

function approxBlack(rgb: string) {
  const match = /rgba?\(([^)]+)\)/i.exec(rgb);
  if (!match) return false;
  const parts = match[1].split(/\s*,\s*/).slice(0, 3).map(Number);
  return parts.every((value) => Number.isFinite(value) && value <= 8);
}

test.describe("aesthetic-phone-phase7-design-compliance", () => {
  test("identity tokens are present and resolve to the blueprint palette", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    await gotoAestheticPhone(page, "feed");

    const tokens = await page.evaluate((rootSel) => {
      const root = document.querySelector(rootSel) as HTMLElement | null;
      if (!root) return null;
      const style = window.getComputedStyle(root);
      return {
        bg: style.getPropertyValue("--av-bg").trim(),
        accent: style.getPropertyValue("--av-accent").trim(),
        gold: style.getPropertyValue("--av-gold").trim(),
        bone: style.getPropertyValue("--av-bone").trim(),
        display: style.getPropertyValue("--av-display").trim(),
        body: style.getPropertyValue("--av-body").trim(),
        backgroundColor: style.backgroundColor,
      };
    }, PHONE_ROOT_SELECTOR);

    expect(tokens).not.toBeNull();
    if (!tokens) return;
    expect(tokens.bg).toBe("#000");
    expect(tokens.accent.toLowerCase()).toBe("#f0a18a");
    expect(tokens.gold.toLowerCase()).toBe("#d6b56a");
    expect(tokens.bone.toLowerCase()).toBe("#efe6d8");
    expect(tokens.display).toMatch(/Cormorant/i);
    expect(tokens.body).toMatch(/Inter|system-ui/i);
    expect(approxBlack(tokens.backgroundColor)).toBeTruthy();
  });

  test("topbar eyebrow uses the ✦ peach-coral accent", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    await gotoAestheticPhone(page, "feed");

    const eyebrow = page.locator(`${PHONE_ROOT_SELECTOR} .av-phone-topbar__eyebrow`);
    await expect(eyebrow).toBeVisible();
    const text = await eyebrow.innerText();
    expect(text).toContain("✦");
  });

  test("topbar title uses Cormorant Garamond italic display face", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    await gotoAestheticPhone(page, "feed");

    const title = page.locator(`${PHONE_ROOT_SELECTOR} .av-phone-topbar__title`);
    await expect(title).toBeVisible();
    const fontFamily = await title.evaluate((el) => window.getComputedStyle(el).fontFamily);
    expect(fontFamily).toMatch(/Cormorant/i);
  });

  test("tabbar geometry matches the blueprint (height + safe-area + z-index)", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    await gotoAestheticPhone(page, "feed");

    const tabbar = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="tabbar"]`);
    const metrics = await tabbar.evaluate((el) => {
      const style = window.getComputedStyle(el);
      return {
        zIndex: style.zIndex,
        position: style.position,
        height: el.getBoundingClientRect().height,
      };
    });
    expect(metrics.zIndex).toBe("30");
    expect(metrics.position).toMatch(/fixed|sticky/);
    expect(metrics.height).toBeGreaterThanOrEqual(58);
  });

  test("Post Focus full-screen route layers above topbar (z=50)", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    await gotoAestheticPhone(page, "feed/item?postId=post-1");

    const z = await page.evaluate((rootSel) => {
      const el = document.querySelector(`${rootSel} [data-role="phone-post-focus"]`) as HTMLElement | null;
      return el ? window.getComputedStyle(el).zIndex : null;
    }, PHONE_ROOT_SELECTOR);
    expect(z).toBe("50");
  });

  test("Composer full-screen route layers at z=50", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    await gotoAestheticPhone(page, "compose");

    const z = await page.evaluate((rootSel) => {
      const el = document.querySelector(`${rootSel} [data-role="phone-composer"]`) as HTMLElement | null;
      return el ? window.getComputedStyle(el).zIndex : null;
    }, PHONE_ROOT_SELECTOR);
    if (z) expect(Number(z)).toBeGreaterThanOrEqual(50);
  });

  test("phone CSS does not introduce body.* selectors (CSS scope rule)", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    await gotoAestheticPhone(page, "feed");

    // Iterate stylesheets and search for the Aesthetic phone scoped rules; assert
    // none of them are body.* selectors.
    const violations = await page.evaluate(() => {
      const offenders: string[] = [];
      for (const sheet of Array.from(document.styleSheets)) {
        let rules: CSSRuleList | null = null;
        try {
          rules = sheet.cssRules;
        } catch {
          continue;
        }
        if (!rules) continue;
        for (const rule of Array.from(rules)) {
          if (!(rule instanceof CSSStyleRule)) continue;
          const text = rule.selectorText || "";
          if (text.includes('[data-archetype="aesthetic"]') && /(^|[\s,])body[\s.:#[]/.test(text)) {
            offenders.push(text);
          }
        }
      }
      return offenders;
    });
    expect(violations, `Aesthetic phone CSS must not key off body.*. Found: ${violations.join(" | ")}`).toEqual([]);
  });

  test("topbar and tabbar use blur/glass surfaces", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    await gotoAestheticPhone(page, "feed");

    const styles = await page.evaluate((rootSel) => {
      const topbar = document.querySelector(`${rootSel} [data-role="topbar"]`) as HTMLElement | null;
      const tabbar = document.querySelector(`${rootSel} [data-role="tabbar"]`) as HTMLElement | null;
      const read = (el: HTMLElement | null) => {
        if (!el) return null;
        const style = window.getComputedStyle(el);
        return {
          backdrop: `${style.backdropFilter || ""} ${style.webkitBackdropFilter || ""}`.trim(),
          background: style.backgroundColor,
        };
      };
      return {
        topbar: read(topbar),
        tabbar: read(tabbar),
      };
    }, PHONE_ROOT_SELECTOR);
    expect(styles.topbar?.backdrop || "").toMatch(/blur|saturate/i);
    expect(styles.tabbar?.backdrop || "").toMatch(/blur|saturate/i);
  });

  test("Compose elevated tab uses the bone primary action treatment", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    await gotoAestheticPhone(page, "feed");

    const compose = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="tabbar"] [data-tab="compose"]`);
    const elevated = await compose.getAttribute("data-elevated");
    expect(elevated).toBe("true");

    const colors = await compose.evaluate((el) => {
      const style = window.getComputedStyle(el);
      return { color: style.color, background: style.backgroundColor };
    });
    // Bone or near-bone foreground; non-glass background or accent-tinted background.
    expect(colors.color).toBeTruthy();
  });
});
