import { expect, test, Page } from "@playwright/test";
import { mockAuthenticatedApi, waitForAppReady } from "../visual/helpers";

// Release 2.2.17, iMac item 16: a long Settings page scrolls inside its scroller; nothing above the card is squashed.
// Phone sizes: iPhone 11 (414 x 896) and Galaxy A16 (412 x 915). Set IMAC_2217_SHOTS to keep screenshots.

const VIEWPORTS = [
  { name: "iphone11", width: 414, height: 896 },
  { name: "a16", width: 412, height: 915 },
];

// Every flex item in a column whose box is shorter than its content is squashed. Scroll boxes are reported separately.
async function measure(page: Page) {
  return page.evaluate(() => {
    const root = document.querySelector(".main-settings-shell, .main-verse-root-shell");
    if (!root) return null;
    const squashed: string[] = [];
    for (const el of root.querySelectorAll<HTMLElement>("*")) {
      const parent = el.parentElement;
      if (!parent) continue;
      const parentStyle = getComputedStyle(parent);
      if (!parentStyle.display.includes("flex") || !parentStyle.flexDirection.startsWith("column")) continue;
      const style = getComputedStyle(el);
      if (style.display === "none" || style.position === "absolute" || style.position === "fixed") continue;
      if (style.overflowY === "auto" || style.overflowY === "scroll") continue;
      const height = el.getBoundingClientRect().height;
      if (el.scrollHeight - height > 2) squashed.push(`${el.className || el.tagName}:${Math.round(height)}<${el.scrollHeight}`);
    }
    const scrollers = [...root.querySelectorAll<HTMLElement>("*")]
      .filter((el) => /auto|scroll/.test(getComputedStyle(el).overflowY) && el.scrollHeight > el.clientHeight + 1)
      .map((el) => String(el.className).split(" ")[0]);
    const content = root.querySelector<HTMLElement>(".main-settings-content, .main-verse-root-content");
    return { squashed, scrollers, contentHeight: Math.round(content?.getBoundingClientRect().height || 0), contentScrollHeight: content?.scrollHeight || 0 };
  });
}

for (const viewport of VIEWPORTS) {
  test(`Main Settings: every phone page scrolls in its scroller (${viewport.name})`, async ({ page }, info) => {
    await page.setViewportSize(viewport);
    await mockAuthenticatedApi(page);
    await page.goto("/settings");
    await waitForAppReady(page, ".main-settings-shell.is-phone-settings");
    const labels = await page.locator(".main-settings-rail-btn").allInnerTexts();
    expect(labels.length).toBeGreaterThan(5);
    const report: Record<string, unknown> = {};
    for (const label of labels) {
      await page.locator(".main-settings-rail-btn", { hasText: label }).first().click();
      await expect(page.locator(".main-settings-shell.is-phone-settings-detail")).toBeVisible();
      const result = await measure(page);
      report[label] = result;
      expect(result?.squashed, `${label} squashed`).toEqual([]);
      // A page taller than the screen scrolls in the scroller, never inside the content column.
      expect(result?.scrollers.filter((s) => s === "main-settings-content"), `${label} content scrolls itself`).toEqual([]);
      if (label.trim() === "Privacy") {
        // The mechanism: a block with clipped overflow above the card (a notice, a banner, a slider) keeps its height
        // on a long page. With the content column as a fixed-height scroll box and flex-shrink: 1 it was crushed.
        const kept = await page.evaluate(() => {
          const content = document.querySelector(".main-settings-content");
          const probe = document.createElement("div");
          probe.style.overflow = "hidden";
          probe.innerHTML = '<div style="height:80px"></div>';
          content?.prepend(probe);
          const height = Math.round(probe.getBoundingClientRect().height);
          probe.remove();
          return height;
        });
        expect(kept, "a clipped block above the card keeps its height").toBe(80);
        const scroller = page.locator(".main-settings-content-scroller");
        const top = await page.locator(".main-settings-card-head").first().boundingBox();
        await shot(page, `item16-settings-privacy-top-${viewport.name}`, info.project.name);
        await scroller.evaluate((el) => { el.scrollTop = el.scrollHeight; });
        expect(await scroller.evaluate((el) => el.scrollTop)).toBeGreaterThan(200);
        await shot(page, `item16-settings-privacy-end-${viewport.name}`, info.project.name);
        await scroller.evaluate((el) => { el.scrollTop = 0; });
        expect(top?.height).toBeGreaterThan(20);
      }
      await page.getByRole("button", { name: "Back to settings" }).click();
      await expect(page.locator(".main-settings-shell.is-phone-settings:not(.is-phone-settings-detail)")).toBeVisible();
    }
    await info.attach("settings-measurements", { body: JSON.stringify(report, null, 2), contentType: "application/json" });
  });

  test(`Verse Settings: every phone page scrolls in its scroller (${viewport.name})`, async ({ page }, info) => {
    await page.setViewportSize(viewport);
    await mockAuthenticatedApi(page);
    await page.goto("/verse-settings");
    await waitForAppReady(page, ".main-verse-root-shell.is-phone-verse-settings");
    const labels = await page.locator(".main-verse-root-rail-btn").allInnerTexts();
    expect(labels.length).toBeGreaterThan(2);
    const report: Record<string, unknown> = {};
    for (const label of labels) {
      await page.locator(".main-verse-root-rail-btn", { hasText: label }).first().click();
      await expect(page.locator(".main-verse-root-shell.is-phone-verse-settings-detail")).toBeVisible();
      const result = await measure(page);
      report[label] = result;
      expect(result?.squashed, `${label} squashed`).toEqual([]);
      expect(result?.scrollers.filter((s) => s === "main-verse-root-content"), `${label} content scrolls itself`).toEqual([]);
      const kept = await page.evaluate(() => {
        const content = document.querySelector(".main-verse-root-content");
        const filler = document.createElement("div");
        filler.style.cssText = "height:3000px;flex:0 0 auto";
        const probe = document.createElement("div");
        probe.style.overflow = "hidden";
        probe.innerHTML = '<div style="height:80px"></div>';
        content?.prepend(probe);
        content?.append(filler);
        const height = Math.round(probe.getBoundingClientRect().height);
        probe.remove();
        filler.remove();
        return height;
      });
      expect(kept, `${label}: a clipped block above the card keeps its height on a long page`).toBe(80);
      await page.getByRole("button", { name: "Back to Verse settings" }).click();
      await expect(page.locator(".main-verse-root-shell.is-phone-verse-settings:not(.is-phone-verse-settings-detail)")).toBeVisible();
    }
    await info.attach("verse-settings-measurements", { body: JSON.stringify(report, null, 2), contentType: "application/json" });
  });
}

async function shot(page: Page, name: string, project: string) {
  const dir = process.env.IMAC_2217_SHOTS;
  if (dir) await page.screenshot({ path: `${dir}/${project}-${name}.png` });
}
