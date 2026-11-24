import { expect, test, type Route } from "@playwright/test";
import { mockAuthenticatedApi, stabilizeForScreenshot, waitForAppReady } from "./helpers";

const json = (route: Route, body: unknown) => route.fulfill({
  status: 200,
  contentType: "application/json",
  body: JSON.stringify(body),
});

test("Your Verses and Join Manager use one selected-Verse action workspace", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 1600, height: 1000 });
  await mockAuthenticatedApi(page);

  await page.route("**/rora/main/verses/settings-root**", (route) => json(route, {
    verseSystem: {},
    meta: { version: 1, updatedAt: "2026-09-01T12:00:00.000Z" },
  }));
  await page.route("**/rora/main/verses/joined-list**", (route) => json(route, {
    joined: [
      { verseId: 101, subaccountId: 9001, verseKey: "aesthetic_club", name: "Tagged Joined Verse", isDefault: true, isPinned: true },
      { verseId: 102, subaccountId: 9002, verseKey: "reader", name: "Plain Joined Verse" },
    ],
    defaultVerseId: 101,
    pinnedVerseIds: [101],
    favouriteVerseIds: [],
  }));
  await page.route("**/rora/main/cockpit**", (route) => json(route, {
    visible: [
      {
        id: 9001,
        verseId: 101,
        verseKey: "aesthetic_club",
        verseName: "Tagged Joined Verse",
        profileData: { username: "tagged" },
        isBacker: true,
        showBackerBadge: true,
      },
    ],
    overflow: [],
  }));
  await page.route("**/verses/mine**", (route) => json(route, {
    owned: [
      { verse_id: 201, name: "Tagged Owned Verse", slug: "tagged-owned", visibility: "invite_only", author_description: "Existing note" },
      { verse_id: 202, name: "Plain Owned Verse", slug: "plain-owned", visibility: null, author_description: "" },
    ],
  }));
  await page.route("**/verses/archived**", (route) => json(route, {
    verses: [{ verse_id: 203, name: "Archived Owned Verse", slug: "archived-owned", status: "archived" }],
  }));

  await page.goto("/verse-settings");
  await waitForAppReady(page, ".main-verse-root-shell");
  await stabilizeForScreenshot(page);

  const owned = page.locator("#verse-settings-verse-lifecycle");
  await owned.scrollIntoViewIfNeeded();
  await expect(owned.locator(".main-verse-settings-choice-workspace")).toHaveCount(1);
  await expect(owned.locator(".main-verse-settings-joined-row")).toHaveCount(0);
  const ownedSelect = owned.getByRole("combobox", { name: "Verse" });
  await expect(ownedSelect.locator("option")).toHaveCount(3);
  await expect(owned.locator(".main-verse-settings-choice-tags")).toContainText("invite only");
  await expect(owned.getByLabel("Author description")).toHaveValue("Existing note");
  await expect(owned.getByRole("button", { name: "Archive", exact: true })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("your-verses-workspace.png") });

  await ownedSelect.selectOption("active:202");
  await expect(owned.locator(".main-verse-settings-choice-tags")).toHaveCount(0);
  await expect(owned.getByLabel("Author description")).toHaveValue("");
  await owned.getByRole("button", { name: "Archive", exact: true }).click();
  await expect(owned.getByRole("button", { name: "Confirm archive" })).toBeVisible();
  await expect(owned.getByRole("button", { name: "Cancel" })).toBeVisible();

  await ownedSelect.selectOption("archived:203");
  await expect(owned.locator(".main-verse-settings-choice-tags")).toContainText("Archived");
  await expect(owned.getByRole("button", { name: "Restore" })).toBeVisible();
  await expect(owned.getByLabel("Author description")).toHaveCount(0);

  const joined = page.locator("#verse-settings-joined-manager");
  await joined.scrollIntoViewIfNeeded();
  await expect(joined.locator(".main-verse-settings-choice-workspace")).toHaveCount(1);
  await expect(joined.locator(".main-verse-settings-joined-row")).toHaveCount(0);
  const joinedSelect = joined.getByRole("combobox", { name: "Joined Verse" });
  await expect(joinedSelect.locator("option")).toHaveCount(2);
  await expect(joined.locator(".main-verse-settings-choice-tags")).toContainText("Default");
  await expect(joined.locator(".main-verse-settings-choice-tags")).toContainText("Pinned");
  // Release 2.2.19z: the backer badge is gone, so even a backer's row has no badge tag and no badge switch.
  await expect(joined.locator(".main-verse-settings-choice-tags")).not.toContainText("Backer badge");
  await expect(joined.getByRole("button", { name: /Show Backer Badge/ })).toHaveCount(0);
  await expect(joined.getByRole("button", { name: "Leave" })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("join-manager-workspace.png") });

  await joinedSelect.selectOption("id:102");
  await expect(joined.locator(".main-verse-settings-choice-tags")).toHaveCount(0);
  await expect(joined.getByRole("button", { name: /Show Backer Badge/ })).toHaveCount(0);
  await joined.getByRole("button", { name: "Leave" }).click();
  await expect(page.getByRole("heading", { name: "Leave Verse" })).toBeVisible();

  const workspaces = page.locator(".main-verse-settings-choice-workspace");
  const geometry = await workspaces.evaluateAll((nodes) => nodes.map((node) => {
    const rect = node.getBoundingClientRect();
    const select = node.querySelector("select")?.getBoundingClientRect();
    const actions = node.querySelector(".main-verse-settings-choice-actions")?.getBoundingClientRect();
    return {
      height: rect.height,
      selectInside: Boolean(select && select.left >= rect.left && select.right <= rect.right),
      actionsInside: Boolean(actions && actions.left >= rect.left && actions.right <= rect.right),
    };
  }));
  expect(geometry.every((row) => row.height > 60 && row.selectInside && row.actionsInside)).toBe(true);

  await testInfo.attach("verse-settings-single-row-managers-1600x1000", {
    body: await page.screenshot(),
    contentType: "image/png",
  });

  await page.getByRole("button", { name: "Close" }).click();
  await page.setViewportSize({ width: 820, height: 1180 });
  await owned.scrollIntoViewIfNeeded();
  const tabletGeometry = await page.locator(".main-verse-settings-choice-workspace").evaluateAll((nodes) => ({
    documentClientWidth: document.documentElement.clientWidth,
    documentScrollWidth: document.documentElement.scrollWidth,
    workspaces: nodes.map((node) => {
      const rect = node.getBoundingClientRect();
      const select = node.querySelector("select")?.getBoundingClientRect();
      const actions = node.querySelector(".main-verse-settings-choice-actions")?.getBoundingClientRect();
      return {
        insideViewport: rect.left >= 0 && rect.right <= document.documentElement.clientWidth,
        selectInside: Boolean(select && select.left >= rect.left && select.right <= rect.right),
        actionsInside: Boolean(actions && actions.left >= rect.left && actions.right <= rect.right),
      };
    }),
  }));
  expect(tabletGeometry.documentScrollWidth).toBeLessThanOrEqual(tabletGeometry.documentClientWidth + 1);
  expect(tabletGeometry.workspaces.every((row) => row.insideViewport && row.selectInside && row.actionsInside)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath("verse-manager-workspaces-820x1180.png") });

  await page.setViewportSize({ width: 390, height: 844 });
  await owned.scrollIntoViewIfNeeded();
  const compactGeometry = await page.locator(".main-verse-settings-choice-workspace").evaluateAll((nodes) => ({
    documentClientWidth: document.documentElement.clientWidth,
    documentScrollWidth: document.documentElement.scrollWidth,
    workspaces: nodes.map((node) => {
      const rect = node.getBoundingClientRect();
      const select = node.querySelector("select")?.getBoundingClientRect();
      const actions = node.querySelector(".main-verse-settings-choice-actions")?.getBoundingClientRect();
      return {
        insideViewport: rect.left >= 0 && rect.right <= document.documentElement.clientWidth,
        selectInside: Boolean(select && select.left >= rect.left && select.right <= rect.right),
        actionsInside: Boolean(actions && actions.left >= rect.left && actions.right <= rect.right),
      };
    }),
  }));
  expect(compactGeometry.documentScrollWidth).toBeLessThanOrEqual(compactGeometry.documentClientWidth + 1);
  expect(compactGeometry.workspaces.every((row) => row.insideViewport && row.selectInside && row.actionsInside)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath("verse-manager-workspaces-390x844.png") });
});
