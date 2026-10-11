import { expect, test, type Page } from "@playwright/test";
import { writeFile } from "node:fs/promises";
import { mockAuthenticatedApi } from "./helpers";

test.use({ isMobile: true, hasTouch: true });

const filters = ["all", "unread", "requests", "content", "mentions", "social"];

async function openInbox(page: Page, width: number, scale: number, populated = false) {
  await page.setViewportSize({ width, height: 832 });
  // Only the isolated Vite origin can reach a network. API data is synthetic.
  await page.route("**/*", route => {
    const url = new URL(route.request().url());
    return url.origin === new URL(test.info().project.use.baseURL!).origin
      ? route.continue() : route.abort();
  });
  await page.routeWebSocket(/.*/, socket => socket.close());
  await mockAuthenticatedApi(page);
  const requestedFilters: string[] = [];
  await page.route("**/rora/main/inbox**", route => {
    const url = new URL(route.request().url());
    if (url.pathname.includes("/inbox/v2")) return route.fulfill({ status: 404, json: {} });
    if (url.pathname.endsWith("unread-count")) return route.fulfill({ json: { count: populated ? 123 : 0 } });
    expect(route.request().method()).toBe("GET");
    requestedFilters.push(url.searchParams.get("filter") || "all");
    const events = populated ? Array.from({ length: 20 }, (_, i) => ({
      id: 90000 + i, event_type: "mention", status: "unread", bucket: "mentions",
      message: `Local layout fixture ${i + 1}`, created_at: "2026-10-10T00:00:00Z",
      source_domain: "main", action_payload: {},
    })) : [];
    return route.fulfill({ json: { events, unreadCount: populated ? 123 : 0, hasMore: false, nextCursor: null } });
  });
  await page.goto("/main/verses");
  await page.locator(".main-mobile-inbox-btn").click();
  if (populated) await expect(page.locator(".main-inbox-row")).toHaveCount(20);
  else await expect(page.locator(".main-inbox-empty")).toContainText("You're caught up.");
  const baseline = await page.locator(".main-inbox-empty, .main-inbox-row-head p").first().evaluate(el => getComputedStyle(el).fontSize);
  // Browser enlargement model, not an Android OS font-setting certification.
  await page.evaluate(scale => { document.documentElement.style.webkitTextSizeAdjust = `${scale * 100}%`; }, scale);
  if (scale > 1) {
    await expect(page.locator("html")).toHaveAttribute("data-rora-text-scale", String(scale));
    // Only compact controls are capped. Ordinary inbox content still enlarges.
    await expect.poll(() => page.locator(".main-inbox-empty, .main-inbox-row-head p").first().evaluate(el => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThan(parseFloat(baseline) * (scale - 0.1));
  }
  return requestedFilters;
}

async function expectSingleRow(page: Page) {
  const geometry = await page.locator(".main-inbox-tabs").evaluate(el => {
    const tabs = [...el.children];
    return {
      height: el.getBoundingClientRect().height,
      rows: new Set(tabs.map(tab => Math.round(tab.getBoundingClientRect().top))).size,
      largestFont: Math.max(...tabs.map(tab => parseFloat(getComputedStyle(tab).fontSize))),
    };
  });
  expect(geometry.rows).toBe(1);
  expect(geometry.height).toBe(32);
  expect(geometry.largestFont).toBeLessThanOrEqual(9.3);
}

async function expectReachable(page: Page, selector: string, textContainerSelector?: string) {
  const geometry = await page.locator(selector).evaluate((el, textContainerSelector) => {
    const r = el.getBoundingClientRect();
    const range = document.createRange(); range.selectNodeContents(el);
    const text = range.getBoundingClientRect();
    const textContainer = textContainerSelector ? el.closest(textContainerSelector)!.getBoundingClientRect() : r;
    let withinClips = true;
    for (let parent = el.parentElement; parent; parent = parent.parentElement) {
      const style = getComputedStyle(parent);
      const clip = parent.getBoundingClientRect();
      if (style.overflowX !== "visible") withinClips &&= r.left >= clip.left - 1 && r.right <= clip.right + 1;
      if (style.overflowY !== "visible") withinClips &&= r.top >= clip.top - 1 && r.bottom <= clip.bottom + 1;
    }
    return {
      selector: el.id || el.className,
      left: r.left, right: r.right, top: r.top, bottom: r.bottom,
      viewport: innerWidth,
      hit: el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)),
      withinClips,
      textFits: text.left >= textContainer.left - 1 && text.right <= textContainer.right + 1 && text.top >= textContainer.top - 1 && text.bottom <= textContainer.bottom + 1,
    };
  }, textContainerSelector);
  expect(geometry.left).toBeGreaterThanOrEqual(0);
  expect(geometry.right).toBeLessThanOrEqual(geometry.viewport + 1);
  expect(geometry.hit).toBe(true);
  expect(geometry.withinClips, JSON.stringify(geometry)).toBe(true);
  expect(geometry.textFits, JSON.stringify(geometry)).toBe(true);
}

async function recordLayout(page: Page, name: string) {
  const layout = await page.locator("#main-inbox-overlay").evaluate(panel => {
    const rect = (el: Element) => el.getBoundingClientRect().toJSON();
    return {
      viewport: { width: innerWidth, height: innerHeight },
      textScale: document.documentElement.dataset.roraTextScale || "1",
      panel: rect(panel),
      parts: [...panel.querySelectorAll(".main-inbox-header, .main-inbox-toolbar, .main-inbox-tabs, .main-inbox-list, .main-inbox-tab")].map(el => ({
        selector: el.id || el.className, rect: rect(el), clientWidth: el.clientWidth, scrollWidth: el.scrollWidth,
      })),
      firstRowParts: [...panel.querySelectorAll(".main-inbox-row-slot:first-of-type .main-inbox-row-footer, .main-inbox-row-slot:first-of-type .main-inbox-row-meta, .main-inbox-row-slot:first-of-type .main-inbox-row-actions")].map(el => ({ selector: el.className, rect: rect(el) })),
    };
  });
  const path = test.info().outputPath(`${name}.json`);
  await writeFile(path, JSON.stringify(layout, null, 2));
  await test.info().attach(`${name}.json`, { path, contentType: "application/json" });
  await page.screenshot({ path: test.info().outputPath(`${name}.png`) });
}

for (const width of [320, 384, 412]) {
  for (const scale of [1, 1.5, 2]) {
    test(`all inbox filters reachable at ${width}px / text ${scale}`, async ({ page }) => {
      const requests = await openInbox(page, width, scale);
      await expectSingleRow(page);
      for (const filter of filters) {
        const selector = `#main-inbox-tab-${filter}`;
        // Assert before click: Playwright's automatic scrolling must not hide clipping.
        await expectReachable(page, selector);
        await page.locator(selector).tap();
        await expect(page.locator(selector)).toHaveAttribute("aria-selected", "true");
        await expect(page.locator(selector)).toHaveAttribute("tabindex", "0");
        await expect(page.locator('.main-inbox-tab[tabindex="0"]')).toHaveCount(1);
        await expect(page.locator("#main-inbox-panel")).toHaveAttribute("aria-labelledby", `main-inbox-tab-${filter}`);
        await expect.poll(() => requests.includes(filter)).toBe(true);
      }
      if (width === 384 && scale === 1.5) await recordLayout(page, "enlarged-filters");
      await expectReachable(page, '#main-inbox-overlay button[aria-label="Close inbox"]');
      await page.locator('#main-inbox-overlay button[aria-label="Close inbox"]').tap();
      await expect(page.locator("#main-inbox-overlay")).toBeHidden();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    });
  }
}

test("large inbox keeps arrow/Home/End focus visible and restores default strip", async ({ page }) => {
  await openInbox(page, 384, 1.5);
  await page.locator("#main-inbox-tab-all").focus();
  for (const filter of filters.slice(1)) {
    await page.keyboard.press("ArrowRight");
    await expect(page.locator(`#main-inbox-tab-${filter}`)).toBeFocused();
    await expectReachable(page, `#main-inbox-tab-${filter}`);
    expect(await page.locator(`#main-inbox-tab-${filter}`).evaluate(el => (
      el.matches(":focus-visible") && getComputedStyle(el).outlineStyle !== "none"
    ))).toBe(true);
  }
  await page.keyboard.press("Home");
  await expect(page.locator("#main-inbox-tab-all")).toBeFocused();
  await page.keyboard.press("End");
  await expect(page.locator("#main-inbox-tab-social")).toBeFocused();
  await expectReachable(page, "#main-inbox-tab-social");
  await page.keyboard.press("ArrowLeft");
  await expect(page.locator("#main-inbox-tab-mentions")).toBeFocused();
  await expect(page.locator("#main-inbox-panel")).toHaveAttribute("aria-labelledby", "main-inbox-tab-mentions");
  await page.evaluate(() => { document.documentElement.style.webkitTextSizeAdjust = "100%"; });
  await expect(page.locator("html")).not.toHaveAttribute("data-rora-text-scale");
  const strip = await page.locator(".main-inbox-tabs").evaluate(el => ({ height: el.getBoundingClientRect().height, rows: new Set([...el.children].map(tab => Math.round(tab.getBoundingClientRect().top))).size }));
  expect(strip.height).toBe(32);
  expect(strip.rows).toBe(1);
});

async function touchDrag(page: Page, from: { x: number; y: number }, to: { x: number; y: number }) {
  const cdp = await page.context().newCDPSession(page);
  try {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [from] });
    for (let step = 1; step <= 6; step++) {
      await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{
        x: from.x + (to.x - from.x) * step / 6, y: from.y + (to.y - from.y) * step / 6,
      }] });
      await page.waitForTimeout(25);
    }
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  } finally { await cdp.detach(); }
}

test("single-row filters preserve aligned populated header and list content access", async ({ page }) => {
  await openInbox(page, 320, 2, true);
  await recordLayout(page, "narrow-populated-enlarged");
  await expectSingleRow(page);
  const alignment = await page.locator(".main-inbox-header").evaluate(el => {
    const title = el.querySelector(".main-inbox-title")!.getBoundingClientRect();
    const actions = el.querySelector(".main-inbox-head-actions")!.getBoundingClientRect();
    return { centerDifference: Math.abs(title.y + title.height / 2 - actions.y - actions.height / 2), separated: title.right <= actions.left };
  });
  expect(alignment.centerDifference).toBeLessThanOrEqual(1);
  expect(alignment.separated).toBe(true);
  // Headings use line-height:1; their glyph bounds can extend outside the line
  // box, so check their text against the actual containing header.
  await expectReachable(page, ".main-inbox-header h3", ".main-inbox-header");
  await expectReachable(page, ".main-inbox-kicker", ".main-inbox-header");
  for (const label of ["Select items", "Refresh inbox", "Close inbox"]) {
    await expectReachable(page, `#main-inbox-overlay button[aria-label="${label}"]`);
  }
  await expectReachable(page, ".main-inbox-head-actions .main-inbox-mark-read");
  for (const filter of filters) await expectReachable(page, `#main-inbox-tab-${filter}`);
  const header = await page.locator(".main-inbox-header").boundingBox();
  const strip = await page.locator(".main-inbox-tabs").boundingBox();
  const list = await page.locator(".main-inbox-list").boundingBox();
  expect(strip!.y).toBeGreaterThanOrEqual(header!.y + header!.height);
  expect(list!.y).toBeGreaterThanOrEqual(strip!.y + strip!.height);
  // Scrolling the list is expected. Never scroll a tab into view to establish
  // filter reachability; every tab was hit-tested at its initial position above.
  await page.locator(".main-inbox-list").evaluate(el => { el.scrollTop = el.scrollHeight; });
  await expectReachable(page, '.main-inbox-row[aria-label="Local layout fixture 20"] .main-inbox-row-head p');
});

test("single-row filters preserve list touch gestures and sheet dismissal", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "Raw touch sequence uses Chromium CDP; layout/activation/focus checks are cross-browser.");
  const requests = await openInbox(page, 320, 2, true);
  const list = await page.locator(".main-inbox-list").boundingBox();
  const y = list!.y + 70;
  await touchDrag(page, { x: 250, y }, { x: 65, y });
  await expect(page.locator("#main-inbox-tab-unread")).toHaveAttribute("aria-selected", "true");
  await expect.poll(() => requests.includes("unread")).toBe(true);
  await touchDrag(page, { x: 65, y }, { x: 250, y });
  await expect(page.locator("#main-inbox-tab-all")).toHaveAttribute("aria-selected", "true");
  await touchDrag(page, { x: 160, y: y + 130 }, { x: 160, y });
  await expect.poll(() => page.locator(".main-inbox-list").evaluate(el => el.scrollTop)).toBeGreaterThan(0);
  await expect(page.locator("#main-inbox-tab-all")).toHaveAttribute("aria-selected", "true");
  const handle = await page.locator(".main-inbox-mobile-swipe-handle").boundingBox();
  await touchDrag(page, { x: 160, y: handle!.y + 2 }, { x: 160, y: handle!.y - 90 });
  await expect(page.locator("#main-inbox-overlay")).toBeHidden();
});
