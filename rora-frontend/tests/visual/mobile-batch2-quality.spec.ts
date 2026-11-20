import { expect, test, Page } from "@playwright/test";
import { mockAuthenticatedApi, waitForAppReady } from "./helpers";

// Focused contract checks for the Batch 1 + 2 mobile redesign work:
//   - Topbar ellipsis menu (replaces the standalone Settings icon)
//   - Profile stats tiles fit on one row (4 columns)
//   - Verse hub preview sheet reuses the regular card chrome
//   - Profile activity bar stacks vertically on phone (Discord-style cards)
//   - Settings cards expose the Discord-style head structure
//   - Posts ↔ Saved tab switch remounts a fade pane
//   - Like-burst overlay CSS hooks are wired

const TINY_PNG =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";

const PHONE_VIEWPORT = { width: 390, height: 844 };

function selfProfilePayload() {
  return {
    core: {
      userId: 1001,
      username: "visual_user",
      name: "Visual User",
      bio: "Batch 2 quality check",
      profilePicture: TINY_PNG,
      profileVisibility: "public",
    },
    banner: { bannerPicture: TINY_PNG, backgroundImage: TINY_PNG },
    presence: { status: "online", lastActiveAt: "2026-05-23T10:00:00.000Z" },
    viewerRelation: "self",
    friends: { totalCount: 2, friends: [] },
    publicCounts: { subaccountCount: 3, joinedVerseCount: 4, contentCount: 5 },
    subaccounts: [],
    content: { items: [], hasMore: false, nextCursor: null },
    savedContent: { items: [], hasMore: false, nextCursor: null },
    activity: {},
  };
}

async function applyProfileFixtures(page: Page) {
  // Registered after mockAuthenticatedApi so this wins over the broad catch-all.
  await page.route("**/rora/main/profile/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.includes("/profile/resolve/") || path.includes("/profile/public/resolve/")) {
      const payload = selfProfilePayload();
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          userId: payload.core.userId,
          canonicalUsername: payload.core.username,
          isPrivate: false,
        }),
      });
    }
    if (path.endsWith("/activity")) {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ items: [] }) });
    }
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(selfProfilePayload()),
    });
  });
}

async function preparePhoneShell(page: Page) {
  await page.setViewportSize(PHONE_VIEWPORT);
  await mockAuthenticatedApi(page);
}

async function preparePhoneProfile(page: Page) {
  await preparePhoneShell(page);
  await applyProfileFixtures(page);
  await page.goto("/profile/visual_user");
  await waitForAppReady(page, ".main-profile-section.is-phone-profile");
}

test.describe("mobile-batch2-quality", () => {
  test("topbar exposes an ellipsis menu, not a standalone Settings icon", async ({ page }) => {
    await preparePhoneProfile(page);

    const ellipsis = page.locator(".main-mobile-overflow-btn");
    await expect(ellipsis).toBeVisible();
    // The old standalone Settings icon button must be gone.
    await expect(page.locator(".main-mobile-settings-btn")).toHaveCount(0);

    await ellipsis.click();

    // The MobileActionSheet renders both options.
    await expect(page.getByRole("button", { name: "Settings", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Verse Settings", exact: true })).toBeVisible();
  });

  test("profile stats render as one row of 4 tiles", async ({ page }) => {
    await preparePhoneProfile(page);

    const row = page.locator(".main-profile-count-row");
    await expect(row).toBeVisible();

    const grid = await row.evaluate((node) => {
      const cs = window.getComputedStyle(node);
      return {
        templateCols: cs.gridTemplateColumns,
        childCount: node.children.length,
      };
    });
    // Four track values separated by single spaces — one row, 4 columns.
    expect(grid.templateCols.split(/\s+/).length).toBe(4);
    expect(grid.childCount).toBe(4);

    // Each tile is visible and labelled (colons stripped).
    for (const label of ["Friends", "Subaccounts", "Verses", "Content"]) {
      await expect(row.getByText(label, { exact: false })).toBeVisible();
    }
  });

  test("connector activity stack drops the banner-as-background on phone", async ({ page }) => {
    await preparePhoneProfile(page);

    const shell = page.locator(".main-profile-activity-shell");
    await expect(shell).toBeVisible();

    const layout = await shell.evaluate((node) => {
      const cs = window.getComputedStyle(node);
      const inlineBg = (node as HTMLElement).style.backgroundImage || "";
      const row = node.querySelector(".main-profile-activity-row") as HTMLElement | null;
      return {
        // Inline bg-image is the prop the banner used to set. On phone we
        // override visually via background:none — but the inline prop may
        // still be set by JSX. What matters is the *computed* background-image.
        computedBgImage: cs.backgroundImage,
        inlineBg,
        rowDirection: row ? window.getComputedStyle(row).flexDirection : "",
      };
    });
    // Phone scope sets background:none on the shell.
    expect(layout.computedBgImage === "none" || layout.computedBgImage === "").toBeTruthy();
    // Activity cards stack vertically.
    expect(layout.rowDirection).toBe("column");
  });

  test("Posts and Saved tabs swap a keyed stream pane", async ({ page }) => {
    await preparePhoneProfile(page);

    const pane = page.locator(".main-profile-stream-pane");
    await expect(pane).toHaveCount(1);

    // Tag the current pane so we can detect a remount.
    await pane.evaluate((node) => {
      (node as HTMLElement).dataset.test = "before-switch";
    });

    await page.locator(".main-profile-tabs button", { hasText: "Saved" }).click();

    // After the switch React unmounts the old pane and mounts a new one.
    // The new pane will not carry our tag.
    await expect(page.locator(".main-profile-stream-pane")).toHaveCount(1);
    const stillTagged = await page.locator(".main-profile-stream-pane[data-test='before-switch']").count();
    expect(stillTagged).toBe(0);
  });

  test("like-burst CSS rule is wired to feed's animation", async ({ page }) => {
    await preparePhoneProfile(page);

    // Inject a synthetic burst element into the DOM so we can read its
    // computed animation-name without needing a real post + like flow.
    const animation = await page.evaluate(() => {
      const el = document.createElement("span");
      el.className = "main-profile-tweet-like-burst";
      // Parent must be positioned for inset: 0 to mean anything but we only
      // care about the animation-name binding here.
      const host = document.createElement("article");
      host.style.position = "relative";
      host.appendChild(el);
      document.body.appendChild(host);
      const cs = window.getComputedStyle(el);
      const name = cs.animationName;
      host.remove();
      return name;
    });
    expect(animation).toBe("main-feed-like-burst");
  });

  test("the Verse overlay is the picture, with its controls and title on it", async ({ page }) => {
    // Match the shape used by mobile-verses-phase4.spec.ts so the hub
    // actually renders cards. The shared catch-all returns empty arrays
    // which gives a no-content state.
    await page.setViewportSize(PHONE_VIEWPORT);
    await mockAuthenticatedApi(page, { usePinnedWorkbenchFixture: true });
    await page.route("**/rora/main/verses/hub**", async (route) => {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          joined: [
            { verseType: "aesthetics", title: "Aesthetics Verse" },
            { verseType: "anime", title: "Anime Verse" },
          ],
          recommended: [],
          directory: [],
          settingsContext: {
            defaultVerse: "aesthetics",
            pinnedVerses: ["aesthetics", "anime"],
            favouriteVerses: ["aesthetics"],
          },
        }),
      });
    });
    await page.route("**/rora/main/verses/likes**", async (route) => {
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ likes: [] }) });
    });
    await page.route("**/rora/main/verses/metadata**", async (route) => {
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ metadata: {} }) });
    });

    await page.goto("/main/verses");
    await waitForAppReady(page, ".main-verses-section.is-phone-verses");

    const card = page.locator(".main-verses-mobile-card").first();
    await expect(card).toBeVisible();

    // Tap the media to open the Verse overlay.
    await card.locator(".main-verses-mobile-card-media").click();

    // Release 2.2.19l (owner, 20 Nov): the overlay is the Verse's picture from under the handle to the bottom of the
    // screen. No header and no X; the controls sit on the picture; the title, on the picture, names the sheet.
    const sheet = page.locator(".main-mobile-sheet.main-verse-detail-sheet");
    await expect(sheet).toBeVisible();
    await expect(sheet.getByRole("button", { name: "Close", exact: true })).toHaveCount(0);
    await expect(sheet.locator(".main-mobile-sheet-header")).toBeHidden();
    const media = sheet.locator(".main-verse-detail-media");
    await expect.poll(() => media.evaluate((node) => Math.abs(node.getBoundingClientRect().bottom - window.innerHeight))).toBeLessThanOrEqual(1);
    // iMac 2.2.19l report 4.3: nothing in the shell reaches past its bottom (the support live region kept its sr-only
    // -1px margin), so the shell cannot be scrolled 1px and the picture always ends on the screen's last pixel row.
    const shellScroll = await page.locator(".main-shell-root").evaluate((root) => {
      root.scrollTop = 8;
      const reached = root.scrollTop;
      root.scrollTop = 0;
      return { reached, spare: root.scrollHeight - root.clientHeight };
    });
    expect(shellScroll).toEqual({ reached: 0, spare: 0 });
    expect(await media.evaluate((node) => node.getBoundingClientRect().bottom)).toBe(await page.evaluate(() => window.innerHeight));
    const controls = sheet.locator(".main-verse-detail-controls > button");
    await expect(controls).toHaveCount(4);
    await expect(controls.nth(0)).toHaveText("Enter");
    await expect(controls.nth(1)).toHaveText("Preview");
    await expect(controls.nth(2)).toHaveClass(/main-verse-detail-like/);
    await expect(controls.nth(3)).toHaveClass(/main-verses-mobile-favourite/);
    const title = sheet.locator(".main-verse-detail-copy h2.main-verse-detail-title");
    await expect(title).toBeVisible();
    await expect(sheet).toHaveAttribute("aria-labelledby", (await title.getAttribute("id")) || "missing");
    await expect(sheet.locator(".main-verse-detail-copy .main-verse-detail-desc")).toBeVisible();
  });

  test("settings cards expose the Discord-style head structure", async ({ page }) => {
    await preparePhoneShell(page);
    await page.goto("/settings");
    await waitForAppReady(page, ".main-settings-shell.is-phone-settings");

    await page.locator(".main-settings-rail-btn").first().click();

    const card = page.locator(".main-settings-card").first();
    await expect(card).toBeVisible();
    await expect(card.locator(".main-settings-card-head")).toHaveCount(1);
    await expect(card.locator(".main-settings-card-title")).toBeVisible();

    // Card title should be at least 600 weight (Discord-style boldness).
    const titleWeight = await card.locator(".main-settings-card-title").evaluate((node) => {
      return Number(window.getComputedStyle(node).fontWeight);
    });
    expect(titleWeight).toBeGreaterThanOrEqual(600);

    // The selected section wrapper is intentionally transparent and square;
    // its grouped body carries the dark settings surface.
    const surface = await card.evaluate((node) => {
      const cardStyle = window.getComputedStyle(node);
      const body = node.querySelector(".main-settings-card-body");
      const bodyStyle = body ? window.getComputedStyle(body) : null;
      return {
        cardBg: cardStyle.backgroundColor,
        cardRadius: cardStyle.borderRadius,
        bodyBg: bodyStyle?.backgroundColor || "",
      };
    });
    expect(surface.cardBg).toBe("rgba(0, 0, 0, 0)");
    expect(surface.cardRadius).toBe("0px");
    expect(surface.bodyBg).toMatch(/rgb\(11,\s*11,\s*15\)/);
  });
});
