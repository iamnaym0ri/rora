import { expect, test, Page } from "@playwright/test";
import { mockAuthenticatedApi, waitForAppReady } from "./helpers";

const PHONE_VIEWPORTS = [
  { width: 360, height: 740 },
  { width: 390, height: 844 },
  { width: 430, height: 932 },
];

// 1x1 transparent PNG — keeps fixtures self-contained and deterministic.
const TINY_PNG =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";

const SELF_FRIENDS = [
  {
    userId: 2001,
    username: "leahspikes",
    displayName: "leah spikes",
    profilePicture: TINY_PNG,
    presenceStatus: "active",
  },
  {
    userId: 2002,
    username: "stargirl",
    displayName: "stargirl",
    profilePicture: TINY_PNG,
    presenceStatus: "idle",
  },
];

const SELF_CONTENT = [
  {
    id: 9001,
    postType: "tweet",
    text: "Shipping the mobile profile slice ✨",
    createdAt: "2026-05-20T10:00:00.000Z",
    likeCount: 3,
    commentCount: 1,
  },
  {
    id: 9002,
    postType: "post",
    text: "Reference pull",
    createdAt: "2026-05-18T08:00:00.000Z",
    media: [TINY_PNG],
    likeCount: 5,
    commentCount: 0,
  },
];

type Relation = "self" | "outsider" | "private";

function profilePayload(relation: Relation) {
  if (relation === "private") {
    return null;
  }
  const isSelf = relation === "self";
  return {
    core: {
      userId: isSelf ? 1001 : 2099,
      username: isSelf ? "visual_user" : "sablefox",
      name: isSelf ? "Visual User" : "Sable Fox",
      bio: isSelf
        ? "Building rora on mobile. Black + glass forever."
        : "Night drives and clean fitment references.",
      profilePicture: TINY_PNG,
      profileVisibility: "public",
    },
    banner: { bannerPicture: TINY_PNG, backgroundImage: TINY_PNG },
    presence: { status: isSelf ? "online" : "idle", lastActiveAt: "2026-05-23T10:00:00.000Z" },
    viewerRelation: isSelf ? "self" : "outsider",
    friends: {
      totalCount: isSelf ? SELF_FRIENDS.length : 1,
      friends: isSelf ? SELF_FRIENDS : [SELF_FRIENDS[0]],
    },
    publicCounts: { subaccountCount: 3, joinedVerseCount: 4, contentCount: SELF_CONTENT.length },
    subaccounts: [],
    content: { items: isSelf ? SELF_CONTENT : [SELF_CONTENT[0]], hasMore: false, nextCursor: null },
    savedContent: { items: [], hasMore: false, nextCursor: null },
    activity: {},
  };
}

function routeUsername(relation: Relation) {
  if (relation === "self") return "visual_user";
  if (relation === "outsider") return "sablefox";
  return "lockeduser";
}

async function applyProfileFixtures(page: Page, relation: Relation) {
  // Spec-local override registered AFTER mockAuthenticatedApi; Playwright matches
  // routes in reverse registration order, so this wins over the broad
  // **/rora/main/** catch-all without editing the shared helper or backend.
  await page.route("**/rora/main/profile/**", async (route) => {
    const path = new URL(route.request().url()).pathname;

    if (path.includes("/profile/resolve/") || path.includes("/profile/public/resolve/")) {
      if (relation === "private") {
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            userId: 5005,
            canonicalUsername: "lockeduser",
            isPrivate: true,
            profile: {
              core: {
                userId: 5005,
                username: "lockeduser",
                name: "Locked User",
                bio: "",
                profilePicture: TINY_PNG,
                profileVisibility: "private",
              },
            },
          }),
        });
      }
      const payload = profilePayload(relation);
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          userId: payload!.core.userId,
          canonicalUsername: payload!.core.username,
          isPrivate: false,
        }),
      });
    }

    if (path.endsWith("/activity")) {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ items: [] }) });
    }

    // /rora/main/profile/:userId — full profile payload.
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(profilePayload(relation) || {}),
    });
  });
}

async function preparePhoneProfile(page: Page, viewport: { width: number; height: number }, relation: Relation = "self") {
  await page.setViewportSize(viewport);
  await mockAuthenticatedApi(page);
  await applyProfileFixtures(page, relation);

  await page.goto(`/profile/${routeUsername(relation)}`);
  await waitForAppReady(page, ".main-profile-section.is-phone-profile");
  await expect(page.locator(".main-shell-root")).toHaveAttribute("data-main-phone", "true");
  await expect(page.locator(".main-mobile-topbar")).toBeVisible();
  await expect(page.locator(".main-mobile-dock")).toBeVisible();
}

async function expectNoHorizontalOverflow(page: Page) {
  const metrics = await page.evaluate(() => {
    const shell = document.querySelector(".main-shell-root");
    const section = document.querySelector(".main-profile-section");
    return {
      docClientWidth: document.documentElement.clientWidth,
      docScrollWidth: document.documentElement.scrollWidth,
      sectionClientWidth: (section as HTMLElement)?.clientWidth || 0,
      sectionScrollWidth: (section as HTMLElement)?.scrollWidth || 0,
      shellClientWidth: (shell as HTMLElement)?.clientWidth || 0,
      shellScrollWidth: (shell as HTMLElement)?.scrollWidth || 0,
    };
  });
  expect(metrics.docScrollWidth).toBeLessThanOrEqual(metrics.docClientWidth + 1);
  expect(metrics.shellScrollWidth).toBeLessThanOrEqual(metrics.shellClientWidth + 1);
  expect(metrics.sectionScrollWidth).toBeLessThanOrEqual(metrics.sectionClientWidth + 1);
}

test.describe("mobile-profile-phase5", () => {
  for (const viewport of PHONE_VIEWPORTS) {
    test(`own profile phone-safe ${viewport.width}x${viewport.height}`, async ({ page }) => {
      await preparePhoneProfile(page, viewport, "self");

      const section = page.locator(".main-profile-section.is-phone-profile");
      await expect(section).toHaveAttribute("data-phone-profile-view", "self");

      // Identity header fits phone width.
      const header = page.locator(".main-profile-header");
      await expect(header).toBeVisible();
      const headerMetrics = await header.evaluate((node) => ({
        width: node.getBoundingClientRect().width,
        viewportWidth: document.documentElement.clientWidth,
      }));
      expect(headerMetrics.width).toBeLessThanOrEqual(headerMetrics.viewportWidth + 1);

      // Action row is present and sits above the dock.
      const actions = page.locator(".main-profile-mobile-actions");
      await expect(actions).toBeVisible();
      const actionMetrics = await actions.evaluate((node) => {
        const rect = node.getBoundingClientRect();
        const dock = document.querySelector(".main-mobile-dock")?.getBoundingClientRect();
        return {
          right: rect.right,
          viewportWidth: document.documentElement.clientWidth,
          dockTop: dock?.top || window.innerHeight,
          top: rect.top,
        };
      });
      expect(actionMetrics.right).toBeLessThanOrEqual(actionMetrics.viewportWidth + 1);
      expect(actionMetrics.top).toBeLessThanOrEqual(actionMetrics.dockTop + 1);

      await expectNoHorizontalOverflow(page);
    });
  }

  test("identity, stats, activity, and sticky selector share the phone Profile contract", async ({ page }) => {
    await preparePhoneProfile(page, { width: 390, height: 844 }, "self");

    const metrics = await page.evaluate(() => {
      const header = document.querySelector(".main-profile-header") as HTMLElement;
      const avatar = header.querySelector(".main-profile-main-avatar-wrap") as HTMLElement;
      const heading = header.querySelector(".main-profile-heading") as HTMLElement;
      const displayName = header.querySelector(".main-profile-display-name") as HTMLElement;
      const actions = header.querySelector(".main-profile-mobile-actions") as HTMLElement;
      const edit = actions.querySelector(".main-profile-mobile-action.is-primary") as HTMLElement;
      const share = actions.querySelector(".main-profile-mobile-action:not(.is-primary):not(.is-more)") as HTMLElement;
      const more = actions.querySelector(".main-profile-mobile-action.is-more") as HTMLElement;
      const stats = document.querySelector(".main-profile-count-row") as HTMLElement;
      const firstStat = stats.firstElementChild as HTMLElement;
      const deck = document.querySelector(".profile-activity-deck") as HTMLElement;
      const activityCard = deck.querySelector(".profile-activity-card") as HTMLElement;
      const tabs = document.querySelector(".main-profile-tabs") as HTMLElement;
      const stream = document.querySelector(".main-profile-stream-shell") as HTMLElement;
      const avatarRect = avatar.getBoundingClientRect();
      const headingRect = heading.getBoundingClientRect();
      return {
        avatarRight: avatarRect.right,
        headingLeft: headingRect.left,
        actionParentClass: actions.parentElement?.className || "",
        displayNameSize: Number.parseFloat(getComputedStyle(displayName).fontSize),
        editHeight: edit.getBoundingClientRect().height,
        shareHeight: share.getBoundingClientRect().height,
        shareBorder: getComputedStyle(share).borderColor,
        moreBorder: getComputedStyle(more).borderColor,
        moreRadius: getComputedStyle(more).borderRadius,
        statsBorder: getComputedStyle(stats).borderColor,
        statsBlur: getComputedStyle(stats).getPropertyValue("backdrop-filter"),
        statDivider: getComputedStyle(firstStat).borderRightColor,
        deckBorder: getComputedStyle(deck).borderColor,
        deckBlur: getComputedStyle(deck).getPropertyValue("backdrop-filter"),
        activityCardBorder: getComputedStyle(activityCard).borderColor,
        activityCardBlur: getComputedStyle(activityCard).getPropertyValue("backdrop-filter"),
        tabsBorder: getComputedStyle(tabs).borderColor,
        tabsHeight: tabs.getBoundingClientRect().height,
        streamBorder: getComputedStyle(stream).borderColor,
      };
    });

    expect(metrics.avatarRight).toBeLessThanOrEqual(metrics.headingLeft + 1);
    expect(metrics.actionParentClass).toContain("main-profile-heading");
    expect(metrics.displayNameSize).toBeGreaterThanOrEqual(24);
    expect(metrics.editHeight).toBe(36);
    expect(metrics.shareHeight).toBe(36);
    expect(metrics.shareBorder).toContain("0.2");
    expect(metrics.moreBorder).toContain("0.2");
    expect(Number.parseFloat(metrics.moreRadius)).toBeGreaterThanOrEqual(19);
    expect(metrics.statsBorder).toContain("0.2");
    expect(metrics.statsBlur).toContain("11px");
    expect(metrics.statDivider).toContain("0.15");
    expect(metrics.deckBorder).toContain("0.2");
    expect(metrics.deckBlur).toContain("7px");
    expect(metrics.activityCardBorder).toContain("0.15");
    expect(metrics.activityCardBlur).toContain("7px");
    expect(metrics.tabsBorder).toContain("0.2");
    expect(metrics.tabsHeight).toBeLessThanOrEqual(40);
    expect(metrics.streamBorder).toContain("0.2");
    await expect(page.locator(".main-profile-tabs").getByRole("button", { name: "visual_user’s verses" })).toBeVisible();
  });

  test("tabs render and switch", async ({ page }) => {
    await preparePhoneProfile(page, { width: 390, height: 844 }, "self");

    const tabs = page.locator(".main-profile-tabs");
    await expect(tabs).toBeVisible();
    await tabs.getByRole("button", { name: "Saved" }).click();
    await expect(tabs.getByRole("button", { name: "Saved" })).toHaveClass(/is-active/);
    await expectNoHorizontalOverflow(page);
  });

  test("content cards fit phone width", async ({ page }) => {
    await preparePhoneProfile(page, { width: 360, height: 740 }, "self");

    const card = page.locator(".main-profile-tweet-row, .main-profile-media-card").first();
    await expect(card).toBeVisible();
    const widths = await card.evaluate((node) => ({
      cardWidth: node.getBoundingClientRect().width,
      viewportWidth: document.documentElement.clientWidth,
    }));
    expect(widths.cardWidth).toBeLessThanOrEqual(widths.viewportWidth + 1);
    await expectNoHorizontalOverflow(page);
  });

  for (const viewport of [{ width: 1440, height: 900 }, { width: 820, height: 1180 }, { width: 390, height: 844 }]) {
    test(`profile tabs stay pinned while posts scroll at ${viewport.width}px`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await mockAuthenticatedApi(page);
      await applyProfileFixtures(page, "self");
      await page.goto("/profile/visual_user");
      await waitForAppReady(page, ".main-profile-content-panel");

      const panel = page.locator(".main-profile-content-panel");
      const tabs = page.locator(".main-profile-tabs");
      await expect(tabs).toBeVisible();
      await expect(tabs).toHaveCSS("position", "sticky");

      const scrollSurface = viewport.width < 600
        ? page.locator(".main-profile-section.is-phone-profile")
        : panel;
      await panel.evaluate((node) => {
        const spacer = document.createElement("div");
        spacer.dataset.testProfileScrollSpacer = "true";
        spacer.style.height = "1600px";
        node.appendChild(spacer);
      });
      await scrollSurface.evaluate((node) => {
        node.scrollTo({ top: node.scrollHeight, behavior: "auto" });
      });

      const geometry = await page.evaluate((phone) => {
        const surfaceSelector = phone
          ? ".main-profile-section.is-phone-profile"
          : ".main-profile-content-panel";
        const panelRect = document.querySelector(surfaceSelector)?.getBoundingClientRect();
        const tabsRect = document.querySelector(".main-profile-tabs")?.getBoundingClientRect();
        return {
          panelTop: panelRect?.top || 0,
          tabsTop: tabsRect?.top || 0,
          overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        };
      }, viewport.width < 600);
      expect(Math.abs(geometry.tabsTop - geometry.panelTop)).toBeLessThanOrEqual(18);
      expect(geometry.overflow).toBeLessThanOrEqual(1);
    });
  }

  test("edit profile sheet opens and closes", async ({ page }) => {
    await preparePhoneProfile(page, { width: 390, height: 844 }, "self");

    await page.locator(".main-profile-mobile-actions").getByRole("button", { name: "Edit profile" }).click();
    const overlay = page.locator(".main-profile-edit-overlay");
    await expect(overlay).toBeVisible();
    const widths = await page.locator(".main-profile-edit-modal").evaluate((node) => ({
      width: node.getBoundingClientRect().width,
      viewportWidth: document.documentElement.clientWidth,
    }));
    expect(widths.width).toBeLessThanOrEqual(widths.viewportWidth + 1);
    await expect(page.locator(".main-profile-edit-preview-content")).toHaveCount(0);

    await page.locator(".main-profile-edit-mobile-footer").getByRole("button", { name: "Cancel" }).click();
    await expect(overlay).toHaveCount(0);
  });

  test("share sheet opens and closes", async ({ page }) => {
    await preparePhoneProfile(page, { width: 390, height: 844 }, "self");

    await page.locator(".main-profile-mobile-actions").getByRole("button", { name: "Share", exact: true }).click();
    await expect(page.locator(".main-share-sheet-overlay")).toBeVisible();
    const widths = await page.locator(".main-share-sheet-card").evaluate((node) => ({
      width: node.getBoundingClientRect().width,
      viewportWidth: document.documentElement.clientWidth,
    }));
    expect(widths.width).toBeLessThanOrEqual(widths.viewportWidth + 1);
  });

  test("own Friends stat opens the existing list directly", async ({ page }) => {
    await preparePhoneProfile(page, { width: 390, height: 844 }, "self");
    await page.locator(".main-profile-count-trigger").click();
    const sheet = page.locator(".main-mobile-sheet").filter({ has: page.locator(".main-profile-mobile-friends-sheet") });
    await expect(sheet.getByRole("heading", { name: "Friends List" })).toBeVisible();
    await expect(sheet.getByText("leah spikes", { exact: true })).toBeVisible();
    await expect(sheet.getByText("stargirl", { exact: true })).toBeVisible();
    await expect(page.locator(".main-mobile-action-list")).toHaveCount(0);
    await expectNoHorizontalOverflow(page);
  });

  test("friends sheet opens from action sheet", async ({ page }) => {
    await preparePhoneProfile(page, { width: 390, height: 844 }, "self");

    await page.getByRole("button", { name: "More profile actions" }).click();
    await expect(page.locator(".main-mobile-action-list")).toBeVisible();
    await page.locator(".main-mobile-action-list").getByRole("button", { name: /^Friends/ }).click();
    await expect(page.locator(".main-profile-mobile-friends-sheet")).toBeVisible();
    await expect(page.locator(".main-profile-mobile-friends-sheet .main-profile-friend-row").first()).toBeVisible();
    await expectNoHorizontalOverflow(page);
  });

  test("public / other profile is phone-safe", async ({ page }) => {
    await preparePhoneProfile(page, { width: 390, height: 844 }, "outsider");

    const section = page.locator(".main-profile-section.is-phone-profile");
    await expect(section).toHaveAttribute("data-phone-profile-view", "outsider");
    // Friend-request affordance from the existing header is preserved.
    await expect(page.getByRole("button", { name: /Send friend request/ })).toBeVisible();
    // Share remains reachable in the phone action row.
    await expect(page.locator(".main-profile-mobile-actions").getByRole("button", { name: /Share/ })).toBeVisible();
    await expectNoHorizontalOverflow(page);
  });

  test("private / redacted profile renders intentionally", async ({ page }) => {
    await preparePhoneProfile(page, { width: 360, height: 740 }, "private");

    const section = page.locator(".main-profile-section.is-phone-profile");
    await expect(section).toHaveAttribute("data-phone-profile-view", "limited");
    // Private state is an intentional message, not a broken empty shell.
    await expect(page.getByText(/This profile is private/i)).toBeVisible();
    await expectNoHorizontalOverflow(page);
  });
});
