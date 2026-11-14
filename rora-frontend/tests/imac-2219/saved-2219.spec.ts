import { expect, test } from "@playwright/test";
import { packet } from "../fixtures/imac-2219-data.mjs";

// Release 2.2.19, iMac item 15 in the browser: the Saved row, the post it opens, and the gate that keeps the joined
// feed's and DMs' open view as it was.
const SHOTS = process.env.IMAC_2219_SHOTS || "";
const answer = async (page) => {
  await page.route("**/rora/main/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/feed/posts/4870/packet")) return route.fulfill({ json: { access: "member", packet } });
    return route.fulfill({ json: {} });
  });
};

test("item 15: the Saved row is the picture, author and caption; no stats, Enter or media count", async ({ page }, info) => {
  await answer(page);
  await page.goto("/tests/fixtures/imac-2219.html?view=saved");
  const row = page.locator(".main-profile-saved-strip");
  await expect(row).toBeVisible();
  await expect(row).not.toContainText("media items");
  await expect(row.locator(".main-profile-saved-strip-actions, .main-profile-saved-enter, .main-profile-saved-stat")).toHaveCount(0);
  const m = await row.evaluate((node) => ({
    weight: getComputedStyle(node.querySelector(".main-profile-saved-strip-copy strong")!).fontWeight,
    avatar: Math.round(node.querySelector(".main-profile-saved-author-link > *")!.getBoundingClientRect().width),
    height: Math.round(node.getBoundingClientRect().height),
  }));
  expect(m.weight).toBe("400");
  expect(m.avatar).toBe(34);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/item15-saved-row-${info.project.name}.png` });
});

for (const layout of ["feed", "saved"] as const) {
  test(`item 15 gate: the open view with layout=${layout}`, async ({ page }, info) => {
    await page.goto(`/tests/fixtures/imac-2219.html?view=open&layout=${layout}`);
    const shell = page.locator(".main-feed-post-overlay-shell");
    await expect(shell).toBeVisible();
    const m = await shell.evaluate((node) => {
      const r = (el: Element | null) => el ? el.getBoundingClientRect() : null;
      const frame = r(node.querySelector(".main-feed-post-overlay-frame"))!;
      const indicator = r(node.querySelector(".main-feed-post-overlay-indicator"))!;
      const footer = node.querySelector(".main-feed-reader-overlay-footer");
      const enter = node.querySelector(".main-saved-open-enter");
      const actions = node.querySelector(".main-feed-reader-overlay-footer .main-recipe-card-actions");
      return {
        className: node.className,
        floatingX: !!node.querySelector(".main-feed-post-overlay-close"),
        header: !!node.querySelector(".main-reader-preview-header"),
        headerAboveImage: (r(node.querySelector(".main-reader-preview-header"))?.bottom ?? 1e9) <= frame.top + 1,
        captionAlign: getComputedStyle(node.querySelector(".main-feed-post-overlay-caption")!).textAlign,
        footer: !!footer,
        // From the frame's border box (its 1px edge included).
        indicatorTop: Math.round(indicator.top - frame.top), indicatorRight: Math.round(frame.right - indicator.right),
        indicatorBottom: Math.round(frame.bottom - indicator.bottom),
        enterRightOfStats: enter && actions ? r(enter)!.left >= r(actions)!.right - 1 && Math.abs(r(enter)!.top - r(actions)!.top) < 8 : null,
        enterBox: enter ? [r(enter)!.left, r(enter)!.top] : null, actionsBox: actions ? [r(actions)!.right, r(actions)!.top] : null,
        footerInside: footer ? r(footer)!.bottom <= node.getBoundingClientRect().bottom + 1 && r(footer)!.bottom <= innerHeight : null,
        shellHeight: Math.round(node.getBoundingClientRect().height),
      };
    });
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/item15-open-${layout}-${info.project.name}.png` });
    if (layout === "feed") {
      // Today's view, unchanged: the floating X, no header, the caption centred, no footer, 1/2 bottom right.
      expect(m.floatingX).toBe(true); expect(m.header).toBe(false); expect(m.footer).toBe(false);
      expect(m.captionAlign).toBe("center"); expect(m.indicatorBottom).toBeGreaterThanOrEqual(12); expect(m.indicatorBottom).toBeLessThanOrEqual(13); expect(m.className).not.toContain("is-saved-open");
    } else {
      expect(m.floatingX).toBe(false); expect(m.header).toBe(true); expect(m.headerAboveImage).toBe(true);
      expect(m.captionAlign).toBe("start"); expect(m.footer).toBe(true); expect(m.enterRightOfStats, JSON.stringify([m.enterBox, m.actionsBox])).toBe(true);
      expect(m.footerInside).toBe(true); for (const inset of [m.indicatorTop, m.indicatorRight]) { expect(inset).toBeGreaterThanOrEqual(12); expect(inset).toBeLessThanOrEqual(13); }
      expect(m.shellHeight).toBeLessThanOrEqual(Math.ceil(896 * 0.8));
      await page.getByRole("button", { name: "Close post" }).click();
      await expect.poll(() => page.evaluate(() => (window as any).fixtureClosed || 0)).toBe(1);
    }
  });
}

test("item 15: a saved post opens in the Saved layout and its Enter returns to Saved", async ({ page }, info) => {
  await answer(page);
  await page.goto("/tests/fixtures/imac-2219.html?view=saved");
  await page.locator(".main-profile-saved-strip").click({ position: { x: 200, y: 70 } });
  const shell = page.locator(".main-feed-post-overlay-shell.is-saved-open");
  await expect(shell).toBeVisible();
  await expect(shell.locator(".main-reader-preview-header")).toContainText("Aesthetic Verse");
  await expect(shell.locator(".main-feed-post-overlay-close")).toHaveCount(0);
  await expect(shell.locator(".main-feed-post-overlay-indicator")).toHaveText("1/2");
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/item15-saved-opened-${info.project.name}.png` });
  await shell.locator(".main-saved-open-enter").click();
  const where = page.locator("[data-fixture-location]");
  await expect(where).toContainText("/verse/aesthetics/feed/item?postId=4870");
  await expect(where).toContainText('"profileStream":"saved"');
  await expect(where).toContainText('"path":"/tests/fixtures/imac-2219.html?view=saved"');
});
