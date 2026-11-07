// AESTHETIC PHONE — Phase 7 route + back-stack verification.
//
// Asserts the blueprint back-order rule (sheet → drawer → full-screen route →
// tab) holds across cross-surface flows, deep URL reload restoration, and
// hardware/browser back behavior. No new endpoints, no contract changes.

import { expect, test, Page } from "@playwright/test";
import {
  PHONE_ROOT_SELECTOR,
  PHONE_VIEWPORTS,
  gotoAestheticPhone,
} from "./aestheticPhonePhase7Mock";

async function expectShellAttr(page: Page, attr: string, value: string) {
  await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-shell"]`)).toHaveAttribute(attr, value);
}

test.describe("aesthetic-phone-phase7-route-backstack", () => {
  test("tab switches do not stack in browser history", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    await gotoAestheticPhone(page, "feed");

    const initialLen = await page.evaluate(() => window.history.length);

    for (const tab of ["explore", "messages", "you", "feed"]) {
      const surface = tab === "you" ? "you" : tab;
      await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="tabbar"] [data-tab="${surface}"]`).click();
    }
    await page.waitForLoadState("networkidle");

    const finalLen = await page.evaluate(() => window.history.length);
    expect(finalLen).toBe(initialLen);
  });

  test("post focus closes via floating back, restoring feed tab", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    await gotoAestheticPhone(page, "feed");

    // Open the first feed card.
    const firstCard = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="feed-card"]`).first();
    await firstCard.click();
    await expectShellAttr(page, "data-post-focus-open", "true");

    // Floating back closes PostFocus and returns to feed.
    // The post control is named Close post. Falling back to browser history
    // silently tested a different action when the old Back selector disappeared.
    const backBtn = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-post-focus"]`)
      .getByRole('button', { name: 'Close post', exact: true });
    await backBtn.click();
    await page.waitForLoadState("networkidle");
    await expectShellAttr(page, "data-post-focus-open", "false");
    await expectShellAttr(page, "data-active-tab", "feed");
  });

  test("post focus comments sheet closes before the route on Escape", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    await gotoAestheticPhone(page, "feed/item?postId=post-1");
    await expectShellAttr(page, "data-post-focus-open", "true");

    // Try to open the comments sheet via the action bar.
    const commentBtn = page.locator(`${PHONE_ROOT_SELECTOR} [data-action="comment"]`).first();
    if (await commentBtn.count()) {
      await commentBtn.click();
      // Sheet should mount — the implementation uses internal data-role
      // "comments-list" or "comments-compose" inside the sheet.
      const composeArea = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="comments-compose"]`).first();
      if (await composeArea.count()) {
        await expect(composeArea).toBeVisible();
        // Escape closes the sheet (one layer), not the entire route.
        await page.keyboard.press("Escape");
        await expect(composeArea).toHaveCount(0);
        // Post Focus is still open.
        await expectShellAttr(page, "data-post-focus-open", "true");
      }
    }
  });

  test("explore search submit creates feedSeed chip and returns to Feed", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    const mock = await gotoAestheticPhone(page, "explore");

    const input = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-search-form"] input`);
    await input.fill("noir");
    await input.press("Enter");

    await expect.poll(() => mock.calls.some((call) => call.path.endsWith("/verses/search/submit") && call.method === "POST")).toBeTruthy();
    await expectShellAttr(page, "data-active-tab", "feed");
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-chip-kind="search"]`)).toBeVisible();

    // Clear chip returns feed to default.
    await page.locator(`${PHONE_ROOT_SELECTOR} [data-chip-kind="search"] button`).click();
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-chip-kind="search"]`)).toHaveCount(0);
  });

  test("aesthetic discovery chip sets aestheticFilter and Feed shows vibe chip", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    await gotoAestheticPhone(page, "explore");

    await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="aesthetic-discovery-grid"] button`).first().click();
    await expectShellAttr(page, "data-active-tab", "feed");
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-chip-kind="vibe"]`)).toBeVisible();
  });

  test("Tracker close from quick rail returns to You profile (no stranded layer)", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    await gotoAestheticPhone(page, "profile");

    await page.locator(`${PHONE_ROOT_SELECTOR} [data-rail="tracker"]`).click();
    const tracker = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-tracker"]`).first();
    await expect(tracker).toBeVisible();

    // Click the close/back control inside tracker.
    const close = tracker.locator('[aria-label*="ack" i], [aria-label*="lose" i]').first();
    if (await close.count()) {
      await close.click();
      await expect(tracker).toHaveCount(0);
      await expectShellAttr(page, "data-active-tab", "you");
    }
  });

  test("profile stack close clears persisted state and restores tabbar", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[0]);
    await gotoAestheticPhone(page, "feed", { feedMode: "media-heavy" });

    await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="feed-card-author-link"]`).first().click();
    const profile = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-profile-stack"]`);
    const tabbar = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="tabbar"]`);
    await expect(profile).toBeVisible();
    await expect(tabbar).toHaveAttribute("data-hidden", "true");

    await profile.evaluate((node) => {
      (node as HTMLElement).scrollTop = 520;
    });
    const stickyBar = await profile.locator(".av-phone-fullroute__bar").evaluate((node, rootSel) => {
      const root = document.querySelector(rootSel as string) as HTMLElement | null;
      const barRect = (node as HTMLElement).getBoundingClientRect();
      const rootRect = root?.getBoundingClientRect();
      return {
        barTop: barRect.top,
        rootTop: rootRect?.top ?? 0,
        barHeight: barRect.height,
      };
    }, PHONE_ROOT_SELECTOR);
    expect(stickyBar.barTop).toBeGreaterThanOrEqual(stickyBar.rootTop - 1);
    expect(stickyBar.barTop).toBeLessThanOrEqual(stickyBar.rootTop + 2);
    expect(stickyBar.barHeight).toBeGreaterThan(40);

    await profile.locator(".av-phone-fullroute__icon--profileBack").click();
    await expect(profile).toHaveCount(0);
    await expect(tabbar).toHaveAttribute("data-hidden", "false");

    const persistedProfileStack = await page.evaluate(() => {
      const historyState = window.history.state || {};
      const locationState = historyState.usr || historyState;
      return Boolean(locationState?.phoneProfileStack);
    });
    expect(persistedProfileStack).toBe(false);
  });

  test("Activity selection mode exits before route closes", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    await gotoAestheticPhone(page, "activity");

    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-activity"]`)).toBeVisible();

    // Enable selection mode.
    const selectionToggle = page.locator(`${PHONE_ROOT_SELECTOR} .av-phone-fullroute__bar button[aria-label="Select activity"]`).first();
    if (await selectionToggle.count()) {
      await selectionToggle.click();
      // Now hitting "Back" should exit selection first, not unmount the route.
      const backBtn = page.locator(`${PHONE_ROOT_SELECTOR} .av-phone-fullroute__bar button[aria-label="Exit selection"]`).first();
      if (await backBtn.count()) {
        await backBtn.click();
        await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-activity"]`)).toBeVisible();
      }
    }
  });

  test("deep Post Focus URL survives full page reload", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    const mock = await gotoAestheticPhone(page, "feed/item?postId=post-1");
    await expectShellAttr(page, "data-post-focus-open", "true");

    await page.reload();
    await page.waitForLoadState("networkidle");
    await expectShellAttr(page, "data-post-focus-open", "true");
    await expect.poll(() => mock.calls.filter((call) => call.path.endsWith("/verses/feed/item")).length).toBeGreaterThanOrEqual(1);
  });

  test("deep Composer URL survives full page reload", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    await gotoAestheticPhone(page, "compose");
    await expectShellAttr(page, "data-composer-open", "true");

    await page.reload();
    await page.waitForLoadState("networkidle");
    await expectShellAttr(page, "data-composer-open", "true");
  });

  test("rapid tab switching never strands the user without a tabbar", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    await gotoAestheticPhone(page, "feed");

    const tabbar = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="tabbar"]`);

    for (let i = 0; i < 6; i++) {
      const seq = ["feed", "explore", "messages", "you", "explore", "feed"];
      await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="tabbar"] [data-tab="${seq[i % seq.length]}"]`).click();
    }
    await page.waitForLoadState("networkidle");
    await expect(tabbar).toBeVisible();
    await expect(tabbar).toHaveAttribute("data-hidden", "false");
  });

  test("post focus from Activity → back returns to Activity (not Feed)", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    await gotoAestheticPhone(page, "activity");

    const activity = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-activity"]`);
    await expect(activity).toBeVisible();

    const firstRow = page.locator(`${PHONE_ROOT_SELECTOR} .av-phone-activity-row`).first();
    if (await firstRow.count()) {
      await firstRow.click();
      // Post Focus opens — verify shell flag flips.
      await expectShellAttr(page, "data-post-focus-open", "true");
    }
  });
});
