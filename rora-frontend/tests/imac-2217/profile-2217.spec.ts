import { expect, test, Page } from "@playwright/test";
import { mockAuthenticatedApi, waitForAppReady } from "../visual/helpers";

// Release 2.2.17, iMac item 21: the Main own profile on a phone. Mocked API; striped pictures so the glass shows.
// Set IMAC_2217_SHOTS to a folder to keep screenshots.

const VIEWPORTS = [
  { name: "iphone11", width: 414, height: 896 },
  { name: "a16", width: 412, height: 915 },
];

const stripes = (w: number, h: number, a: string, b: string, c: string) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
<rect width="100%" height="100%" fill="${a}"/>${Array.from({ length: Math.ceil(w / 40) }, (_, i) => `<rect x="${i * 40}" width="20" height="${h}" fill="${b}"/>`).join("")}
${Array.from({ length: Math.ceil(h / 60) }, (_, i) => `<rect y="${i * 60}" width="${w}" height="12" fill="${c}"/>`).join("")}</svg>`;
const MEDIA: Record<string, string> = {
  "bg.svg": stripes(828, 1792, "#ebe1d2", "#c8788c", "#5a6ea0"),
  "banner.svg": stripes(828, 400, "#283c5a", "#dcc878", "#a03c50"),
  "pfp-old.svg": stripes(256, 256, "#78b4c8", "#1e1e1e", "#fafafa"),
  "pfp-new.svg": stripes(256, 256, "#e65a8c", "#faf0c8", "#14143c"),
};
const media = (name: string) => `http://127.0.0.1:4219/imac-2217-media/${name}`;

function profile(pfp: string, pendingMedia?: Record<string, unknown>) {
  return {
    core: { userId: 1001, username: "visual_user", name: "Visual User", bio: "Black + glass.", profilePicture: pfp, profileVisibility: "public" },
    banner: { bannerPicture: media("banner.svg"), backgroundImage: media("bg.svg") },
    presence: { status: "online" },
    viewerRelation: "self",
    friends: { totalCount: 0, friends: [] },
    publicCounts: { subaccountCount: 1, joinedVerseCount: 1, contentCount: 0 },
    subaccounts: [],
    content: { items: [], hasMore: false, nextCursor: null },
    savedContent: { items: [], hasMore: false, nextCursor: null },
    activity: {},
    ...(pendingMedia ? { pendingMedia } : {}),
  };
}

async function openOwnProfile(page: Page, viewport: { width: number; height: number }, state: { pfp: string; pending: boolean; reads: number }) {
  await page.setViewportSize(viewport);
  await mockAuthenticatedApi(page);
  await page.route("**/imac-2217-media/**", (route) => {
    const name = new URL(route.request().url()).pathname.split("/").pop() || "";
    return route.fulfill({ status: 200, contentType: "image/svg+xml", body: MEDIA[name] || "" });
  });
  await page.route("**/rora/main/profile/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (body: unknown) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
    if (path.includes("/resolve/")) return json({ userId: 1001, canonicalUsername: "visual_user", isPrivate: false });
    if (path.endsWith("/activity")) return json({ items: [] });
    state.reads++;
    return json(profile(state.pfp, state.pending ? { pfp: { admission: { state: "checking", since: null }, review: { stage: "automated" } } } : undefined));
  });
  // Nothing waiting for review (held-text contract: ok, items, nextCursor).
  await page.route("**/rora/main/held-text**", (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, items: [], nextCursor: null }) }));
  await page.goto("/profile/visual_user");
  await waitForAppReady(page, ".main-profile-section.is-phone-profile");
}

for (const viewport of VIEWPORTS) {
  test(`own profile glass, sizes and switcher (${viewport.name})`, async ({ page }, info) => {
    await openOwnProfile(page, viewport, { pfp: media("pfp-old.svg"), pending: false, reads: 0 });
    const style = (selector: string, props: string[]) => page.locator(selector).first().evaluate((el, names) => {
      const s = getComputedStyle(el);
      return Object.fromEntries(names.map((n) => [n, s.getPropertyValue(n) || (s as unknown as Record<string, string>)[n]]));
    }, props);
    const blur = /blur\(5px\)/;
    // Top bar: almost no darkness, no gradient, the profile glass.
    const bar = await style(".main-mobile-topbar", ["background-color", "background-image", "backdrop-filter", "-webkit-backdrop-filter"]);
    expect(bar["background-image"]).toBe("none");
    expect(bar["background-color"]).toBe("rgba(0, 0, 0, 0.08)");
    expect(`${bar["backdrop-filter"]} ${bar["-webkit-backdrop-filter"]}`).toMatch(blur);
    // Its buttons, Share and the ellipsis: no fill, the same glass.
    for (const selector of [".main-mobile-topbar .main-mobile-icon-btn", ".main-profile-mobile-action:not(.is-primary)", ".main-profile-mobile-action.is-more"]) {
      const s = await style(selector, ["background-color", "backdrop-filter", "-webkit-backdrop-filter"]);
      expect(s["background-color"], selector).toBe("rgba(0, 0, 0, 0)");
      expect(`${s["backdrop-filter"]} ${s["-webkit-backdrop-filter"]}`, selector).toMatch(blur);
    }
    // Stats island: rounder, the same glass.
    const counts = await style(".main-profile-count-row", ["border-top-left-radius", "backdrop-filter", "-webkit-backdrop-filter"]);
    expect(counts["border-top-left-radius"]).toBe("22px");
    expect(`${counts["backdrop-filter"]} ${counts["-webkit-backdrop-filter"]}`).toMatch(blur);
    // Verse posts / Saved: clear glass; the selection is a border highlight with the slightest darkness.
    const tabs = await style(".main-profile-tabs", ["background-color", "box-shadow", "backdrop-filter", "-webkit-backdrop-filter"]);
    expect(tabs["background-color"]).toBe("rgba(0, 0, 0, 0)");
    expect(tabs["box-shadow"]).toBe("none");
    expect(`${tabs["backdrop-filter"]} ${tabs["-webkit-backdrop-filter"]}`).toMatch(blur);
    const active = await style(".main-profile-tabs button.is-active", ["background-color", "border-top-color"]);
    expect(active["background-color"]).toBe("rgba(0, 0, 0, 0.12)");
    expect(active["border-top-color"]).toBe("rgba(255, 255, 255, 0.45)");
    // The connector uses the same reduced blur.
    const deck = await style(".profile-activity-deck", ["backdrop-filter", "-webkit-backdrop-filter"]);
    expect(`${deck["backdrop-filter"]} ${deck["-webkit-backdrop-filter"]}`).toMatch(blur);
    // Picture slightly larger, name slightly smaller.
    const avatar = await page.locator(".main-profile-main-avatar-wrap").first().boundingBox();
    expect(Math.round(avatar?.width || 0)).toBe(96);
    const nameSize = await page.locator(".main-profile-display-name").first().evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
    expect(nameSize).toBeLessThanOrEqual(27);
    expect(nameSize).toBeGreaterThanOrEqual(22);
    // Optical centre of the identity row: the name block starts at the picture's top edge band.
    const dir = process.env.IMAC_2217_SHOTS;
    if (dir) await page.screenshot({ path: `${dir}/${info.project.name}-item21-profile-top-${viewport.name}.png` });
    await page.locator(".main-profile-section").evaluate((el) => { el.scrollTop = el.scrollHeight; });
    await page.waitForTimeout(300);
    if (dir) await page.screenshot({ path: `${dir}/${info.project.name}-item21-profile-scrolled-${viewport.name}.png` });
  });
}

test("after a save, a picture published by the media worker swaps in by itself", async ({ page }) => {
  const state = { pfp: media("pfp-old.svg"), pending: false, reads: 0 };
  await openOwnProfile(page, { width: 414, height: 896 }, state);
  const pfp = page.locator(".main-profile-header img.main-profile-pfp, .main-profile-main-avatar-wrap img").first();
  await expect(pfp).toHaveAttribute("src", /pfp-old/);
  await page.route("**/rora/main/updateProfile", (route) => {
    state.pending = true;
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({
      message: "ok", succesful: true, pendingMedia: { pfp: { admission: { state: "checking", since: null }, review: { stage: "automated" } } },
    }) });
  });
  await page.locator(".main-profile-mobile-action.is-primary").click();
  await page.locator("input[type=file]").first().setInputFiles({ name: "new.png", mimeType: "image/png", buffer: Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64") });
  const posted = page.waitForResponse("**/rora/main/updateProfile");
  await page.getByRole("button", { name: "Save changes" }).click();
  await posted;
  const readsAfterSave = state.reads;
  // Still checking: the old picture stays and the page keeps asking.
  await expect.poll(() => state.reads, { timeout: 8000 }).toBeGreaterThan(readsAfterSave + 1);
  await expect(pfp).toHaveAttribute("src", /pfp-old/);
  // The worker publishes: the next read has the new picture and no pending slot.
  const blanks: string[] = [];
  await page.evaluate(() => {
    const w = window as unknown as { __pfpSrcs: string[] };
    w.__pfpSrcs = [];
    const tick = () => {
      const img = document.querySelector<HTMLImageElement>(".main-profile-main-avatar-wrap img");
      w.__pfpSrcs.push(img?.getAttribute("src") || "");
      if (w.__pfpSrcs.length < 900) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  state.pfp = media("pfp-new.svg");
  state.pending = false;
  await expect(pfp).toHaveAttribute("src", /pfp-new/, { timeout: 10_000 });
  const srcs = await page.evaluate(() => (window as unknown as { __pfpSrcs: string[] }).__pfpSrcs);
  for (const src of srcs) if (!src) blanks.push(src);
  expect(blanks, "the picture never goes blank on the way").toEqual([]);
  // The watch stops once nothing is checking.
  const settled = state.reads;
  await page.waitForTimeout(6000);
  expect(state.reads).toBe(settled);
});
