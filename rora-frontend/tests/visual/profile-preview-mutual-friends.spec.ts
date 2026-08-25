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

function profilePayload({ self = false } = {}) {
  const items = self ? verseItems() : [];
  return {
    core: {
      userId: self ? 1001 : 2050,
      username: self ? "visual_user" : "profile_owner",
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

async function mockProfile(page: Page, { self = false } = {}) {
  const username = self ? "visual_user" : "profile_owner";
  const userId = self ? 1001 : 2050;
  await page.route("**/rora/main/profile/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.includes("/profile/resolve/")) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ userId, canonicalUsername: username, isPrivate: false }),
      });
    }
    if (path.endsWith("/activity")) {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ items: [] }) });
    }
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(profilePayload({ self })),
    });
  });
}

async function prepareProfile(page: Page, viewport: { width: number; height: number }, { self = false } = {}) {
  await page.setViewportSize(viewport);
  await mockAuthenticatedApi(page);
  await mockProfile(page, { self });
  await page.goto(`/profile/${self ? "visual_user" : "profile_owner"}`);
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
