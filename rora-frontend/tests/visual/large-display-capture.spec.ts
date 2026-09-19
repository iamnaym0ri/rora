import { expect, test } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { mockAuthenticatedApi, waitForAppReady } from "./helpers";

/**
 * Evidence capture for the adaptive large-display scaling layer.
 *
 * Phase is selected with LD_PHASE=before|after. Each run writes viewport
 * screenshots and a geometry fingerprint (landmark rects, html font-size,
 * scale attributes) under docs/reports/large-display-scaling-2026-09-11/<phase>/.
 * Protected viewports are additionally compared pixel-for-pixel through
 * toHaveScreenshot against the snapshot taken in the "before" phase.
 */

const PHASE = process.env.LD_PHASE === "after" ? "after" : "before";
const FIXED_TIME = new Date("2026-09-11T12:00:00Z");
const REPORT_DIR = path.resolve(fileURLToPath(new URL(".", import.meta.url)), "../../../docs/reports/large-display-scaling-2026-09-11");
const OUT_DIR = path.join(REPORT_DIR, PHASE);

const PROTECTED = [
  { width: 1366, height: 768 },
  { width: 1440, height: 900 },
  { width: 1536, height: 864 },
  { width: 1920, height: 1080 },
];
const LARGE = [
  { width: 2560, height: 1440 },
  { width: 3840, height: 2160 },
  { width: 3440, height: 1440 },
  { width: 2560, height: 1080 },
];

fs.mkdirSync(OUT_DIR, { recursive: true });

// 1×1 opaque dark-grey PNG.
const STATIC_FRAME = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGNgYGAAAAAEAAH2FzhVAAAAAElFTkSuQmCC",
  "base64",
);

// The shell crossfades its background for ~740ms after a section switch and
// the drawer animates; wait past both so consecutive screenshots are stable.
async function settle(page, ms = 1200) {
  await page.evaluate(() => (document as any).fonts?.ready);
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(ms);
}

async function geometry(page, label: string) {
  return page.evaluate((label) => {
    const round = (n: number) => Math.round(n * 100) / 100;
    const rect = (el: Element) => {
      const b = el.getBoundingClientRect();
      return [round(b.left), round(b.top), round(b.width), round(b.height)];
    };
    const root = document.querySelector(".main-shell-root");
    const landmarks: Record<string, unknown> = {};
    const named = [
      ".main-shell-root", ".main-shell-stage", ".main-top-left", ".main-bottom-dock-inner",
      ".main-verse-settings-drawer", ".main-section",
    ];
    for (const sel of named) {
      const el = document.querySelector(sel);
      if (el) landmarks[sel] = rect(el);
    }
    const tree: Array<{ path: string; rect: number[]; font: string }> = [];
    const walk = (el: Element, depth: number, prefix: string) => {
      if (depth > 3 || tree.length >= 240) return;
      let i = 0;
      for (const child of Array.from(el.children)) {
        if (!(child instanceof HTMLElement)) continue;
        const cls = child.className && typeof child.className === "string" ? "." + child.className.trim().split(/\s+/).slice(0, 2).join(".") : "";
        const p = `${prefix}>${child.tagName.toLowerCase()}${cls}[${i}]`;
        const b = child.getBoundingClientRect();
        if (b.width > 0 && b.height > 0) {
          tree.push({ path: p, rect: rect(child), font: getComputedStyle(child).fontSize });
        }
        walk(child, depth + 1, p);
        i += 1;
      }
    };
    if (root) walk(root, 1, "root");
    const html = document.documentElement;
    return {
      label,
      inner: [window.innerWidth, window.innerHeight],
      docClient: [html.clientWidth, html.clientHeight],
      bodyClient: [document.body.clientWidth, document.body.clientHeight],
      htmlFontSize: getComputedStyle(html).fontSize,
      scaleAttr: html.getAttribute("data-rora-display-scale"),
      scaleVar: getComputedStyle(html).getPropertyValue("--rora-display-scale").trim(),
      currentCSSZoom: (html as any).currentCSSZoom ?? null,
      landmarks,
      tree,
    };
  }, label);
}

function scrollerUnderCenter(page) {
  return page.evaluate(() => {
    let el = document.elementFromPoint(window.innerWidth / 2, window.innerHeight / 2) as HTMLElement | null;
    while (el && el !== document.body) {
      const st = getComputedStyle(el);
      if (/(auto|scroll)/.test(st.overflowY) && el.scrollHeight > el.clientHeight + 4) {
        return { cls: el.className, scrollTop: el.scrollTop, scrollHeight: el.scrollHeight, clientHeight: el.clientHeight };
      }
      el = el.parentElement;
    }
    return null;
  });
}

test.describe.configure({ mode: "serial" });

for (const viewport of [...PROTECTED, ...LARGE]) {
  const isProtected = PROTECTED.some((v) => v.width === viewport.width && v.height === viewport.height);
  const tag = `${viewport.width}x${viewport.height}`;

  test(`capture ${tag}`, async ({ page }) => {
    test.setTimeout(240_000);
    await page.clock.setFixedTime(FIXED_TIME);
    // The shell paints animated GIF backgrounds (e.g. grunge2.gif on the Verse
    // Hub). Serve every GIF as one static frame so consecutive screenshots are
    // identical; layout is unaffected by the image content.
    await page.route("**/*.gif", (route) => route.fulfill({ status: 200, contentType: "image/png", body: STATIC_FRAME }));
    await page.setViewportSize(viewport);
    await mockAuthenticatedApi(page, { useDefaultTabletFeed: true, usePinnedWorkbenchFixture: true });
    // The feed, by address: `/app` opens the Verse Hub now.
    await page.goto("/main/feed");
    await waitForAppReady(page, ".main-shell-root");
    await settle(page);

    const record: Record<string, unknown> = { viewport, phase: PHASE };
    record.feed = await geometry(page, "feed");
    await page.screenshot({ path: path.join(OUT_DIR, `feed-${tag}.png`), animations: "disabled" });
    if (isProtected) {
      await expect(page).toHaveScreenshot(`feed-${tag}.png`, { animations: "disabled", maxDiffPixels: 0, threshold: 0 });
    }

    // Scrolled view: wheel over the centre of the stage and record the scroller.
    await page.mouse.move(viewport.width / 2, viewport.height / 2);
    await page.mouse.wheel(0, 600);
    await page.waitForTimeout(400);
    record.scrolled = { scroller: await scrollerUnderCenter(page), geometry: await geometry(page, "feed-scrolled") };
    await page.screenshot({ path: path.join(OUT_DIR, `feed-scrolled-${tag}.png`), animations: "disabled" });
    if (isProtected) {
      await expect(page).toHaveScreenshot(`feed-scrolled-${tag}.png`, { animations: "disabled", maxDiffPixels: 0, threshold: 0 });
    }

    // Open overlay: the Verse settings drawer.
    await page.getByRole("button", { name: "Verse settings" }).click();
    await expect(page.locator(".main-verse-settings-drawer")).toBeVisible();
    await settle(page);
    record.drawer = await geometry(page, "feed-drawer");
    await page.screenshot({ path: path.join(OUT_DIR, `feed-drawer-${tag}.png`), animations: "disabled" });
    if (isProtected) {
      await expect(page).toHaveScreenshot(`feed-drawer-${tag}.png`, { animations: "disabled", maxDiffPixels: 0, threshold: 0 });
    }
    await page.getByRole("button", { name: "Close verse settings" }).click();
    await expect(page.locator(".main-verse-settings-drawer")).toBeHidden();

    if (isProtected || viewport.width === 3840) {
      for (const [name, button, watermark] of [["messages", "Messages", "Messages"], ["verses", "Verse Hub", "Verse Hub"], ["profile", "Profile", "Profile"]] as const) {
        await page.getByRole("button", { name: button }).click();
        await expect(page.locator(".main-shell-watermark span")).toHaveText(watermark, { timeout: 20000 });
        await settle(page);
        record[name] = await geometry(page, name);
        await page.screenshot({ path: path.join(OUT_DIR, `${name}-${tag}.png`), animations: "disabled" });
        if (isProtected) {
          await expect(page).toHaveScreenshot(`${name}-${tag}.png`, { animations: "disabled", maxDiffPixels: 0, threshold: 0 });
        }
      }
    }

    fs.writeFileSync(path.join(OUT_DIR, `geometry-${tag}.json`), JSON.stringify(record, null, 2));
  });
}
