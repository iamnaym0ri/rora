// parking3 — Mobile logic-parity / bug-bounty pass (Main shell + surfaces).
//
// These are operation/state assertions (NOT screenshots): a visible control is
// tapped, then we assert the resulting route change, real handler/API call,
// overlay open/close, role-gated availability, and absence of overflow. They
// document that mobile reaches the same desktop/tablet operations through
// touch-appropriate UI. Frontend-only; reuses existing helpers/fixtures.

import { expect, test, Page } from "@playwright/test";
import { mockAuthenticatedApi, waitForAppReady } from "./helpers";

const TINY_PNG =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";

async function expectNoHorizontalOverflow(page: Page) {
  const m = await page.evaluate(() => ({
    docClientWidth: document.documentElement.clientWidth,
    docScrollWidth: document.documentElement.scrollWidth,
  }));
  expect(m.docScrollWidth).toBeLessThanOrEqual(m.docClientWidth + 1);
}

async function prepareMain(page: Page, path: string, viewport = { width: 390, height: 844 }) {
  await page.setViewportSize(viewport);
  await mockAuthenticatedApi(page, {
    useDefaultTabletFeed: true,
    useDefaultTabletMessages: true,
    usePinnedWorkbenchFixture: true,
  });
  await page.goto(path);
}

// Outsider profile: distinct userId so isSelf=false, public, no friendship.
async function applyOutsiderProfile(page: Page) {
  await page.route("**/rora/main/profile/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.includes("/profile/resolve/") || path.includes("/profile/public/resolve/")) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ userId: 2050, canonicalUsername: "outsider_user", isPrivate: false }),
      });
    }
    if (path.endsWith("/activity")) {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ items: [] }) });
    }
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        core: { userId: 2050, username: "outsider_user", name: "Outsider User", bio: "Public profile.", profilePicture: TINY_PNG, profileVisibility: "public" },
        banner: { bannerPicture: TINY_PNG, backgroundImage: TINY_PNG },
        presence: { status: "online", lastActiveAt: "2026-05-25T12:00:00.000Z" },
        viewerRelation: "outsider",
        friends: { totalCount: 0, friends: [] },
        publicCounts: { subaccountCount: 0, joinedVerseCount: 0, contentCount: 0 },
        subaccounts: [],
        content: { hasMore: false, nextCursor: null, items: [] },
        savedContent: { hasMore: false, nextCursor: null, items: [] },
        activity: {},
      }),
    });
  });
}

async function applySelfProfile(page: Page) {
  await page.route("**/rora/main/profile/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.includes("/profile/resolve/") || path.includes("/profile/public/resolve/")) {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ userId: 1001, canonicalUsername: "visual_user", isPrivate: false }) });
    }
    if (path.endsWith("/activity")) {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ items: [] }) });
    }
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        core: { userId: 1001, username: "visual_user", name: "Visual User", bio: "Me.", profilePicture: TINY_PNG, profileVisibility: "public" },
        banner: { bannerPicture: TINY_PNG, backgroundImage: TINY_PNG },
        presence: { status: "online", lastActiveAt: "2026-05-25T12:00:00.000Z" },
        viewerRelation: "self",
        friends: { totalCount: 0, friends: [] },
        publicCounts: { subaccountCount: 1, joinedVerseCount: 1, contentCount: 1 },
        subaccounts: [],
        content: { hasMore: false, nextCursor: null, items: [{ id: 9100, postType: "post", text: "My post", createdAt: "2026-05-25T12:00:00.000Z", media: [TINY_PNG], likeCount: 0, commentCount: 0 }] },
        savedContent: { hasMore: false, nextCursor: null, items: [] },
        activity: {},
      }),
    });
  });
}

test.describe("mobile-logic-parity-main", () => {
  test("shell topbar exposes Search/Inbox/Settings (no tweet/post Create) and the dock drives section routing", async ({ page }) => {
    await prepareMain(page, "/main/feed");
    await waitForAppReady(page, ".main-feed-section.is-phone-feed");

    await expect(page.getByRole("button", { name: /Open .*users|Open Search/ })).toBeVisible();
    await expect(page.getByRole("button", { name: "Open inbox" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Open settings" })).toBeVisible();
    // Main has no tweets or posts (owner, 2026-10-05).
    await expect(page.getByRole("button", { name: "Create on Main" })).toHaveCount(0);

    // Dock routing.
    await page.getByRole("button", { name: "Messages" }).click();
    await expect(page).toHaveURL(/\/main\/messages$/);
    await page.getByRole("button", { name: "Overview" }).click();
    await expect(page).toHaveURL(/\/main\/overview$/);
    await page.getByRole("button", { name: "Verse Hub" }).click();
    await expect(page).toHaveURL(/\/main\/verses$/);

    // Inbox opens + closes (mobile sheet closes via its own Close control).
    await page.getByRole("button", { name: "Open inbox" }).click();
    await expect(page.locator("#main-inbox-overlay")).toBeVisible();
    await page.getByRole("button", { name: "Close inbox" }).click();
    await expect(page.locator("#main-inbox-overlay")).toBeHidden();

    // Settings is globally reachable from the topbar.
    await page.getByRole("button", { name: "Open settings" }).click();
    await expect(page).toHaveURL(/\/settings$/);
    await expectNoHorizontalOverflow(page);
  });

  test("feed: like fires the real interaction API, comments composer + actions are reachable", async ({ page }) => {
    await prepareMain(page, "/main/feed");
    await waitForAppReady(page, ".main-feed-section.is-phone-feed");

    const firstCard = page.locator(".main-media-tile").first();
    await expect(firstCard).toBeVisible();

    // Like calls POST /rora/main/feed/posts/:id/interaction (the real handler).
    const likeReq = page.waitForRequest((req) =>
      /\/rora\/main\/feed\/posts\/[^/]+\/interaction$/.test(new URL(req.url()).pathname) && req.method() === "POST",
    );
    await firstCard.getByRole("button", { name: "Like post" }).click();
    await likeReq;

    // Comments open with a usable composer; save / share / enter present.
    await firstCard.getByRole("button", { name: "Open comments" }).click();
    await expect(firstCard.locator(".main-media-comment-composer textarea")).toBeVisible();
    await expect(firstCard.getByRole("button", { name: /Save post|Unsave post/ })).toBeVisible();
    await expect(firstCard.getByRole("button", { name: "Share post" })).toBeVisible();
    await expect(firstCard.getByRole("button", { name: "Enter verse" })).toBeVisible();
    await expectNoHorizontalOverflow(page);
  });

  test("feed: Friends Corner opens as a sheet on phone", async ({ page }) => {
    await prepareMain(page, "/main/feed");
    await waitForAppReady(page, ".main-feed-section.is-phone-feed");
    await page.getByRole("button", { name: "Open Friends Corner" }).click();
    await expect(page.locator(".main-feed-mobile-friends-sheet")).toBeVisible();
    await expectNoHorizontalOverflow(page);
  });

  test("profile (outsider): friend request is reachable and fires the real handler", async ({ page }) => {
    await prepareMain(page, "/main/feed");
    await applyOutsiderProfile(page);
    await page.goto("/profile/outsider_user");
    await waitForAppReady(page, ".main-profile-section.is-phone-profile");

    const requestBtn = page.locator(".main-profile-friend-request-btn").first();
    await expect(requestBtn, "outsider must be able to send a friend request on phone").toBeVisible();

    const reqPromise = page.waitForRequest((req) =>
      new URL(req.url()).pathname.endsWith("/rora/main/notifications") && req.method() === "POST",
    );
    await requestBtn.click();
    await reqPromise;
    await expectNoHorizontalOverflow(page);
  });

  test("profile (self): the More sheet exposes Account settings + Delete posts", async ({ page }) => {
    await prepareMain(page, "/main/feed");
    await applySelfProfile(page);
    await page.goto("/profile/visual_user");
    await waitForAppReady(page, ".main-profile-section.is-phone-profile");

    await expect(page.locator(".main-profile-mobile-action.is-primary")).toBeVisible(); // Edit profile
    await page.getByRole("button", { name: "More profile actions" }).click();
    await expect(page.getByRole("button", { name: "Account settings" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Delete posts" })).toBeVisible();
  });

  test("settings: a privacy control toggles and the pending save/discard flow appears", async ({ page }) => {
    await prepareMain(page, "/settings");
    await waitForAppReady(page, ".main-settings-shell.is-phone-settings");

    const toggle = page.locator(".main-settings-toggle-switch").first();
    await expect(toggle).toBeVisible();
    const minHeight = await toggle.evaluate((n) => n.getBoundingClientRect().height);
    expect(minHeight, "toggle must be touch-sized").toBeGreaterThanOrEqual(20);

    // Toggling a control surfaces the pending save/discard flow on phone.
    await toggle.click();
    const footer = page.locator(".main-settings-footer");
    await expect(footer).toBeVisible();
    await expect(footer.locator(".main-settings-footer-btn.is-primary")).toContainText(/Save/);
    await expect(footer.locator(".main-settings-footer-btn.is-subtle")).toBeVisible(); // Discard
    await expectNoHorizontalOverflow(page);
  });

  test("overview: Verse-origin selection stays in place and exposes subaccount actions", async ({ page }) => {
    await prepareMain(page, "/main/overview");
    await waitForAppReady(page, ".main-overview-section.is-phone-overview");

    // Selecting a Verse-origin card updates the compact subaccount summary;
    // only its explicit Open panel control opens the canonical membership widget.
    await page.locator(".main-overview-mobile-slot-chip").first().click();
    await expect(page.locator('[data-role="verse-membership-preview"]')).toBeVisible();
    await expect(page.locator(".main-overview-mobile-panel")).toHaveCount(0);
    await page.getByRole("button", { name: "Subaccount actions" }).click();

    await expect(page.getByText("Pin subaccount", { exact: false })).toBeVisible();
    await expect(page.getByText("Deactivate", { exact: false })).toBeVisible();
    await expect(page.getByText(/Set as default|Already default/)).toBeVisible();
    await expectNoHorizontalOverflow(page);
  });
});
