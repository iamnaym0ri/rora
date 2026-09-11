import { expect, test, Page } from "@playwright/test";
import { mockAuthenticatedApi, waitForAppReady } from "./helpers";

const TINY_PNG =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";

async function expectNoHorizontalOverflow(page: Page) {
  const metrics = await page.evaluate(() => ({
    docClientWidth: document.documentElement.clientWidth,
    docScrollWidth: document.documentElement.scrollWidth,
  }));
  expect(metrics.docScrollWidth).toBeLessThanOrEqual(metrics.docClientWidth + 1);
}

async function expectFontAtLeast16(page: Page, selector: string) {
  const fontSize = await page.locator(selector).first().evaluate((node) => {
    return Number.parseFloat(window.getComputedStyle(node).fontSize || "0");
  });
  expect(fontSize).toBeGreaterThanOrEqual(16);
}

async function prepareMainRoute(page: Page, path: string) {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockAuthenticatedApi(page, {
    useDefaultTabletFeed: true,
    useDefaultTabletMessages: true,
    usePinnedWorkbenchFixture: true,
  });
  await page.goto(path);
}

async function applyProfileFixture(page: Page) {
  await page.route("**/rora/main/profile/**", async (route) => {
    const path = new URL(route.request().url()).pathname;

    if (path.includes("/profile/resolve/") || path.includes("/profile/public/resolve/")) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          userId: 1001,
          canonicalUsername: "visual_user",
          isPrivate: false,
        }),
      });
    }

    if (path.endsWith("/activity")) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ items: [] }),
      });
    }

    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        core: {
          userId: 1001,
          username: "visual_user",
          name: "Visual User",
          bio: "Mobile refinement profile.",
          profilePicture: TINY_PNG,
          profileVisibility: "public",
        },
        banner: { bannerPicture: TINY_PNG, backgroundImage: TINY_PNG },
        presence: { status: "online", lastActiveAt: "2026-05-25T12:00:00.000Z" },
        viewerRelation: "self",
        friends: { totalCount: 0, friends: [] },
        publicCounts: { subaccountCount: 1, joinedVerseCount: 1, contentCount: 1 },
        subaccounts: [],
        content: {
          hasMore: false,
          nextCursor: null,
          items: [
            {
              id: 91001,
              postType: "post",
              text: "Profile post expansion target",
              createdAt: "2026-05-25T12:00:00.000Z",
              media: [TINY_PNG],
              likeCount: 1,
              commentCount: 0,
            },
          ],
        },
        savedContent: { hasMore: false, nextCursor: null, items: [] },
        activity: {},
      }),
    });
  });
}

async function prepareLoggedOutAuth(page: Page) {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route("**/rora/main/**", async (route) => {
    const path = new URL(route.request().url()).pathname;

    if (path.endsWith("/rora/main/me")) {
      return route.fulfill({
        status: 401,
        contentType: "application/json",
        body: JSON.stringify({ error: "not_authenticated" }),
      });
    }

    if (path.endsWith("/rora/main/auth/signup/mode")) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ mode: "public", waitlistUrl: "" }),
      });
    }

    if (path.endsWith("/rora/main/csrf")) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ token: "visual-csrf-token" }),
      });
    }

    if (path.endsWith("/rora/main/legal/consent-status")) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ acceptedAll: true }),
      });
    }

    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({}),
    });
  });
}

test.describe("mobile-stability-refinement", () => {
  test("main topbar search opens from the top and settings is reachable", async ({ page }) => {
    await prepareMainRoute(page, "/main/feed");
    await waitForAppReady(page, ".main-feed-section.is-phone-feed");

    const root = page.locator(".main-shell-root");
    await expect(root).toHaveAttribute("data-main-phone", "true");
    const topbarHeight = await root.evaluate((node) => {
      return Number.parseFloat(window.getComputedStyle(node).getPropertyValue("--mobile-topbar-height"));
    });
    expect(topbarHeight).toBeLessThanOrEqual(50);

    const wordmarkFamily = await page.locator(".main-mobile-title-copy p").evaluate((node) => {
      return window.getComputedStyle(node).fontFamily;
    });
    expect(wordmarkFamily.toLowerCase()).toContain("pacifico");

    await expect(page.getByRole("button", { name: "Open menu" })).toBeVisible();
    await page.getByRole("button", { name: "Open Search users" }).click();
    const sheet = page.locator(".main-mobile-sheet.is-top");
    await expect(sheet).toBeVisible();
    await expect(page.locator(".main-mobile-search-form input")).toBeFocused();
    await expectFontAtLeast16(page, ".main-mobile-search-form input");

    const sheetTop = await sheet.evaluate((node) => node.getBoundingClientRect().top);
    expect(sheetTop).toBeLessThanOrEqual(2);
    await expectNoHorizontalOverflow(page);

    await page.getByRole("button", { name: "Close", exact: true }).click();
    await page.getByRole("button", { name: "Open menu" }).click();
    await page.getByRole("button", { name: "Settings" }).click();
    await expect(page).toHaveURL(/\/settings$/);
    await waitForAppReady(page, ".main-settings-shell.is-phone-settings");
  });

  test("feed fills the phone stage and keeps its own vertical scroll", async ({ page }) => {
    await prepareMainRoute(page, "/main/feed");
    await waitForAppReady(page, ".main-feed-section.is-phone-feed");

    const metrics = await page.evaluate(() => {
      const stage = document.querySelector(".main-shell-stage") as HTMLElement | null;
      const feed = document.querySelector(".main-feed-section.is-phone-feed") as HTMLElement | null;
      const list = document.querySelector(".main-packet-list") as HTMLElement | null;
      const stageStyle = stage ? window.getComputedStyle(stage) : null;
      const stagePaddingY = stageStyle
        ? Number.parseFloat(stageStyle.paddingTop || "0") + Number.parseFloat(stageStyle.paddingBottom || "0")
        : 0;
      return {
        feedHeight: feed?.getBoundingClientRect().height || 0,
        listCanScroll: !!list && list.scrollHeight > list.clientHeight,
        listOverflowY: list ? window.getComputedStyle(list).overflowY : "",
        stageContentHeight: Math.max(0, (stage?.getBoundingClientRect().height || 0) - stagePaddingY),
      };
    });

    expect(metrics.feedHeight).toBeGreaterThan(metrics.stageContentHeight - 4);
    expect(metrics.listCanScroll).toBeTruthy();
    expect(["auto", "scroll", "overlay"]).toContain(metrics.listOverflowY);
    await expectNoHorizontalOverflow(page);
  });

  test("profile background covers phone shell and posts open isolated viewer", async ({ page }) => {
    await prepareMainRoute(page, "/profile/visual_user");
    await applyProfileFixture(page);
    await page.goto("/profile/visual_user");
    await waitForAppReady(page, ".main-profile-section.is-phone-profile");

    const bgSize = await page.locator(".main-shell-root").evaluate((node) => {
      return window.getComputedStyle(node).getPropertyValue("--main-shell-bg-size").trim();
    });
    expect(bgSize).toBe("cover");

    await expect(page.locator(".main-shell-bg-layer").first()).toBeVisible();
    const layerSize = await page.locator(".main-shell-bg-layer").first().evaluate((node) => {
      return window.getComputedStyle(node).backgroundSize;
    });
    expect(layerSize).toContain("cover");

    await page.locator(".main-profile-media-card").first().click();
    const viewer = page.locator('[data-role="profile-post-viewer"]');
    await expect(viewer).toBeVisible();
    await expect(page.locator(".main-profile-section.is-phone-profile")).toHaveAttribute("data-phone-profile-view", "post");
    await expect(viewer.locator(".main-profile-phone-post-back")).toBeVisible();
    await expect(viewer.locator(".main-profile-phone-post-media")).toBeVisible();

    const viewerBackground = await viewer.evaluate((node) => window.getComputedStyle(node).backgroundColor);
    expect(viewerBackground).toBe("rgb(0, 0, 0)");

    await viewer.locator(".main-profile-phone-post-back").click();
    await expect(viewer).toHaveCount(0);
    await expect(page.locator(".main-profile-section.is-phone-profile")).toHaveAttribute("data-phone-profile-view", "self");
    await expectNoHorizontalOverflow(page);
  });

  test("profile edit overlay opens smoothly and swipe-down closes", async ({ page }) => {
    await prepareMainRoute(page, "/profile/visual_user");
    await applyProfileFixture(page);
    await page.goto("/profile/visual_user");
    await waitForAppReady(page, ".main-profile-section.is-phone-profile");

    await page.locator(".main-profile-mobile-action.is-primary").filter({ hasText: "Edit profile" }).first().click();
    const overlay = page.locator(".main-profile-edit-overlay");
    const modal = page.locator(".main-profile-edit-modal");
    await expect(overlay).toBeVisible();
    await expect(modal).toBeVisible();

    const animationName = await modal.evaluate((node) => window.getComputedStyle(node).animationName);
    expect(animationName).toContain("main-profile-edit-sheet-in");
    await modal.evaluate(async (node) => {
      await Promise.allSettled(node.getAnimations().map((animation) => animation.finished));
    });

    const grab = page.locator(".main-profile-edit-grab");
    const box = await grab.boundingBox();
    expect(box).not.toBeNull();
    if (!box) return;
    expect(box.y).toBeGreaterThanOrEqual(0);

    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 + 150, { steps: 8 });
    await page.mouse.up();

    await expect(overlay).toHaveCount(0);
    await expectNoHorizontalOverflow(page);
  });

  test("overview exposes compact slot access near the top", async ({ page }) => {
    await prepareMainRoute(page, "/main/overview");
    await waitForAppReady(page, ".main-overview-section.is-phone-overview");

    const rail = page.locator(".main-overview-mobile-slot-rail");
    await expect(rail).toBeVisible();
    await expect(rail.locator(".main-overview-mobile-slot-chip").first()).toBeVisible();

    const positions = await page.evaluate(() => {
      const railNode = document.querySelector(".main-overview-mobile-slot-rail") as HTMLElement | null;
      const primary = document.querySelector(".main-overview-mobile-primary") as HTMLElement | null;
      return {
        primaryTop: primary?.getBoundingClientRect().top || 0,
        railTop: railNode?.getBoundingClientRect().top || 0,
      };
    });
    expect(positions.railTop).toBeLessThan(positions.primaryTop);

    await rail.locator(".main-overview-mobile-slot-chip").first().click();
    await page.getByRole("button", { name: "Open panel" }).click();
    await expect(page.locator(".main-overview-mobile-panel")).toBeVisible();
    await expectNoHorizontalOverflow(page);
  });

  test("settings fields do not use sub-16px phone fonts", async ({ page }) => {
    await prepareMainRoute(page, "/settings");
    await waitForAppReady(page, ".main-settings-shell.is-phone-settings");
    await expectFontAtLeast16(page, ".main-settings-select");
    await expectFontAtLeast16(page, ".main-settings-text-input, .main-settings-input");
  });

  test("logged-out auth fields do not use sub-16px phone fonts", async ({ page }) => {
    await prepareLoggedOutAuth(page);
    await page.goto("/login");
    await waitForAppReady(page, ".auth-shell");
    await expectFontAtLeast16(page, "#login-identifier");
    await expectFontAtLeast16(page, "#login-password");

    await page.goto("/register");
    await waitForAppReady(page, ".auth-shell");
    await expectFontAtLeast16(page, ".auth-entry-field input");
  });
});
