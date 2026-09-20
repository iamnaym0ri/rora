import { expect, test, type Page } from "@playwright/test";
import { mockAuthenticatedApi, waitForAppReady } from "./helpers";

/**
 * Adaptive large-display scaling — behaviour and interaction proof.
 *
 * The controller (src/displayScale) enlarges the existing desktop composition
 * with root CSS zoom only when the CSS viewport exceeds 1920 × 1080 in both
 * dimensions: s = min(W / 1920, H / 1080). These tests prove the activation
 * rule, density and zoom independence, state continuity across resizes, and
 * that overlays, menus, typing and Verse runtimes behave at 4K.
 *
 * Browser zoom cannot be driven from Playwright, so it is emulated the way the
 * browser reports it: the CSS viewport shrinks and devicePixelRatio rises in
 * the same resize (Chromium only, via CDP). Firefox runs the non-CDP tests
 * with `--browser=firefox`.
 */

const STATIC_FRAME = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGNgYGAAAAAEAAH2FzhVAAAAAElFTkSuQmCC",
  "base64",
);
const ATTR = "data-rora-display-scale";

async function prepare(page: Page, viewport: { width: number; height: number }, options: Record<string, unknown> = {}) {
  await page.route("**/*.gif", (route) => route.fulfill({ status: 200, contentType: "image/png", body: STATIC_FRAME }));
  await page.setViewportSize(viewport);
  await mockAuthenticatedApi(page, { useDefaultTabletFeed: true, usePinnedWorkbenchFixture: true, ...options });
}

const scaleState = (page: Page) => page.evaluate((attr) => {
  const html = document.documentElement;
  return {
    attr: html.getAttribute(attr),
    zoom: (html as any).currentCSSZoom ?? null,
    font: getComputedStyle(html).fontSize,
    inner: [window.innerWidth, window.innerHeight],
    dpr: window.devicePixelRatio,
    overflowX: html.scrollWidth > html.clientWidth,
    path: location.pathname,
  };
}, ATTR);

async function expectScale(page: Page, expected: string | null) {
  await expect.poll(async () => (await scaleState(page)).attr, { timeout: 5000 }).toBe(expected);
}

function rectsOf(page: Page, rootSelector: string, limit = 80, maxDepth = 3) {
  return page.evaluate(({ rootSelector, limit, maxDepth }) => {
    const round = (n: number) => Math.round(n * 100) / 100;
    const TEXT_TAGS = new Set(["button", "a", "span", "p", "h1", "h2", "h3", "h4", "h5", "h6", "label", "small", "em", "strong", "code", "time", "li", "dt", "dd", "td", "th", "input", "textarea"]);
    const out: Array<{ path: string; rect: number[]; font: string; textual: boolean }> = [];
    const root = document.querySelector(rootSelector);
    if (!root) return out;
    const walk = (el: Element, depth: number, prefix: string) => {
      if (depth > maxDepth || out.length >= limit) return;
      let i = 0;
      for (const child of Array.from(el.children)) {
        if (!(child instanceof HTMLElement)) continue;
        const cls = typeof child.className === "string" ? "." + child.className.trim().split(/\s+/).slice(0, 2).join(".") : "";
        const p = `${prefix}>${child.tagName.toLowerCase()}${cls}[${i}]`;
        const b = child.getBoundingClientRect();
        const ownText = Array.from(child.childNodes).some((n) => n.nodeType === 3 && (n.textContent || "").trim().length > 0);
        const textual = ownText || TEXT_TAGS.has(child.tagName.toLowerCase());
        if (b.width > 0 && b.height > 0) out.push({ path: p, rect: [round(b.left), round(b.top), round(b.width), round(b.height)], font: getComputedStyle(child).fontSize, textual });
        walk(child, depth + 1, p);
        i += 1;
      }
    };
    walk(root, 1, "root");
    return out;
  }, { rootSelector, limit, maxDepth });
}

// Composition proof. Element paths must be identical (no responsive branch may
// change). Vertical geometry is strict because a layout change (a wrapped line,
// a moved row, an extra card) always shows up in heights and row positions:
// structural boxes within 5 logical px of height and 10 of y, text-bearing
// elements within 16 of both. Horizontal geometry follows glyph advances,
// which the browser shapes at the enlarged pixel size (monospace stamps and
// script titles drift by a few percent at 2×): structural widths/x must stay
// within max(10 px, 5 %) of the reference; text runs are logged, not asserted.
type Entry = { path: string; rect: number[]; font: string; textual: boolean };
function expectNormalizedMatch(large: Entry[], reference: Entry[], scale: number) {
  const refByPath = new Map(reference.map((e) => [e.path, e]));
  expect(large.map((e) => e.path)).toEqual(reference.map((e) => e.path));
  let maxStructural = 0;
  for (const entry of large) {
    const ref = refByPath.get(entry.path)!;
    const [dx, dy, dw, dh] = entry.rect.map((v, i) => Math.abs(v / scale - ref.rect[i]));
    const label = `${entry.path}: ${entry.rect.map((v) => (v / scale).toFixed(1)).join(",")} vs ${ref.rect.join(",")}`;
    if (entry.textual) {
      expect(Math.max(dy, dh), `${label} (row)`).toBeLessThanOrEqual(16);
      if (Math.max(dx, dw) > 16) console.log(`  text-run drift: ${label}`);
    } else {
      maxStructural = Math.max(maxStructural, dh, dy);
      expect(dh, `${label} (height)`).toBeLessThanOrEqual(5);
      expect(dy, `${label} (y)`).toBeLessThanOrEqual(10);
      const horizontal = Math.max(10, ref.rect[2] * 0.05);
      expect(Math.max(dx, dw), `${label} (width/x within ${horizontal.toFixed(1)})`).toBeLessThanOrEqual(horizontal);
    }
    expect(entry.font, `${entry.path} font`).toBe(ref.font);
  }
  return maxStructural;
}

async function withinViewport(page: Page, selector: string) {
  const box = await page.locator(selector).first().boundingBox();
  const vp = page.viewportSize()!;
  expect(box, `${selector} has a box`).not.toBeNull();
  expect(box!.x, `${selector} left`).toBeGreaterThanOrEqual(-0.5);
  expect(box!.y, `${selector} top`).toBeGreaterThanOrEqual(-0.5);
  expect(box!.x + box!.width, `${selector} right`).toBeLessThanOrEqual(vp.width + 0.5);
  expect(box!.y + box!.height, `${selector} bottom`).toBeLessThanOrEqual(vp.height + 0.5);
  return box!;
}

test.describe("large-display scaling", () => {
  test("activation rule: exactly 1 up to 1920×1080 and for short or narrow windows, contain fit above", async ({ page }) => {
    await prepare(page, { width: 1920, height: 1080 });
    await page.goto("/main/verses");
    await waitForAppReady(page, ".main-shell-root");
    const table: Array<[number, number, string | null]> = [
      [390, 844, null], [834, 1112, null], [1180, 820, null],
      [1366, 768, null], [1440, 900, null], [1536, 864, null], [1920, 1080, null],
      [1920, 1200, null], [2560, 1080, null], [3840, 1080, null],
      [1921, 1081, "1.0005"], [2560, 1440, "1.3333"], [2560, 1600, "1.3333"],
      [3440, 1440, "1.3333"], [3840, 2030, "1.8796"], [3840, 2160, "2"],
      [1920, 1080, null],
    ];
    for (const [width, height, expected] of table) {
      await page.setViewportSize({ width, height });
      await expectScale(page, expected);
      const state = await scaleState(page);
      expect(state.zoom, `${width}x${height} zoom`).toBeCloseTo(expected ? Number(expected) : 1, 3);
      if (expected) expect(state.font, `${width}x${height} root font`).toBe("16px");
      expect(state.overflowX, `${width}x${height} horizontal overflow`).toBe(false);
    }
  });

  test("density alone never enlarges: same CSS viewport at DPR 1, 2 and 3 gives the same scale", async ({ browser }) => {
    for (const [viewport, dpr, expected] of [
      [{ width: 1920, height: 1080 }, 2, null], [{ width: 1920, height: 1080 }, 3, null],
      [{ width: 3840, height: 2160 }, 1, "2"], [{ width: 3840, height: 2160 }, 2, "2"],
      [{ width: 2560, height: 1440 }, 1.5, "1.3333"],
    ] as const) {
      const context = await browser.newContext({ viewport, deviceScaleFactor: dpr });
      const page = await context.newPage();
      await prepare(page, viewport);
      await page.goto("/main/verses");
      await waitForAppReady(page, ".main-shell-root");
      const state = await scaleState(page);
      expect(state.dpr).toBe(dpr);
      expect(state.attr, `${viewport.width}x${viewport.height}@${dpr}`).toBe(expected);
      await context.close();
    }
  });

  test("browser zoom is preserved: a resize that changes devicePixelRatio keeps the fit; a plain resize re-fits", async ({ page, browserName }) => {
    test.skip(browserName !== "chromium", "page-zoom emulation uses CDP");
    await prepare(page, { width: 3840, height: 2160 });
    await page.goto("/main/verses");
    await waitForAppReady(page, ".main-shell-root");
    await expectScale(page, "2");
    // The bottom dock is a fixed 76 layout-px box; px/rem lengths must grow
    // with browser zoom exactly as on any unscaled page (vw-sized text, like
    // the brand title, follows the CSS viewport under zoom by design).
    const dock = page.locator(".main-bottom-dock-inner").first();
    const devicePixelHeight = async () => (await dock.boundingBox())!.height * (await scaleState(page)).dpr;
    const base = await devicePixelHeight();

    const client = await page.context().newCDPSession(page);
    const emulateZoom = async (zoom: number) => {
      await client.send("Emulation.setDeviceMetricsOverride", {
        width: Math.round(3840 / zoom), height: Math.round(2160 / zoom), deviceScaleFactor: zoom, mobile: false,
      });
      await page.waitForFunction((w) => window.innerWidth === w, Math.round(3840 / zoom));
      await page.waitForTimeout(100);
    };

    // 125 %, 150 %, 200 %: the CSS viewport shrinks and devicePixelRatio rises together.
    for (const zoom of [1.25, 1.5, 2]) {
      await emulateZoom(zoom);
      const state = await scaleState(page);
      expect(state.dpr).toBeCloseTo(zoom, 3);
      expect(state.attr, `fit kept at ${zoom * 100}% zoom`).toBe("2");
      expect(await devicePixelHeight(), `dock grows with ${zoom * 100}% zoom`).toBeCloseTo(base * zoom, 0);
    }
    // At 200 % zoom, a plain window resize (same density) re-fits from the CSS viewport.
    await client.send("Emulation.setDeviceMetricsOverride", { width: 1800, height: 1000, deviceScaleFactor: 2, mobile: false });
    await page.waitForFunction(() => window.innerWidth === 1800);
    await expectScale(page, null);
    // Back to 100 %: density changes again, the last fit (none) is kept until the next plain resize.
    await client.send("Emulation.setDeviceMetricsOverride", { width: 3600, height: 2000, deviceScaleFactor: 1, mobile: false });
    await page.waitForFunction(() => window.innerWidth === 3600);
    await page.waitForTimeout(150);
    await expectScale(page, null);
    await client.send("Emulation.setDeviceMetricsOverride", { width: 3840, height: 2160, deviceScaleFactor: 1, mobile: false });
    await page.waitForFunction(() => window.innerWidth === 3840);
    await expectScale(page, "2");
    await client.send("Emulation.clearDeviceMetricsOverride");
  });

  test("resizing across activation and fullscreen keeps the draft, the scroll position, the route and the mounted tree", async ({ page }) => {
    await prepare(page, { width: 1920, height: 1080 });
    await page.goto("/main/verses");
    await waitForAppReady(page, ".main-shell-root");
    await page.waitForTimeout(800);
    const search = page.getByRole("textbox", { name: "Search users" });
    await search.fill("unsaved draft");
    await page.mouse.move(960, 540);
    await page.mouse.wheel(0, 600);
    await page.waitForTimeout(300);
    await page.evaluate(() => { (document.querySelector(".main-shell-root") as HTMLElement).dataset.ldMounted = "before-resize"; });
    const scrollTop = () => page.evaluate(() => (document.querySelector(".main-packet-list") as HTMLElement).scrollTop);
    const before = await scrollTop();
    expect(before).toBeGreaterThan(0);

    const check = async (label: string, expected: string | null) => {
      await expectScale(page, expected);
      await expect(search, `${label}: draft`).toHaveValue("unsaved draft");
      expect(await page.evaluate(() => (document.querySelector(".main-shell-root") as HTMLElement).dataset.ldMounted), `${label}: no remount`).toBe("before-resize");
      const top = await scrollTop();
      expect(top, `${label}: scroll position kept (browser scroll anchoring may shift it by the layout delta)`).toBeGreaterThan(before - 24);
      expect(top, `${label}: scroll position not reset`).toBeLessThan(before + 24);
      expect((await scaleState(page)).path, `${label}: route`).toBe("/main/feed");
    };
    await page.setViewportSize({ width: 3840, height: 2160 }); await check("into 4K", "2");
    await page.setViewportSize({ width: 3840, height: 2030 }); await check("4K with browser chrome", "1.8796");
    await page.setViewportSize({ width: 3840, height: 2160 }); await check("fullscreen", "2");
    await page.setViewportSize({ width: 3840, height: 2030 }); await check("leave fullscreen", "1.8796");
    await page.setViewportSize({ width: 2560, height: 1440 }); await check("1440p", "1.3333");
    await page.setViewportSize({ width: 1920, height: 1080 }); await check("back to the reference", null);
    expect(await page.evaluate(() => document.documentElement.style.getPropertyValue("--rora-display-scale"))).toBe("");
  });

  test("4K overlays: inbox anchored to its trigger, settings drawer, post viewer, typing and Escape", async ({ page }) => {
    await prepare(page, { width: 3840, height: 2160 });
    await page.goto("/main/verses");
    await waitForAppReady(page, ".main-shell-root");
    await expectScale(page, "2");
    await page.waitForTimeout(800);

    // Inbox: positioned from the trigger's rect (viewport px) into fixed layout px.
    const inboxTrigger = page.getByRole("button", { name: "Open inbox" });
    const triggerBox = (await inboxTrigger.boundingBox())!;
    await inboxTrigger.click();
    const inbox = page.locator(".main-inbox-overlay.is-visible");
    await expect(inbox).toBeVisible();
    const inboxBox = await withinViewport(page, ".main-inbox-overlay.is-visible");
    expect(Math.abs((inboxBox.x + inboxBox.width) - (triggerBox.x + triggerBox.width)), "inbox right edge follows the trigger").toBeLessThanOrEqual(3);
    expect(Math.abs(inboxBox.y - (triggerBox.y + triggerBox.height + 10 * 2)), "inbox sits 10 layout px (20 real px) below the trigger").toBeLessThanOrEqual(3);
    await page.keyboard.press("Escape");
    await expect(inbox).toBeHidden();

    // Settings drawer.
    await page.getByRole("button", { name: "Verse settings" }).click();
    await expect(page.locator(".main-verse-settings-drawer")).toBeVisible();
    await withinViewport(page, ".main-verse-settings-drawer");
    await page.getByRole("button", { name: "Close verse settings" }).click();
    await expect(page.locator(".main-verse-settings-drawer")).toBeHidden();

    // Post viewer (image overlay) from the first packet's media.
    await page.locator(".main-feed-packet-shell").first().locator("img").nth(1).click();
    const viewer = page.locator(".main-feed-post-overlay-shell");
    await expect(viewer).toBeVisible();
    await withinViewport(page, ".main-feed-post-overlay-shell");
    const slide = await withinViewport(page, ".main-feed-post-overlay-slide img");
    expect(slide.width).toBeGreaterThan(400);
    await page.keyboard.press("Escape");
    await expect(viewer).toBeHidden();

    // Typing, caret and keyboard focus.
    const search = page.getByRole("textbox", { name: "Search users" });
    await search.click();
    await page.keyboard.type("scaled typing");
    await expect(search).toHaveValue("scaled typing");
    await expect(search).toBeFocused();
    await page.keyboard.press("Escape");
    await expectScale(page, "2");
  });

  test("4K messages: the conversation menu opens beside its trigger inside the viewport", async ({ page }) => {
    await prepare(page, { width: 3840, height: 2160 }, { useDefaultTabletMessages: true });
    await page.goto("/main/verses");
    await waitForAppReady(page, ".main-shell-root");
    await expectScale(page, "2");
    await page.getByRole("button", { name: "Messages" }).click();
    await expect(page.locator(".main-thread-row").first()).toBeVisible({ timeout: 20_000 });
    await page.locator(".main-thread-row").first().click();
    const options = page.getByRole("button", { name: "Conversation options" });
    await expect(options).toBeVisible();
    const triggerBox = (await options.boundingBox())!;
    await options.click();
    const popover = page.locator(".main-conversation-menu-popover");
    await expect(popover).toBeVisible();
    const box = await withinViewport(page, ".main-conversation-menu-popover");
    const below = Math.abs(box.y - (triggerBox.y + triggerBox.height + 7 * 2));
    const above = Math.abs((box.y + box.height) - (triggerBox.y - 7 * 2));
    expect(Math.min(below, above), "popover hugs the trigger (7 layout px gap)").toBeLessThanOrEqual(3);
    // The composer still takes text under zoom.
    const composer = page.locator("textarea, [contenteditable='true']").last();
    await page.keyboard.press("Escape");
    await expect(popover).toBeHidden();
    await composer.click();
    await page.keyboard.type("hello at 4K");
    await expect(composer).toHaveValue(/hello at 4K/);
  });

  // The shared mock's /verses/enter payload carries no blocks for the
  // predefined runtime's centre region (the runtime chrome mounts, the region
  // stays empty), so the representative predefined layout is checked through
  // the embedded Verse preview, which the pinned-workbench fixture populates.
  test("predefined Verse layout (embedded Aesthetics preview) at 4K is the 1920 composition ×2", async ({ page }) => {
    await prepare(page, { width: 1920, height: 1080 });
    await page.goto("/main/aesthetics/preview");
    await waitForAppReady(page, ".main-verse-preview-page.is-shell-embedded");
    await page.waitForTimeout(1500);
    const reference = await rectsOf(page, ".main-verse-preview-page", 160, 8);
    expect(reference.length).toBeGreaterThanOrEqual(8);
    await page.setViewportSize({ width: 3840, height: 2160 });
    await expectScale(page, "2");
    await page.waitForTimeout(1200);
    const large = await rectsOf(page, ".main-verse-preview-page", 160, 8);
    const maxDelta = expectNormalizedMatch(large, reference, 2);
    expect((await scaleState(page)).overflowX).toBe(false);
    console.log(`aesthetics preview: ${large.length} elements, max structural vertical Δ ${maxDelta.toFixed(2)} logical px`);
  });

  // The live Channel Hub route cannot be confirmed in this environment (the
  // repository's own channel-hub.spec "desktop default" fails identically at
  // HEAD with "Switchboard is temporarily unavailable"), so the presentation
  // layer is driven through its fixture-only harness with root zoom applied the
  // way the controller applies it. All three registered layouts are checked.
  for (const [name, layoutId, rootSelector] of [
    ["switchboard", "channel_hub.layout.switchboard.v1", ".sbw-shell"],
    ["stage-forward rail", "channel_hub.layout.stage_forward_rail.v1", ".chx-rail"],
    ["community map", "channel_hub.layout.community_map.v1", ".chx-map"],
  ] as const) {
    test(`Channel Hub ${name} layout under root zoom 2 is the unscaled composition ×2`, async ({ page }) => {
      const url = `/channel-hub-layouts-harness.html?layout=${encodeURIComponent(layoutId)}&scene=SB-CORE-OWNER-NORMAL-1440&vp=1440&chrome=0`;
      await page.setViewportSize({ width: 1920, height: 1080 });
      await page.goto(url, { waitUntil: "networkidle" });
      await page.locator("#chx-frame").waitFor({ state: "visible" });
      await expect(page.locator(rootSelector).first()).toBeVisible();
      await page.waitForTimeout(400);
      const reference = await rectsOf(page, "#chx-frame", 160, 7);
      expect(reference.length).toBeGreaterThan(10);

      await page.setViewportSize({ width: 3840, height: 2160 });
      await page.addStyleTag({ path: "src/displayScale/displayScale.css" });
      await page.evaluate(() => {
        document.documentElement.setAttribute("data-rora-display-scale", "2");
        document.documentElement.style.setProperty("--rora-display-scale", "2");
      });
      await page.waitForTimeout(400);
      expect(await page.evaluate(() => (document.documentElement as any).currentCSSZoom)).toBe(2);
      const large = await rectsOf(page, "#chx-frame", 160, 7);
      const maxDelta = expectNormalizedMatch(large, reference, 2);
      expect((await scaleState(page)).overflowX).toBe(false);
      console.log(`channel hub ${name}: ${large.length} elements, max structural vertical Δ ${maxDelta.toFixed(2)} logical px`);
    });
  }

  test("disable path: the stored flag removes every override without a reload", async ({ page }) => {
    await prepare(page, { width: 3840, height: 2160 });
    await page.goto("/main/verses");
    await waitForAppReady(page, ".main-shell-root");
    await expectScale(page, "2");
    await page.evaluate(() => (window as any).__roraDisplayScale.disable());
    await expectScale(page, null);
    expect(await page.evaluate(() => [document.documentElement.style.getPropertyValue("--rora-display-scale"), localStorage.getItem("rora.displayScale")])).toEqual(["", "off"]);
    await page.reload();
    await waitForAppReady(page, ".main-shell-root");
    await expectScale(page, null);
    await page.evaluate(() => (window as any).__roraDisplayScale.enable());
    await expectScale(page, "2");
  });
});
