import { expect, test, type Page } from "@playwright/test";
import { mockAuthenticatedApi, waitForAppReady } from "./helpers";

const POST_ID = 7201;
const VERSE_ID = 501;
const CAPTION = "Aesthetic post reached from the joined feed";
const MEDIA = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="600" height="700"><rect width="600" height="700" fill="#60234f"/></svg>')}`;

function joinedPacket(verseId: string | number = "aesthetics") {
  return {
    packetId: "joined-aesthetic-7201", packetType: "media", renderVariant: "standard",
    enterVerseUrl: `/verse/aesthetics?focusPostId=${POST_ID}`,
    verse: { verseKey: "aesthetics", verseName: "Aesthetic Verse", verseId: null, isSelfVerse: false, recipeKey: "aesthetics" },
    // Predefined posts use a legacy storage key in this compatibility field.
    // It is not the numeric row ID required by /verses/enter/:verseId.
    nav: { verseKey: "aesthetics", surface: "post_detail", params: { postId: POST_ID, verseId } },
    content: { contentId: POST_ID, contentType: "aesthetics_post", contentKind: "aesthetic_post", authorUsername: "rora" },
    meta: { createdAt: "2026-09-06T00:00:00Z", authorUserId: 1, isSaved: false },
    payload: {
      text: CAPTION, stats: { likeCount: 2, commentCount: 0, shareCount: 0 },
      media: [{ url: MEDIA, type: "image" }],
      mediaPresentation: { contentKind: "image", mediaItems: [{ url: MEDIA, kind: "image", width: 600, height: 700 }] },
      extra: { feedPresentation: { recipeKey: "aesthetics", contentKind: "aesthetic_post", bundleLabel: "Aesthetic posts", itemLabel: "post", layout: "masonry" } },
      actions: [{ key: "enter_verse", endpoint: `/verse/aesthetics?focusPostId=${POST_ID}` }],
    },
  };
}

async function setup(page: Page, verseId: string | number = "aesthetics", unavailable = false) {
  await mockAuthenticatedApi(page, { feedPages: [[joinedPacket(verseId)]], usePinnedWorkbenchFixture: true });
  const entries: string[] = [];
  const details: { verseId: string | null; verseType: string | null; postId: string | null }[] = [];
  let resolves = 0;
  await page.route("**/verses/resolve/*", async route => {
    resolves++;
    await route.fulfill({ json: { verseId: VERSE_ID } });
  });
  await page.route("**/verses/enter/*", async route => {
    const path = new URL(route.request().url()).pathname;
    entries.push(path);
    if (path !== `/verses/enter/${VERSE_ID}`) return route.fulfill({ status: 404, json: { error: "Verse not found" } });
    return route.fallback();
  });
  await page.route("**/verses/feed/item?**", async route => {
    const query = new URL(route.request().url()).searchParams;
    const detail = { verseId: query.get("verseId"), verseType: query.get("verseType"), postId: query.get("postId") };
    details.push(detail);
    if (unavailable || detail.verseId !== String(VERSE_ID) || detail.verseType !== "aesthetics" || detail.postId !== String(POST_ID)) {
      return route.fulfill({ status: 404, json: { error: "Post not found" } });
    }
    return route.fulfill({ json: { post: {
      id: POST_ID, text: CAPTION, text_content: CAPTION, media: [{ url: MEDIA, type: "image" }],
      created_at: "2026-09-06T00:00:00Z", verse_subaccount_id: 9002, user_profile: { id: 1002, username: "rora" },
    }, related: [] } });
  });
  return { entries, details, get resolves() { return resolves; } };
}

for (const width of [390, 1440]) {
  test(`joined Aesthetic post resolves legacy identity and opens at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const calls = await setup(page);
    await page.goto("/main/feed");
    await waitForAppReady(page, ".main-feed-section");
    await page.getByRole("button", { name: "Enter verse", exact: true }).click();
    await expect.poll(() => calls.details.length).toBeGreaterThan(0);
    expect(calls.entries.every(path => path === `/verses/enter/${VERSE_ID}`)).toBe(true);
    expect(calls.resolves).toBeGreaterThan(0);
    expect(calls.details.every(detail => detail.postId === String(POST_ID))).toBe(true);
    const focus = page.locator(width < 600 ? ".av-phone-postFocus" : ".v-postFocus");
    await expect(focus).toBeVisible();
    await expect(focus.locator(width < 600 ? '[data-role="post-focus-caption"]' : '.v-postFocus-text')).toContainText(CAPTION);
    await page.screenshot({ path: `/tmp/rora-joined-aesthetic-${width}.png`, fullPage: true });
    // The transient focus query must not trap browser Back in the post.
    await page.goBack();
    await expect(page).toHaveURL(/\/main\/feed/);
    await expect(page.getByRole("button", { name: "Enter verse", exact: true })).toBeVisible();
    await page.goForward();
    await expect(focus).toBeVisible();
    await expect(focus.locator(width < 600 ? '[data-role="post-focus-caption"]' : '.v-postFocus-text')).toContainText(CAPTION);
  });
}

test("valid numeric entry state remains supported", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const calls = await setup(page, String(VERSE_ID));
  await page.goto("/main/feed");
  await page.getByRole("button", { name: "Enter verse", exact: true }).click();
  await expect.poll(() => calls.details.length).toBeGreaterThan(0);
  expect(calls.entries.every(path => path === `/verses/enter/${VERSE_ID}`)).toBe(true);
  expect(calls.resolves).toBe(0);
});

test("legacy Verse IDs restored from browser history are resolved before entry", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const calls = await setup(page);
  await page.addInitScript(() => {
    window.history.replaceState({ ...window.history.state, usr: { verseId: "aesthetics" } }, "");
  });
  await page.goto(`/verse/aesthetics?focusPostId=${POST_ID}`);
  await expect(page.locator(".v-postFocus-text")).toContainText(CAPTION);
  expect(calls.resolves).toBeGreaterThan(0);
  expect(calls.entries.every(path => path === `/verses/enter/${VERSE_ID}`)).toBe(true);
});

for (const source of ["joined", "direct"]) {
  test(`phone post Back consumes the ${source} link without reopening it`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await setup(page);
    if (source === "joined") {
      await page.goto("/main/feed");
      await page.getByRole("button", { name: "Enter verse", exact: true }).click();
    } else {
      await page.goto(`/verse/aesthetics/feed/item?postId=${POST_ID}`);
    }
    await expect(page.locator('[data-role="post-focus-caption"]')).toContainText(CAPTION);
    await page.locator('[data-role="post-focus-back"]').click();
    await expect(page).toHaveURL(/\/verse\/aesthetics\/feed$/);
    await expect(page.locator('[data-role="phone-post-focus"]')).toHaveCount(0);
    await expect(page.locator('[data-role="phone-feed"]')).toBeVisible();
  });
}

test("direct Aesthetic post links survive reload and retain genuine unavailable errors", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const calls = await setup(page);
  await page.goto(`/verse/aesthetics/feed/item?postId=${POST_ID}`);
  await expect.poll(() => calls.details.length).toBeGreaterThan(0);
  await page.reload();
  await expect(page.getByText(CAPTION, { exact: true }).first()).toBeVisible();
  await page.route("**/verses/feed/item?**", route => route.fulfill({ status: 404, json: { error: "Post not found" } }));
  await page.reload();
  await expect(page.locator('[data-role="post-focus-error"]')).toContainText("Post not found");
  await expect(page.getByText(CAPTION, { exact: true })).toHaveCount(0);
});
