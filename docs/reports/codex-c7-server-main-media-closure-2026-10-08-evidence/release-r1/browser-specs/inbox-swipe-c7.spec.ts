import { expect, test, type Page } from "./guarded-fixture";
import { mockAuthenticatedApi } from "./helpers";

test.use({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true });

async function swipe(page: Page, direction: "left" | "right") {
  // CDP coordinates bypass Playwright actionability. Wait for the actual panel/list
  // transitions before measuring the hit point; do not alter the product animation.
  await expect.poll(() => page.evaluate(() =>
    [...document.querySelectorAll(".main-inbox-overlay, .main-inbox-list")]
      .flatMap(el => el.getAnimations()).filter(a => a.playState === "running").length
  )).toBe(0);
  const box = await page.locator(".main-inbox-list").boundingBox();
  expect(box).not.toBeNull();
  const y = box!.y + Math.min(box!.height / 2, 80);
  const start = direction === "left" ? 320 : 90;
  const end = direction === "left" ? 90 : 320;
  const cdp = await page.context().newCDPSession(page);
  try {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: start, y }] });
    for (let step = 1; step <= 6; step++) {
      await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: start + (end - start) * step / 6, y }] });
      await page.waitForTimeout(25);
    }
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  } finally { await cdp.detach(); }
}

test("empty and first-load inbox sections remain swipeable without late-response navigation", async ({ page }) => {
  await mockAuthenticatedApi(page);
  let releaseUnread!: () => void;
  const unreadResponse = new Promise<void>((resolve) => { releaseUnread = resolve; });
  await page.route("**/rora/main/inbox**", async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.includes("/inbox/v2")) return route.fulfill({ status: 404, json: { error: "Not found" } });
    if (url.pathname.endsWith("unread-count")) return route.fulfill({ json: { count: 0 } });
    if (url.searchParams.get("filter") === "unread") await unreadResponse;
    return route.fulfill({ json: { events: [], hasMore: false, nextCursor: null } });
  });
  await page.goto("/main/verses");
  await page.locator(".main-mobile-inbox-btn").click();
  await expect(page.locator(".main-inbox-empty")).toContainText("You're caught up.");
  await swipe(page, "left");
  await expect(page.locator('#main-inbox-tab-unread')).toHaveAttribute("aria-selected", "true");
  await expect(page.locator(".main-inbox-skeleton-list")).toBeVisible();
  await swipe(page, "left");
  await expect(page.locator('#main-inbox-tab-requests')).toHaveAttribute("aria-selected", "true");
  releaseUnread();
  await expect(page.locator(".main-inbox-empty")).toContainText("No pending requests.");
  await swipe(page, "right");
  await expect(page.locator(".main-inbox-empty")).toContainText("No unread items.");
  await swipe(page, "right");
  await expect(page.locator(".main-inbox-empty")).toContainText("You're caught up.");
  await swipe(page, "right");
  await expect(page.locator('#main-inbox-tab-all')).toHaveAttribute("aria-selected", "true");
});
