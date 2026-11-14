import { expect, test } from "@playwright/test";

// Release 2.2.18, iMac items 4 and 21 in the browser: a shared post in a chat at 320 and 414px, and the Verse heart.
const SHOTS = process.env.IMAC_2218_SHOTS || "";
const picture = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="800" height="1100"><rect width="100%" height="100%" fill="#d8c4a8"/>' + Array.from({ length: 20 }, (_, i) => `<rect x="${i * 40}" width="20" height="1100" fill="#6a4a3a"/>`).join("") + "</svg>")}`;
const packet = {
  packetId: "p-4870", verse: { verseKey: "aesthetics", verseName: "Aesthetic Verse", slug: "aesthetics" },
  content: { contentId: "4870", contentType: "verse_post", authorUsername: "rora", createdAt: "2026-09-08T19:27:00.000Z" },
  packetType: "post", renderVariant: "media",
  payload: { text: "A warm, inviting room with bohemian decor and sunlight, featuring a guitar and plants, a caption long enough to need more than three lines in a narrow chat bubble on a small phone.",
    stats: { likeCount: 1280, commentCount: 345, shareCount: 12 }, media: [{ url: picture, type: "image" }], mediaPresentation: { contentKind: "image", mediaItems: [{ url: picture, type: "image" }] },
    actions: [{ key: "like", endpoint: "/rora/main/x/like" }, { key: "comment" }, { key: "share" }, { key: "enter_verse", endpoint: "/verse/aesthetics/feed/item?postId=4870" }] },
  enterVerseUrl: "/verse/aesthetics/feed/item?postId=4870", nav: { verseKey: "aesthetics" }, meta: {},
};

test("item 4: a shared post in a chat is seen whole and its like, comment, share and Enter stay on one row down to 320px", async ({ page }, info) => {
  await page.route("**/rora/main/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/shared-post")) return route.fulfill({ json: { access: "member", packet } });
    return route.fulfill({ json: {} });
  });
  for (const width of [320, 414]) {
    await page.setViewportSize({ width, height: 896 });
    await page.goto("/tests/fixtures/imac-2218-cards.html?view=dmpost");
    const card = page.locator(".main-dm-feed-post");
    await expect(card.locator(".main-media-tile-actions")).toBeVisible();
    const m = await card.evaluate((node) => {
      const r = (el: Element) => el.getBoundingClientRect();
      const actions = [...node.querySelectorAll(".main-media-tile-actions button, .main-media-tile-actions .main-media-tile-action")];
      const tops = actions.map((el) => Math.round(r(el).top));
      const img = node.querySelector(".main-media-asset")!;
      return { oneRow: Math.max(...tops) - Math.min(...tops) <= 2, count: actions.length, imageHeight: Math.round(r(img).height), cardHeight: Math.round(r(node).height),
        captionLines: Math.round(r(node.querySelector(".main-media-tile-caption")!).height / parseFloat(getComputedStyle(node.querySelector(".main-media-tile-caption")!).lineHeight)),
        overflow: actions.some((el) => r(el).right > r(node).right + 1) };
    });
    expect(m.oneRow).toBe(true); expect(m.overflow).toBe(false); expect(m.count).toBe(4);
    expect(m.imageHeight).toBeLessThanOrEqual(Math.min(896 * 0.45, 360) + 1);
    expect(m.captionLines).toBeLessThanOrEqual(3);
    expect(m.cardHeight).toBeLessThan(896 - 112 - 100);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/item4-dm-post-${width}-${info.project.name}.png` });
  }
});

test("item 21: the Verse heart fills and counts at once, pops, is never disabled, and returns if the server refuses", async ({ page }, info) => {
  let release: () => void = () => {}; let refuse = false;
  await page.route("**/rora/main/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/verses/engagement")) return route.fulfill({ json: { items: [{ verseId: 41, stats: { likeCount: 12, commentCount: 3, shareCount: 2, viewerLiked: false }, viewer: { canLike: true } }] } });
    if (path.endsWith("/verses/41/like")) {
      if (refuse) return route.fulfill({ status: 429, json: { error: "slow down" } });
      await new Promise<void>((resolve) => { release = resolve; });
      return route.fulfill({ json: { liked: true, likeCount: 13 } });
    }
    return route.fulfill({ json: {} });
  });
  await page.goto("/tests/fixtures/imac-2218-cards.html?view=like");
  const heart = page.getByRole("button", { name: /Like Verse, 12 likes/ });
  await expect(heart).toBeEnabled();
  await heart.click();
  const liked = page.getByRole("button", { name: /Unlike Verse, 13 likes/ });
  await expect(liked).toHaveAttribute("aria-pressed", "true");
  await expect(liked).toBeEnabled();
  await expect(liked.locator("svg.main-verse-like-heart")).toHaveClass(/is-popping/);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/item21-heart-pending-${info.project.name}.png`, clip: { x: 0, y: 0, width: 414, height: 90 } });
  release();
  await expect(liked).toHaveAttribute("aria-pressed", "true");
  refuse = true;
  await liked.click();
  await expect(page.getByRole("button", { name: /Unlike Verse, 13 likes/ })).toHaveAttribute("aria-pressed", "true", { timeout: 5000 });
});
