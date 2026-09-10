import { expect, test, type Page } from "@playwright/test";
import { mockAuthenticatedApi, waitForAppReady } from "./helpers";

async function preparePhoneFeed(page: Page) {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockAuthenticatedApi(page, {
    useDefaultTabletFeed: true,
    useDefaultTabletMessages: true,
    usePinnedWorkbenchFixture: true,
  });
  await page.goto("/main/feed");
  await waitForAppReady(page, ".main-feed-section.is-phone-feed");
}

test.describe("mobile feed UI refinement", () => {
  test("feed title and compact bundle navigation match the responsive shell", async ({ page }) => {
    await preparePhoneFeed(page);

    await expect(page.getByRole("heading", { name: "Joined Verse Feed" })).toBeVisible();
    await expect(page.getByText("Joined-Verse Feed", { exact: true })).toHaveCount(0);

    const button = page.locator(".main-feed-bundle-head > button").first();
    const icon = button.locator("svg");
    await expect(button).toBeVisible();
    const alignment = await button.evaluate((node) => {
      const buttonBox = node.getBoundingClientRect();
      const iconBox = node.querySelector("svg")?.getBoundingClientRect();
      return {
        buttonHeight: buttonBox.height,
        buttonWidth: buttonBox.width,
        deltaX: iconBox ? Math.abs((buttonBox.left + buttonBox.width / 2) - (iconBox.left + iconBox.width / 2)) : 99,
        deltaY: iconBox ? Math.abs((buttonBox.top + buttonBox.height / 2) - (iconBox.top + iconBox.height / 2)) : 99,
      };
    });
    expect(alignment.buttonWidth).toBe(34);
    expect(alignment.buttonHeight).toBe(34);
    expect(alignment.deltaX).toBeLessThanOrEqual(1);
    expect(alignment.deltaY).toBeLessThanOrEqual(1);
  });

  test("search is full width, caps at three options, shrinks with content, and retains additional recent searches behind an internal scroll", async ({ page }) => {
    await preparePhoneFeed(page);
    const users = Array.from({ length: 7 }, (_, index) => ({
      id: 3000 + index,
      username: `member${index + 1}`,
      name: `Member ${index + 1}`,
      profileVisibility: "public",
    }));
    await page.route("**/rora/main/users/search**", async (route) => {
      const query = String(new URL(route.request().url()).searchParams.get("q") || "").toLowerCase();
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ users: users.filter((row) => row.username.includes(query)) }),
      });
    });

    await page.getByRole("button", { name: "Open Search users" }).dispatchEvent("click");
    const sheet = page.locator(".main-mobile-search-sheet");
    const input = sheet.getByRole("textbox", { name: "Search users" });
    await expect(sheet).toBeVisible();
    const initialHint = sheet.getByText("Search for users in Rora Main.", { exact: true });
    await expect(initialHint).toBeVisible();
    const hintStyle = await initialHint.evaluate((node) => ({
      paddingLeft: getComputedStyle(node).paddingLeft,
      textAlign: getComputedStyle(node).textAlign,
    }));
    expect(hintStyle.paddingLeft).toBe("0px");
    expect(hintStyle.textAlign).toBe("left");

    const compactGeometry = await sheet.evaluate((node) => {
      const box = node.getBoundingClientRect();
      return { left: box.left, right: box.right, height: box.height, viewportWidth: window.innerWidth };
    });
    expect(compactGeometry.left).toBeLessThanOrEqual(1);
    expect(compactGeometry.right).toBeGreaterThanOrEqual(compactGeometry.viewportWidth - 1);

    await input.fill("member");
    await expect(sheet).toHaveClass(/has-3-options/);
    await expect(sheet.locator(".main-mobile-search-user-row")).toHaveCount(7);
    await expect(sheet.getByText("Users", { exact: true })).toHaveCount(0);

    const cappedGeometry = await sheet.evaluate((node) => {
      const box = node.getBoundingClientRect();
      const results = node.querySelector(".main-mobile-search-results");
      return {
        bottom: box.bottom,
        sheetHeight: box.height,
        resultsHeight: results?.clientHeight || 0,
        resultsScrollHeight: results?.scrollHeight || 0,
        resultsTransition: results ? window.getComputedStyle(results).transitionProperty : "",
        resultsOverflow: results ? window.getComputedStyle(results).overflowY : "",
        viewportHeight: window.innerHeight,
      };
    });
    expect(cappedGeometry.bottom).toBeLessThan(cappedGeometry.viewportHeight * 0.65);
    expect(cappedGeometry.resultsHeight).toBeLessThanOrEqual(206);
    expect(cappedGeometry.resultsScrollHeight).toBeGreaterThan(cappedGeometry.resultsHeight);
    expect(cappedGeometry.resultsTransition).toContain("max-height");
    expect(cappedGeometry.resultsOverflow).toBe("auto");

    await input.fill("member1");
    await expect(sheet).toHaveClass(/has-1-options/);
    await expect(sheet.locator(".main-mobile-search-user-row")).toHaveCount(1);
    await expect.poll(async () => sheet.evaluate((node) => node.getBoundingClientRect().height))
      .toBeLessThan(cappedGeometry.sheetHeight - 80);

    for (const query of ["member1", "member2", "member3", "member4"]) {
      await input.fill(query);
      await input.press("Enter");
    }

    await page.locator(".main-mobile-sheet-layer.is-top .main-mobile-scrim").dispatchEvent("click");
    await expect(sheet).toHaveClass(/is-closing/);
    await expect(sheet).toHaveCount(0);
    await page.getByRole("button", { name: "Open Search users" }).dispatchEvent("click");

    await expect(page.getByText("Recent searches", { exact: true })).toBeVisible();
    const recentRows = page.locator(".main-recent-search-row");
    await expect(recentRows).toHaveCount(4);
    await expect(recentRows.nth(0)).toContainText("member4");
    await expect(recentRows.nth(2)).toContainText("member2");

    const topHandle = sheet.locator(".main-mobile-sheet-handle");
    await expect(topHandle).toBeVisible();
    const handlePlacement = await sheet.evaluate((node) => {
      const sheetBox = node.getBoundingClientRect();
      const handleBox = node.querySelector(".main-mobile-sheet-handle")?.getBoundingClientRect();
      return handleBox ? sheetBox.bottom - handleBox.bottom : 999;
    });
    expect(handlePlacement).toBeLessThanOrEqual(12);
    await topHandle.dispatchEvent("touchstart", {
      touches: [{ identifier: 1, clientX: 195, clientY: 290 }],
    });
    await topHandle.dispatchEvent("touchmove", {
      touches: [{ identifier: 1, clientX: 195, clientY: 170 }],
    });
    await topHandle.dispatchEvent("touchend", {
      changedTouches: [{ identifier: 1, clientX: 195, clientY: 170 }],
      touches: [],
    });
    await expect(sheet).toHaveClass(/is-closing/);
    await expect(sheet).toHaveCount(0);
  });

  test("phone inbox is a taller darkened top panel with one-line controls and a smooth click-out exit", async ({ page }) => {
    await preparePhoneFeed(page);
    const inboxEvents = Array.from({ length: 7 }, (_, index) => ({
      id: 7100 + index,
      actor_id: 8100 + index,
      actor_username: `sender${index + 1}`,
      actor_display_name: `Sender ${index + 1}`,
      event_type: index === 0 ? "friend_request_received" : "verse_post_liked",
      status: index === 0 ? "actionable" : "unread",
      message: index === 0 ? "Sender 1 sent you a friend request." : `Sender ${index + 1} liked your Verse post.`,
      bucket: index === 0 ? "requests" : "content",
      source_domain: "main",
      created_at: `2026-09-03T12:${String(50 - index).padStart(2, "0")}:00.000Z`,
    }));
    await page.route("**/rora/main/inbox**", async (route) => {
      const url = new URL(route.request().url());
      const filteredEvents = url.searchParams.get("filter") === "social" ? [] : inboxEvents;
      const body = url.pathname.endsWith("/unread-count")
        ? { count: inboxEvents.length }
        : { events: filteredEvents, unreadCount: inboxEvents.length, hasMore: false, nextCursor: null };
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
    });

    await page.getByRole("button", { name: "Open inbox" }).dispatchEvent("click");
    const panel = page.locator(".main-inbox-overlay.is-mobile-sheet");
    const scrim = page.locator(".main-inbox-mobile-scrim");
    await expect(panel).toHaveClass(/is-visible/);
    await expect(panel.locator(".main-inbox-row")).toHaveCount(7);
    await expect(scrim).toHaveClass(/is-visible/);

    const geometry = await panel.evaluate((node) => {
      const box = node.getBoundingClientRect();
      const toolbar = node.querySelector(".main-inbox-toolbar");
      const tabs = node.querySelector(".main-inbox-tabs");
      const rowActions = node.querySelector(".main-inbox-row-actions");
      const list = node.querySelector(".main-inbox-list");
      const thirdRow = node.querySelectorAll(".main-inbox-row")[2];
      const markAll = node.querySelector(".main-inbox-mark-read");
      return {
        top: box.top,
        height: box.height,
        viewportHeight: window.innerHeight,
        toolbarWrap: toolbar ? window.getComputedStyle(toolbar).flexWrap : "",
        tabsWrap: tabs ? window.getComputedStyle(tabs).flexWrap : "",
        actionsWrap: rowActions ? window.getComputedStyle(rowActions).flexWrap : "",
        tabsWidth: tabs?.getBoundingClientRect().width || 0,
        toolbarWidth: toolbar?.getBoundingClientRect().width || 0,
        thirdRowBottom: thirdRow?.getBoundingClientRect().bottom || 0,
        listBottom: list?.getBoundingClientRect().bottom || 0,
        markAllInHeader: markAll?.parentElement?.classList.contains("main-inbox-head-actions") || false,
      };
    });
    expect(geometry.top).toBeLessThanOrEqual(1);
    expect(geometry.height).toBeLessThanOrEqual(geometry.viewportHeight * 0.72 + 1);
    expect(geometry.height).toBeGreaterThan(geometry.viewportHeight * 0.6);
    expect(geometry.toolbarWrap).toBe("nowrap");
    expect(geometry.tabsWrap).toBe("nowrap");
    expect(geometry.actionsWrap).toBe("nowrap");
    expect(geometry.tabsWidth).toBeGreaterThanOrEqual(geometry.toolbarWidth - 1);
    expect(geometry.thirdRowBottom).toBeLessThanOrEqual(geometry.listBottom + 1);
    expect(geometry.markAllInHeader).toBe(true);
    await expect(scrim).toHaveCSS("background-color", "rgba(0, 0, 0, 0.74)");
    const inboxHandle = panel.locator(".main-inbox-mobile-swipe-handle");
    await expect(inboxHandle).toBeVisible();
    await expect(inboxHandle).toHaveCSS("height", "4px");

    await panel.getByRole("tab", { name: "Social", exact: true }).click();
    await expect(panel.getByText("No social updates.", { exact: true })).toBeVisible();
    await expect.poll(async () => panel.evaluate((node) => node.getBoundingClientRect().height))
      .toBeLessThan(geometry.height - 80);

    await inboxHandle.dispatchEvent("touchstart", {
      touches: [{ identifier: 1, clientX: 195, clientY: 330 }],
    });
    await inboxHandle.dispatchEvent("touchmove", {
      touches: [{ identifier: 1, clientX: 195, clientY: 220 }],
    });
    await inboxHandle.dispatchEvent("touchend", {
      changedTouches: [{ identifier: 1, clientX: 195, clientY: 220 }],
      touches: [],
    });
    await expect(panel).not.toHaveClass(/is-visible/);
    await expect(panel).toHaveCount(0);

    await page.getByRole("button", { name: "Open inbox" }).dispatchEvent("click");
    await expect(panel).toHaveClass(/is-visible/);
    await scrim.dispatchEvent("click");
    await expect(panel).not.toHaveClass(/is-visible/);
    await expect(panel).toHaveCount(0);
  });

  test("a bottom half-sheet swipes down and keeps its exit animation mounted", async ({ page }) => {
    await preparePhoneFeed(page);

    await page.getByRole("button", { name: "Open Friends Corner" }).click();
    const sheet = page.locator(".main-mobile-sheet").filter({ has: page.locator(".main-feed-mobile-friends-sheet") });
    const handle = sheet.locator(".main-mobile-sheet-handle");
    await expect(sheet).toBeVisible();

    await handle.dispatchEvent("touchstart", {
      touches: [{ identifier: 1, clientX: 195, clientY: 360 }],
    });
    await handle.dispatchEvent("touchmove", {
      touches: [{ identifier: 1, clientX: 195, clientY: 500 }],
    });
    await handle.dispatchEvent("touchend", {
      changedTouches: [{ identifier: 1, clientX: 195, clientY: 500 }],
      touches: [],
    });

    await expect(sheet).toHaveClass(/is-closing/);
    await expect(sheet).toHaveCount(0);
  });
});
