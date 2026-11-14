import { expect, test } from "@playwright/test";

// Release 2.2.19, iMac items 13 and 16 in the browser: the Verse preview hero's stats and double tap, and the
// connections card (green dot, bigger picture, private / loading / failed states).
const SHOTS = process.env.IMAC_2219_SHOTS || "";

test("item 13: the hero carries the card's stats top right; a double tap likes once and never unlikes; Enter keeps its tap", async ({ page }, info) => {
  let likes = 0;
  let liked = false;
  await page.route("**/rora/main/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/verses/engagement")) return route.fulfill({ json: { items: [{ verseId: 41, stats: { likeCount: liked ? 13 : 12, commentCount: 3, shareCount: 2, viewerLiked: liked }, viewer: { canLike: true, commentAccess: "members" } }] } });
    if (path.endsWith("/verses/41/like")) { likes += 1; liked = !liked; return route.fulfill({ json: { liked, likeCount: liked ? 13 : 12 } }); }
    return route.fulfill({ json: {} });
  });
  await page.goto("/tests/fixtures/imac-2219.html?view=hero");
  const pill = page.locator(".main-hero-box.is-preview-page > .main-verse-engagement");
  await expect(pill.getByRole("button", { name: /Like Verse, 12 likes/ })).toBeEnabled();
  const m = await page.locator(".main-hero-box").evaluate((hero) => {
    const h = hero.getBoundingClientRect(), p = hero.querySelector(":scope > .main-verse-engagement")!.getBoundingClientRect();
    const tops = [...hero.querySelectorAll(":scope > .main-verse-engagement button")].map((b) => Math.round(b.getBoundingClientRect().top));
    const enter = hero.querySelector(".main-enter-verse-btn")!.getBoundingClientRect();
    const atEnter = document.elementFromPoint(enter.left + enter.width / 2, enter.top + enter.height / 2);
    return { right: Math.round(h.right - p.right), top: Math.round(p.top - h.top), oneRow: Math.max(...tops) - Math.min(...tops) <= 1,
      svg: Math.round(hero.querySelector(":scope > .main-verse-engagement svg")!.getBoundingClientRect().width), enterOnTop: !!atEnter?.closest(".main-enter-verse-btn") };
  });
  expect(m.right).toBeGreaterThanOrEqual(12); expect(m.right).toBeLessThanOrEqual(14);
  expect(m.top).toBeGreaterThanOrEqual(12); expect(m.top).toBeLessThanOrEqual(14);
  expect(m.oneRow).toBe(true); expect(m.svg).toBe(24); expect(m.enterOnTop).toBe(true);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/item13-hero-${info.project.name}.png` });

  const area = page.locator(".main-verse-hero-like-area");
  await area.dblclick({ position: { x: 170, y: 250 } });
  await expect(pill.getByRole("button", { name: /Unlike Verse, 13 likes/ })).toBeVisible();
  await expect.poll(() => likes).toBe(1);
  await area.dblclick({ position: { x: 120, y: 200 } });
  await page.waitForTimeout(400);
  expect(likes).toBe(1);
  await expect(pill.getByRole("button", { name: /Unlike Verse, 13 likes/ })).toBeVisible();
  await page.getByRole("button", { name: "Enter" }).click();
  await expect(page.locator("[data-entered]")).toHaveText("1");
});

test("item 13: the hero's comments rise as the card's half sheet, and share opens the share sheet", async ({ page }, info) => {
  await page.route("**/rora/main/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/verses/engagement")) return route.fulfill({ json: { items: [{ verseId: 41, stats: { likeCount: 12, commentCount: 0, shareCount: 2, viewerLiked: false }, viewer: { canLike: true, commentAccess: "members" } }] } });
    return route.fulfill({ json: { items: [], comments: [], nextCursor: null } });
  });
  await page.route("**/verses/41/**", (route) => route.fulfill({ json: { items: [], comments: [], nextCursor: null } }));
  await page.goto("/tests/fixtures/imac-2219.html?view=hero");
  const pill = page.locator(".main-hero-box.is-preview-page > .main-verse-engagement");
  await pill.getByRole("button", { name: /open Verse comments/ }).click();
  const sheet = page.locator(".main-comments-sheet");
  await expect(sheet).toBeVisible();
  const height = await sheet.evaluate((node) => Math.round(node.getBoundingClientRect().height));
  expect(height).toBeLessThan(896 * 0.75);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/item13-comments-${info.project.name}.png` });
  await page.keyboard.press("Escape");
  await expect(sheet).toHaveCount(0);
  await pill.getByRole("button", { name: /Share Verse/ }).click();
  await expect(page.locator(".main-share-sheet-overlay")).toBeVisible();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/item13-share-${info.project.name}.png` });
});

for (const who of ["other", "other-fallback", "self", "private", "loading", "failed"] as const) {
  test(`item 16: the connections card, ${who}`, async ({ page }, info) => {
    await page.goto(`/tests/fixtures/imac-2219.html?view=connector&who=${who}`);
    const card = page.locator(".profile-connector-card");
    await expect(card).toBeVisible();
    if (who === "private") {
      await expect(card).toContainText("This person keeps their connections private.");
    } else if (who === "loading") {
      await expect(card).not.toContainText("keeps their connections private");
      await expect(card.locator(".profile-connector-skeleton-list")).toBeVisible();
    } else if (who === "failed") {
      await expect(card).not.toContainText("keeps their connections private");
      await card.getByRole("button", { name: "Retry" }).click();
      await expect.poll(() => page.evaluate(() => (window as any).fixtureRetry || 0)).toBe(1);
    } else {
      const m = await card.evaluate((node) => {
        const row = node.querySelector(".profile-connector-top-row.is-discord")!;
        const thumb = row.querySelector(".profile-connector-thumb, .profile-connector-thumb-fallback")!.getBoundingClientRect();
        const copy = row.querySelector(".profile-connector-top-copy")!.getBoundingClientRect();
        const dot = row.querySelector(".profile-connector-state-dot");
        return { thumb: Math.round(thumb.width), sameRow: copy.top < thumb.bottom && copy.bottom > thumb.top, dot: dot ? getComputedStyle(dot).backgroundColor : null,
          check: !!row.querySelector(".is-connected svg"), text: row.textContent, connections: node.querySelectorAll(".profile-connector-connection-row").length };
      });
      expect(m.thumb).toBe(63); expect(m.sameRow).toBe(true); expect(m.dot).toBe("rgb(62, 207, 110)"); expect(m.check).toBe(false);
      expect(m.text).toContain("Connected"); expect(m.text).toContain("@moon_garden"); expect(m.text).toContain("Member since");
      expect(m.connections).toBe(2);
    }
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/item16-connector-${who}-${info.project.name}.png` });
  });
}
