import { expect, test } from "@playwright/test";
import { mockAuthenticatedApi, waitForAppReady } from "./helpers";

test("Overview opens the Verse invite sheet in Main without entering the Verse", async ({ page }) => {
  await mockAuthenticatedApi(page, {
    useDefaultTabletFeed: true,
    useDefaultTabletMessages: true,
  });

  const verseId = 236;
  const subaccountId = 9101;
  await page.route("**/rora/main/overview/poll**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        cockpit: {
          visible: [{
            id: subaccountId,
            verseId,
            verseKey: "aesthetic_club",
            verseName: "Quiet Machines",
            displaySlot: 0,
            isDefault: true,
            isPinned: true,
            state: "active",
            profileData: { username: "visual_user", displayName: "Visual User" },
          }],
          overflow: [],
          deactivated: [],
        },
        mainUnreadCount: 0,
        membershipPayloads: {
          [verseId]: {
            version: 2,
            available: true,
            verseId,
            slug: "quiet-machines",
            recipeKey: "reader",
            recipeLabel: "Reader",
            templateKey: "aesthetic_club",
            isPredefined: false,
            identity: {
              name: "Quiet Machines",
              tagline: "Notes on systems",
              visibility: "public",
              accentColor: "#e6c857",
            },
            viewer: {
              role: "owner",
              standing: "active",
              isDefault: true,
              isPinned: true,
              subaccount: null,
            },
            surfaces: { profile: false, feed: true, activity: true },
            facts: [{ key: "members", label: "Members", value: 4 }],
            headline: { members: 4, content: 8, contentLabel: "Entries" },
            details: [
              { key: "your-role", label: "Your role", value: "Owner" },
              { key: "members", label: "Members", value: 4 },
            ],
            attention: [],
            controls: [{ key: "invite", label: "Invite people", primary: false }],
          },
        },
      }),
    });
  });

  let inviteCreates = 0;
  await page.route(`**/verses/${verseId}/invites`, async (route) => {
    inviteCreates += 1;
    expect(route.request().method()).toBe("POST");
    expect(route.request().postDataJSON()).toMatchObject({ expires_in_days: 7 });
    await route.fulfill({
      status: 201,
      contentType: "application/json",
      body: JSON.stringify({
        token: "overview-seven-day-token",
        invite_url: "http://127.0.0.1:4173/join/overview-seven-day-token",
        expires_at: "2026-09-03T00:00:00.000Z",
      }),
    });
  });

  await page.goto("/main/overview");
  await waitForAppReady(page, ".main-cockpit-orbit");
  await page.getByRole("button", { name: "Invite people" }).click();

  await expect(page).toHaveURL(/\/main\/overview$/);
  await expect(page.getByRole("dialog").getByRole("heading", { name: "Invite people to this Verse" })).toBeVisible();
  await expect(page.locator(".main-share-sheet-invite-name")).toHaveText("Quiet Machines");
  await expect(page.locator(".main-share-sheet-link-field")).toHaveValue(/\/join\/overview-seven-day-token$/);
  expect(inviteCreates).toBe(1);
});

test("Overview Enter and identity icon stay neutral until the green interaction state", async ({ page }) => {
  await mockAuthenticatedApi(page, { usePinnedWorkbenchFixture: true });

  const verseId = 236;
  await page.route("**/rora/main/overview/poll**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        cockpit: {
          visible: [{
            id: 9101,
            verseId,
            verseKey: "aesthetic_club",
            verseName: "Quiet Machines",
            displaySlot: 0,
            isDefault: true,
            isPinned: true,
            state: "active",
          }],
          overflow: [],
          deactivated: [],
        },
        mainUnreadCount: 0,
        membershipPayloads: {
          [verseId]: {
            version: 2,
            available: true,
            verseId,
            slug: "quiet-machines",
            recipeKey: "reader",
            recipeLabel: "Reader",
            templateKey: "aesthetic_club",
            isPredefined: false,
            identity: { name: "Quiet Machines", tagline: "Notes on systems", visibility: "public" },
            viewer: {
              role: "owner",
              standing: "active",
              isDefault: true,
              isPinned: true,
              subaccount: {
                id: 9101,
                username: "visual_user",
                displayName: "Visual User",
                isPublicFace: true,
                hasIdentity: true,
              },
            },
            surfaces: { profile: true, feed: true, activity: true },
            facts: [{ key: "members", label: "Members", value: 4 }],
            details: [],
            attention: [],
            controls: [{ key: "enter", label: "Enter", primary: true }],
          },
        },
      }),
    });
  });

  await page.goto("/main/overview");
  await waitForAppReady(page, ".main-vmw");

  const enter = page.locator('.main-vmw-control[data-control="enter"]');
  const identityIcon = page.locator('.main-vmw-identity-block[data-public-face="true"] .main-vmw-section-icon');
  await expect(enter).toBeVisible();
  await expect(identityIcon).toBeVisible();

  const neutral = await Promise.all([enter, identityIcon].map((locator) => locator.evaluate((node) => {
    const style = getComputedStyle(node);
    return { background: style.backgroundColor, border: style.borderColor, color: style.color };
  })));
  expect(neutral[0].background).toBe("rgb(5, 5, 6)");
  expect(JSON.stringify(neutral)).not.toContain("150, 190, 255");
  expect(JSON.stringify(neutral)).not.toContain("116, 180, 223");

  await enter.hover();
  const interactive = await enter.evaluate((node) => {
    const match = getComputedStyle(node).borderColor.match(/[\d.]+/g)?.map(Number) || [];
    return { red: match[0] || 0, green: match[1] || 0, blue: match[2] || 0 };
  });
  expect(interactive.green).toBeGreaterThan(interactive.red);
  expect(interactive.green).toBeGreaterThan(interactive.blue);
});
