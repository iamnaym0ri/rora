import { expect, test, type Page } from "@playwright/test";
import { mockAuthenticatedApi, waitForAppReady } from "./helpers";

const MUTUAL_FRIEND = {
  userId: 3001,
  username: "mutual_one",
  displayName: "Mutual One",
  profilePicture: "",
  presenceStatus: "offline",
};

function verseItems(count = 8) {
  return Array.from({ length: count }, (_, index) => ({
    id: 2100 + index,
    verseId: 2100 + index,
    slug: `profile-return-${index}`,
    name: `Profile Return ${index}`,
    description: "A Verse used to verify profile preview return behavior.",
    templateKey: "reader",
    recipeKey: "reader",
    visibility: "public",
    createdAt: `2026-08-${String(20 - index).padStart(2, "0")}T12:00:00.000Z`,
    publication: { audience: "public", followsVerseVisibility: true, status: "published" },
    heroImageUrl: "",
    backgroundImageUrl: "",
    stats: { likeCount: index, commentCount: 0, shareCount: 0, memberCount: 1, viewerLiked: false },
    commentPreview: [],
  }));
}

function profilePayload({ self = false, emptyMutual = false, username = "", contentItems = null } = {}) {
  const items = self ? (Array.isArray(contentItems) ? contentItems : verseItems()) : [];
  const resolvedUsername = username || (self ? "visual_user" : "profile_owner");
  return {
    core: {
      userId: self ? 1001 : 2050,
      username: resolvedUsername,
      name: self ? "Visual User" : "Profile Owner",
      bio: "Profile privacy and return-state fixture.",
      profilePicture: "",
      profileVisibility: "public",
    },
    banner: { bannerPicture: "", backgroundImage: "" },
    presence: { status: "offline", lastActiveAt: null },
    viewerRelation: self ? "self" : "outsider",
    friends: self
      ? { totalCount: 0, friends: [] }
      : emptyMutual
        ? { totalCount: 0, friends: [] }
        : { totalCount: 1, friends: [MUTUAL_FRIEND] },
    publicCounts: { subaccountCount: 0, joinedVerseCount: 0, contentCount: items.length },
    subaccounts: [],
    content: {
      mode: "content",
      contentModel: "profile_verse_library_v1",
      items,
      hasMore: false,
      nextCursor: null,
    },
    savedContent: { mode: "saved", items: [], hasMore: false, nextCursor: null },
    activity: {},
  };
}

async function mockProfile(page: Page, { self = false, emptyMutual = false, username = "", contentItems = null } = {}) {
  const resolvedUsername = username || (self ? "visual_user" : "profile_owner");
  const userId = self ? 1001 : 2050;
  await page.route("**/rora/main/profile/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.includes("/profile/resolve/")) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ userId, canonicalUsername: resolvedUsername, isPrivate: false }),
      });
    }
    if (path.endsWith("/activity")) {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ items: [] }) });
    }
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(profilePayload({ self, emptyMutual, username: resolvedUsername, contentItems })),
    });
  });
}

async function prepareProfile(
  page: Page,
  viewport: { width: number; height: number },
  { self = false, emptyMutual = false, username = "", contentItems = null } = {},
) {
  const resolvedUsername = username || (self ? "visual_user" : "profile_owner");
  await page.setViewportSize(viewport);
  await mockAuthenticatedApi(page);
  await mockProfile(page, { self, emptyMutual, username: resolvedUsername, contentItems });
  await page.goto(`/profile/${resolvedUsername}`);
  await waitForAppReady(page, ".main-profile-section");
}

test.describe("profile preview return and mutual-friend privacy", () => {
  test("Verse card hover is inert while controls respond and preview returns to the same card", async ({ page }) => {
    await prepareProfile(page, { width: 1440, height: 900 }, { self: true });

    const card = page.locator(".main-profile-verse-card").nth(5);
    await expect(card).toBeVisible();
    await card.evaluate((node) => node.scrollIntoView({ block: "center", behavior: "auto" }));

    const inertBefore = await card.evaluate((node) => ({
      borderColor: getComputedStyle(node).borderColor,
      boxShadow: getComputedStyle(node).boxShadow,
      imageTransform: getComputedStyle(node.querySelector(".main-profile-verse-hero > img") || node).transform,
    }));
    await card.hover({ position: { x: 12, y: 140 } });
    await page.waitForTimeout(250);
    const inertAfter = await card.evaluate((node) => ({
      borderColor: getComputedStyle(node).borderColor,
      boxShadow: getComputedStyle(node).boxShadow,
      imageTransform: getComputedStyle(node.querySelector(".main-profile-verse-hero > img") || node).transform,
    }));
    expect(inertAfter).toEqual(inertBefore);

    const likeButton = card.getByRole("button", { name: "Like Verse" });
    await likeButton.hover();
    await expect.poll(() => likeButton.locator("svg").evaluate((node) => getComputedStyle(node).transform)).not.toBe("none");

    const preview = card.getByRole("button", { name: /Preview Verse/ });
    const previewBefore = await preview.evaluate((node) => getComputedStyle(node).transform);
    await preview.hover();
    await expect.poll(() => preview.evaluate((node) => getComputedStyle(node).transform)).not.toBe(previewBefore);

    const origin = await card.evaluate((node) => {
      const scroller = node.closest(".main-profile-content-panel") as HTMLElement | null;
      return {
        verseId: node.getAttribute("data-profile-verse-id"),
        scrollTop: scroller?.scrollTop || 0,
        offset: scroller ? node.getBoundingClientRect().top - scroller.getBoundingClientRect().top : 0,
      };
    });
    await preview.click();
    await expect(page).toHaveURL(/\/main\/profile-return-5\/preview\/?$/);
    await page.getByRole("button", { name: "Exit Preview" }).click();
    await expect(page).toHaveURL(/\/profile\/visual_user$/);

    const returned = page.locator(`[data-profile-verse-id="${origin.verseId}"]`);
    await expect(returned).toBeVisible();
    await expect.poll(async () => returned.evaluate((node) => {
      const scroller = node.closest(".main-profile-content-panel") as HTMLElement | null;
      return scroller ? Math.round(node.getBoundingClientRect().top - scroller.getBoundingClientRect().top) : 0;
    })).toBe(Math.round(origin.offset));
    const returnedScroll = await returned.evaluate((node) => (node.closest(".main-profile-content-panel") as HTMLElement | null)?.scrollTop || 0);
    expect(Math.abs(returnedScroll - origin.scrollTop)).toBeLessThanOrEqual(3);
  });

  test("profile back restores the exact prior Main location and uses the profile arrow", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await mockAuthenticatedApi(page, { useDefaultTabletMessages: true });
    await mockProfile(page, { username: "leahspikes" });
    await page.goto("/main/overview?returnMarker=orbit#activity");
    await waitForAppReady(page, ".main-overview-section");

    await page.getByPlaceholder("Search users").fill("leah");
    const result = page.locator(".main-user-search-dropdown .main-search-user-row", { hasText: "@leahspikes" });
    await expect(result).toBeVisible();
    await result.click();

    await expect(page).toHaveURL(/\/profile\/leahspikes$/);
    const back = page.getByRole("button", { name: "Back from profile" });
    await expect(back.locator(".lucide-arrow-left")).toHaveCount(1);
    await expect(back.locator(".lucide-chevron-left")).toHaveCount(0);
    await back.click();

    await expect(page).toHaveURL(/\/main\/overview\?returnMarker=orbit#activity$/);
  });

  test("collapsed mutual-friends empty state stays centered inside the rail", async ({ page }) => {
    await prepareProfile(page, { width: 1440, height: 900 }, { emptyMutual: true });

    // The desktop friends rail starts collapsed; assert that state explicitly
    // so this check follows the same path as the reported narrow layout.
    await expect(page.getByRole("button", { name: "Expand friends list" })).toBeVisible();
    const panel = page.locator(".main-profile-friends-panel.is-collapsed");
    const emptyState = panel.getByText("No mutual friends yet.", { exact: true });
    await expect(emptyState).toBeVisible();

    const measurements = await emptyState.evaluate((node) => {
      const panelNode = node.closest(".main-profile-friends-panel");
      const stateRect = node.getBoundingClientRect();
      const panelRect = panelNode?.getBoundingClientRect();
      return {
        fontSize: Number.parseFloat(getComputedStyle(node).fontSize),
        stateTop: stateRect.top,
        stateBottom: stateRect.bottom,
        stateCenter: stateRect.top + (stateRect.height / 2),
        panelTop: panelRect?.top || 0,
        panelBottom: panelRect?.bottom || 0,
        panelCenter: panelRect ? panelRect.top + (panelRect.height / 2) : 0,
      };
    });
    expect(measurements.fontSize).toBeLessThanOrEqual(10);
    expect(measurements.stateTop).toBeGreaterThanOrEqual(measurements.panelTop);
    expect(measurements.stateBottom).toBeLessThanOrEqual(measurements.panelBottom);
    expect(Math.abs(measurements.stateCenter - measurements.panelCenter)).toBeLessThanOrEqual(24);
  });

  test("Verse creation age stays inline before four weeks and exact dates cluster afterward", async ({ page }) => {
    const now = new Date();
    const oldDay = new Date(now.getTime() - (40 * 24 * 60 * 60 * 1000));
    oldDay.setHours(20, 0, 0, 0);
    const oldDayMorning = new Date(oldDay);
    oldDayMorning.setHours(9, 0, 0, 0);
    const priorDay = new Date(oldDay);
    priorDay.setDate(priorDay.getDate() - 1);
    const items = verseItems(5).map((item, index) => ({
      ...item,
      createdAt: [
        new Date(now.getTime() - (22 * 60 * 60 * 1000)).toISOString(),
        new Date(now.getTime() - (8 * 24 * 60 * 60 * 1000)).toISOString(),
        oldDay.toISOString(),
        oldDayMorning.toISOString(),
        priorDay.toISOString(),
      ][index],
    }));

    await prepareProfile(page, { width: 1440, height: 900 }, { self: true, contentItems: items });

    await expect(page.locator('[data-profile-verse-id="2100"] time')).toHaveText("22h");
    await expect(page.locator('[data-profile-verse-id="2101"] time')).toHaveText("1 week ago");
    await expect(page.getByRole("separator", { name: "1 week ago" })).toHaveCount(0);

    const separators = page.locator(".main-profile-verse-date-cluster");
    await expect(separators).toHaveCount(2);
    await expect(separators.nth(0)).toHaveText(oldDay.toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
    }));
    await expect(separators.nth(1)).toHaveText(priorDay.toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
    }));
  });

});

test.describe("profile mutual-friend privacy on touch layouts", () => {
  test.use({ hasTouch: true, isMobile: true });

  test("tablet renders the projected mutual-friends list in the existing drawer", async ({ page }) => {
    await prepareProfile(page, { width: 1024, height: 900 });
    await page.locator(".main-profile-tablet-fab").click();
    await expect(page.getByRole("heading", { name: "Mutual Friends" })).toBeVisible();
    await expect(page.getByText("Mutual One", { exact: true })).toBeVisible();
    await expect(page.getByText("Friends List", { exact: true })).toHaveCount(0);
  });

  test("phone renders the projected mutual-friends list in the existing sheet", async ({ page }) => {
    await prepareProfile(page, { width: 390, height: 844 });
    await page.locator(".main-profile-mobile-action.is-more").click();
    await page.getByRole("button", { name: /Mutual friends/i }).click();
    await expect(page.getByRole("heading", { name: "Mutual Friends" })).toBeVisible();
    await expect(page.getByText("Mutual One", { exact: true })).toBeVisible();
    await expect(page.getByText("Friends List", { exact: true })).toHaveCount(0);
  });
});
