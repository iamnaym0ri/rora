import { expect, test } from "@playwright/test";
import { mockAuthenticatedApi, waitForAppReady } from "./helpers";

// Synthetic HTTP only. This is website integration evidence, not a phone or
// natural-expiry claim. Legacy APIs/data remain server compatibility surfaces.
// Live deployment checks load only public website documents/assets. The normal
// fixture routes registered by each test take precedence over this deny rule.
test.beforeEach(async ({ page }) => {
  if (process.env.STEP0_LIVE !== "1") return;
  await page.route("**/*", route => {
    const req = route.request(), url = new URL(req.url());
    if (req.method() === "GET" && url.origin === "https://rorasocial.com"
      && (req.isNavigationRequest() || ["script", "stylesheet", "image", "font"].includes(req.resourceType()))) return route.continue();
    return route.abort("blockedbyclient");
  });
  await page.routeWebSocket(/.*/, socket => socket.close());
});

for (const viewport of [{ width: 390, height: 844 }, { width: 900, height: 1100 }, { width: 1440, height: 900 }]) {
  test(`retired Main entry points and reachable Settings logout at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await mockAuthenticatedApi(page, { usePinnedWorkbenchFixture: true, useDefaultTabletFeed: true });
    for (const path of ["/main/verses", "/main/overview", "/main/feed"]) {
      await page.goto(path);
      await waitForAppReady(page, ".main-shell-root");
      await expect(page.getByRole("button", { name: "Create on Main", exact: true })).toHaveCount(0);
      await expect(page.locator(".main-top-create-btn")).toHaveCount(0);
      await expect(page.locator(".main-composer-overlay")).toHaveCount(0);
    }
    if (viewport.width < 600) {
      await page.getByRole("button", { name: "Open menu", exact: true }).click();
      const menu = page.getByRole("dialog", { name: "Menu", exact: true });
      await expect(menu).toBeVisible();
      await expect(menu.getByRole("button", { name: /Log out|Create on Main/ })).toHaveCount(0);
      await menu.getByRole("button", { name: "Settings", exact: true }).click();
      await expect(page).toHaveURL(/\/settings$/);
    } else {
      await page.goto("/settings");
    }
    await expect(page.locator(".main-settings-head-logout")).toBeVisible();
  });
}

test("Verse creation stays reachable and profile offers no retired Main posts entry", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockAuthenticatedApi(page, { usePinnedWorkbenchFixture: true });
  await page.goto("/main/verses");
  await waitForAppReady(page, ".main-shell-root");
  await expect(page.getByRole("tab", { name: "Create", exact: true })).toBeVisible();
  await page.getByRole("tab", { name: "Create", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Create your new Verse!", exact: true })).toBeVisible();
  // The common shell helper supplies no profile response. Supply this existing
  // self-profile contract explicitly before testing its action sheet.
  await page.route("**/rora/main/profile/**", async route => {
    const path = new URL(route.request().url()).pathname;
    const body = path.includes("/resolve/")
      ? { userId: 1001, canonicalUsername: "visual_user", isPrivate: false }
      : path.endsWith("/activity") ? { items: [] } : {
        core: { userId: 1001, username: "visual_user", name: "Visual User", bio: "Synthetic fixture", profileVisibility: "public" },
        banner: {}, presence: {}, viewerRelation: "self", friends: { totalCount: 0, friends: [] },
        publicCounts: { subaccountCount: 0, joinedVerseCount: 0, contentCount: 0 }, subaccounts: [],
        content: { hasMore: false, nextCursor: null, items: [] }, savedContent: { hasMore: false, nextCursor: null, items: [] }, activity: {},
      };
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
  });
  await page.goto("/profile/visual_user");
  await waitForAppReady(page, ".main-profile-section");
  await page.getByRole("button", { name: "More profile actions", exact: true }).click();
  await expect(page.getByRole("button", { name: "Main posts", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Account settings", exact: true })).toBeVisible();
});

test("inbox r2 opening is read-only and expiry waits for a renewed explicit action", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockAuthenticatedApi(page, { usePinnedWorkbenchFixture: true });
  const posts: Array<{ path: string; body: any }> = [];
  let lists = 0;
  const counts = { activity: 0, messages: 10, count: 10 };
  await page.route("**/rora/main/inbox/v2**", async route => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    const json = (body: unknown, status = 200) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
    if (req.method() === "POST") {
      posts.push({ path, body: req.postDataJSON() });
      return posts.length === 1 ? json({ code: "inbox_snapshot_expired" }, 409) : json({ version: 2, account: 1001, updated: true });
    }
    if (path.endsWith("/unread-count")) return json({ version: 2, account: 1001, ...counts });
    lists++;
    return json({ version: 2, account: 1001, counts, snapshotToken: `fixture-snapshot-${lists}`, hasMore: false, nextCursor: null, events: [{
      id: "dm:2", itemKind: "conversation", activityId: "200", event_type: "direct_message_received", bucket: "social", status: "unread",
      created_at: "2026-10-05T22:00:00.123456Z", unreadCount: 10, countLabel: "9+", acknowledged: false,
      conversation: { id: "2", kind: "dm", title: "@visible_peer", avatar: null },
      actor_id: 2002, actor_username: "visible_peer", actor_display_name: "Visible Peer", actor_pfp: null,
      identityState: "available", senderSummary: { senders: [{ id: 2002, username: "visible_peer", name: "Visible Peer", avatar: null, state: "available" }], senderCount: 1 },
      nav_target: { route: "messages", threadId: "2" }, body_preview: null,
    }] });
  });
  await page.goto("/main/verses");
  await waitForAppReady(page, ".main-shell-root");
  await page.getByRole("button", { name: /^Open inbox/ }).click();
  const row = page.locator(".main-inbox-row").filter({ hasText: "Visible Peer" });
  await expect(row).toHaveCount(1);
  await expect(row).toContainText("@visible_peer");
  await expect(row).toContainText("9+ new messages");
  expect(posts).toHaveLength(0);
  await row.getByRole("button", { name: "Mark read", exact: true }).click();
  await expect.poll(() => lists).toBeGreaterThan(1);
  await expect(page.getByText(/Your inbox was out of date/)).toBeVisible();
  await page.waitForTimeout(700);
  expect(posts).toHaveLength(1);
  expect(posts[0].body).toEqual({ snapshotToken: "fixture-snapshot-1", itemIds: ["dm:2"] });
  await row.getByRole("button", { name: "Mark read", exact: true }).click();
  await expect.poll(() => posts.length).toBe(2);
  expect(posts[1].body.snapshotToken).not.toBe(posts[0].body.snapshotToken);
});
