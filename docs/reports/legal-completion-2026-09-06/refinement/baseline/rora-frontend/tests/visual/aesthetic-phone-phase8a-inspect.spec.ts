// Phase 8A — DOM inspection harness. Not a regression test.
// Reports what the topbar icons actually look like in the DOM.

import { test, expect, Page } from "@playwright/test";
import { mockAuthenticatedApi, waitForAppReady } from "./helpers";

const PHONE_ROOT_SELECTOR = '.rora-verse-runtime.is-phone[data-archetype="aesthetic"]';

test("inspect messages body svg too", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockAuthenticatedApi(page);
  await page.goto("/verse/aesthetics/messages");
  await waitForAppReady(page, PHONE_ROOT_SELECTOR);

  const data = await page.evaluate(() => {
    const allSvgs = Array.from(document.querySelectorAll('.rora-verse-runtime.is-phone[data-archetype="aesthetic"] svg'));
    return allSvgs.slice(0, 10).map((svg) => {
      const cs = window.getComputedStyle(svg);
      const parent = svg.parentElement;
      const parentClass = parent?.getAttribute('class') || '';
      const parentRole = parent?.getAttribute('data-role') || '';
      return {
        svgClass: svg.getAttribute('class'),
        parentClass: parentClass.slice(0, 60),
        parentRole,
        computedWidth: cs.width,
        computedHeight: cs.height,
        computedDisplay: cs.display,
      };
    });
  });
  console.log("ALL_SVGS:", JSON.stringify(data, null, 2));
  expect(data.length).toBeGreaterThan(0);
});

test("inspect topbar svg", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockAuthenticatedApi(page);
  await page.goto("/verse/aesthetics/feed");
  await waitForAppReady(page, PHONE_ROOT_SELECTOR);

  const data = await page.evaluate(() => {
    const root = document.querySelector('.rora-verse-runtime.is-phone[data-archetype="aesthetic"]');
    if (!root) return { error: "no root" };
    const topbar = root.querySelector('[data-role="topbar"]');
    if (!topbar) return { error: "no topbar" };
    const buttons = Array.from(topbar.querySelectorAll('button'));
    return {
      topbarHTML: topbar.outerHTML.slice(0, 4000),
      buttonCount: buttons.length,
      buttons: buttons.map((b) => {
        const svg = b.querySelector('svg');
        const cs = svg ? window.getComputedStyle(svg) : null;
        const rect = svg ? svg.getBoundingClientRect() : null;
        const matched: string[] = [];
        try {
          // @ts-ignore
          const rules = svg ? (window as any).getMatchedCSSRules?.(svg) : null;
          if (rules) for (const r of rules) matched.push(r.cssText);
        } catch {}
        return {
          slot: b.getAttribute('data-slot'),
          svgPresent: !!svg,
          svgClass: svg?.getAttribute('class') || null,
          svgWidth: svg?.getAttribute('width') || null,
          svgHeight: svg?.getAttribute('height') || null,
          svgViewBox: svg?.getAttribute('viewBox') || null,
          computedColor: cs?.color || null,
          computedStrokeWidth: cs?.strokeWidth || null,
          computedWidth: cs?.width || null,
          computedHeight: cs?.height || null,
          computedDisplay: cs?.display || null,
          computedVisibility: cs?.visibility || null,
          rectWidth: rect?.width || null,
          rectHeight: rect?.height || null,
        };
      }),
    };
  });

  console.log(JSON.stringify(data, null, 2));
  expect(data.buttonCount).toBeGreaterThan(0);
});
