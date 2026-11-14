import { expect, test, Page } from "@playwright/test";
import { mockAuthenticatedApi, waitForAppReady } from "../visual/helpers";

// Release 2.2.18, iMac items 5, 6 and 7 on the Main own profile (phone). Mocked API.
// Set IMAC_2218_SHOTS to a folder to keep screenshots.
const SHOTS = process.env.IMAC_2218_SHOTS || "";
const stripes = (w: number, h: number, a: string, b: string) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
<rect width="100%" height="100%" fill="${a}"/>${Array.from({ length: Math.ceil(w / 40) }, (_, i) => `<rect x="${i * 40}" width="20" height="${h}" fill="${b}"/>`).join("")}</svg>`;
const MEDIA: Record<string, string> = { "a.svg": stripes(800, 1000, "#d8c4a8", "#6a4a3a"), "b.svg": stripes(800, 1000, "#2a3a5a", "#c86a7a") };
const media = (name: string) => `http://127.0.0.1:4220/imac-2218-media/${name}`;

const saved = (id: number, postId: number, image: string, stats: Record<string, number>) => ({
  id, contentId: String(postId), contentType: "verse_post", sourceVerseKey: "aesthetics", savedAt: "2026-11-10T10:00:00.000Z",
  titleSnapshot: `Saved post ${id}`, authorUsername: "rora", authorPfp: null,
  navTarget: { verseKey: "aesthetics", params: { slug: "aesthetics", postId: String(postId) } },
  mediaSnapshot: { version: 2, packet: {
    packetId: `p-${postId}`, verse: { verseKey: "aesthetics", verseName: "Aesthetic Verse", slug: "aesthetics" },
    content: { contentId: String(postId), contentType: "verse_post", authorUsername: "rora" },
    packetType: "post", renderVariant: "media",
    payload: { text: `A saved Aesthetic post number ${id}, with a caption long enough to wrap onto two lines.`, stats, media: [{ url: media(image), type: "image" }],
      mediaPresentation: { mediaItems: [{ url: media(image), type: "image" }] } },
    enterVerseUrl: `/verse/aesthetics/feed/item?postId=${postId}`, nav: { verseKey: "aesthetics", params: { slug: "aesthetics", postId: String(postId) } },
    meta: { createdAt: "2026-11-09T10:00:00.000Z" },
  } },
});

function profile({ background = true } = {}) {
  return {
    core: { userId: 1001, username: "visual_user", name: "Visual User", bio: "Glass.", profilePicture: media("b.svg"), profileVisibility: "public" },
    banner: { bannerPicture: null, backgroundImage: background ? media("a.svg") : null },
    presence: { status: "online" }, viewerRelation: "self",
    friends: { totalCount: 0, friends: [] },
    publicCounts: { subaccountCount: 1, joinedVerseCount: 1, contentCount: 0 },
    subaccounts: [], content: { contentModel: "profile_verse_library_v1", items: [], hasMore: false, nextCursor: null },
    savedContent: { items: [saved(1, 4870, "a.svg", { likeCount: 12, commentCount: 3, shareCount: 1 }), saved(2, 4871, "b.svg", { likeCount: 0, commentCount: 0 })], hasMore: false, nextCursor: null },
    activity: {},
  };
}

async function openProfile(page: Page, width: number, options: { background?: boolean; savedReturn?: boolean; discord?: boolean } = {}) {
  await page.setViewportSize({ width, height: 896 });
  if (options.savedReturn) {
    // As the Verse's Back hands this route back (utils/deepLinkReturn.js restoreState) after a saved post's Enter.
    await page.addInitScript(() => {
      if (location.pathname.startsWith("/profile/")) history.replaceState({ usr: { profileStream: "saved", roraDeepLinkRestore: { focusId: null, scrollY: null, createdAt: Date.now() } }, key: "back", idx: 0 }, "", location.href);
    });
  }
  await mockAuthenticatedApi(page);
  await page.route("**/imac-2218-media/**", (route) => route.fulfill({ status: 200, contentType: "image/svg+xml", body: MEDIA[new URL(route.request().url()).pathname.split("/").pop() || ""] || "" }));
  await page.route("**/rora/main/profile/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (body: unknown) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
    if (path.includes("/resolve/")) return json({ userId: 1001, canonicalUsername: "visual_user", isPrivate: false });
    if (path.endsWith("/activity")) return json({ items: [] });
    return json(profile({ background: options.background !== false }));
  });
  await page.route("**/rora/main/connectors**", (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (body: unknown) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
    if (path.endsWith("/catalog")) return json({ catalog: [] });
    if (path.endsWith("/activity")) return json({ activity: [] });
    return json(options.discord ? { connectors: [{ connectorKey: "discord", connectorType: "social", status: "linked" }], cards: [{ connectorKey: "discord",
      identity: { displayName: "Night Owl", username: "night.owl", avatar: null, accountCreatedAt: "2016-03-02T00:00:00.000Z" }, connections: [] }] } : { connectors: [], cards: [] });
  });
  await page.route("**/rora/main/held-text**", (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, items: [], nextCursor: null }) }));
  await page.goto("/profile/visual_user");
  await waitForAppReady(page, ".main-profile-section.is-phone-profile");
}

test("item 5: Back from a saved post's Verse reopens Saved, and each saved post has its counts and Enter on one row", async ({ page }, info) => {
  for (const width of [414, 320]) {
    await openProfile(page, width, { savedReturn: true });
    await expect(page.locator(".main-profile-tabs button").nth(1)).toHaveClass(/is-active/);
    const strip = page.locator(".main-profile-saved-strip").first();
    await expect(strip.locator(".main-profile-saved-stat")).toHaveText(["12", "3", "1"]);
    const row = await strip.evaluate((node) => {
      const box = (el: Element | null) => el?.getBoundingClientRect();
      const stats = [...node.querySelectorAll(".main-profile-saved-stat")].map((el) => box(el)!);
      const enter = box(node.querySelector(".main-profile-saved-enter"))!;
      const strip = node.getBoundingClientRect(); const title = box(node.querySelector(".main-profile-saved-strip-copy"))!;
      const time = box(node.querySelector(".main-profile-saved-strip-head time"))!; const menu = box(node.closest("[data-saved-tile]")!.querySelector(".main-post-more-btn"))!;
      return { oneRow: stats.every((s) => Math.abs(s.top - enter.top) < 4), inside: enter.right <= strip.right && enter.bottom <= strip.bottom, titleAbove: title.bottom <= Math.min(...stats.map((s) => s.top)) + 1, timeClear: time.right <= menu.left };
    });
    expect(row).toEqual({ oneRow: true, inside: true, titleAbove: true, timeClear: true });
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/item5-saved-${width}-${info.project.name}.png` });
  }
  const enter = page.locator(".main-profile-saved-enter").first();
  await enter.click();
  await expect(page).toHaveURL(/\/verse\/aesthetics\/feed\/item\?postId=4870$/);
});

test("item 6: Share, the ellipsis and the selected tab are glass (faint light fill), never dark, also over plain black", async ({ page }) => {
  for (const background of [true, false]) {
    await openProfile(page, 414, { background });
    const fills = await page.evaluate(() => {
      const bg = (sel: string) => getComputedStyle(document.querySelector(sel)!).backgroundColor;
      return { share: bg(".main-profile-section .main-profile-mobile-action:not(.is-primary)"), header: bg(".main-mobile-topbar .main-mobile-icon-btn"), tab: bg(".main-profile-tabs button.is-active") };
    });
    // --rora-ink-a045 (the browser rounds the alpha to 0.043 or 0.045).
    for (const fill of Object.values(fills)) expect(fill).toMatch(/^rgba\(255, 255, 255, 0\.04[0-9]*\)$/);
  }
});

test("item 7: timeline rows are inset on every side; the Discord card is one row with the status on the far right", async ({ page }, info) => {
  await openProfile(page, 414, { discord: true });
  await page.getByRole("tab", { name: "Connections" }).click();
  const card = page.locator(".profile-connector-top-row.is-discord");
  await expect(card).toBeVisible();
  const layout = await card.evaluate((node) => {
    const r = (el: Element | null) => el!.getBoundingClientRect();
    const row = r(node), thumb = r(node.querySelector(".profile-connector-thumb, .profile-connector-thumb-fallback")), name = r(node.querySelector(".profile-connector-top-copy strong")),
      user = r(node.querySelector(".profile-connector-top-copy p")), pill = r(node.querySelector(".profile-connector-state-pill"));
    return { thumbRound: getComputedStyle(node.querySelector(".profile-connector-thumb, .profile-connector-thumb-fallback")!).borderRadius, nameOverUser: name.bottom <= user.top + 1,
      pillRight: Math.round(row.right - pill.right) <= 12, pillAfterCopy: pill.left >= Math.max(name.right, user.right) - 1, thumbLeft: thumb.left - row.left <= 12, pillText: node.querySelector(".profile-connector-state-pill")!.textContent };
  });
  expect(layout).toEqual({ thumbRound: "50%", nameOverUser: true, pillRight: true, pillAfterCopy: true, thumbLeft: true, pillText: "Connected" });
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/item7-discord-${info.project.name}.png` });
});
