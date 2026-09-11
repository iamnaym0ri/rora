// parking3 — Mobile logic-parity / bug-bounty pass (Verse Runtime / Channel Hub).
//
// Audit finding: on phone (<=640px) the Channel Hub member rail (region-right),
// command panel, design, and owner-settings strip controls are all CSS-hidden,
// and nothing else fired their intents — so the member roster, command center,
// and owner Design/Verse-settings had NO phone access path while desktop/tablet
// did. parking3 restores parity by adding phone-only entries to the existing
// rooms+channels drawer that fire the SAME existing intents (OPEN_MEMBER_LIST,
// OPEN_COMMAND_PANEL, OPEN_DESIGN_CUSTOMIZE_SHEET, OPEN_VERSE_SETTINGS).
//
// These are logic/operation assertions (not screenshots): visible action,
// tap, resulting overlay/route, role-gated show/hide, no Main dock, no overflow.
// Frontend-only. No backend, no new API, no payload/recipe/contract change.

import { expect, test, Page } from "@playwright/test";
import { mockAuthenticatedApi, waitForAppReady } from "./helpers";
import { mockChannelHubApi, gotoChannelHub, VERSE_FIXTURE } from "./channelHubPhase7Mock";

type Role = "owner" | "member";

// Live members reach the member rail / roster sheet via rawPayload.verse.members
// (populated at hydrate in production). The shared mock's /enter payload omits
// them, so we register a spec-local /enter override (last route wins in
// Playwright) that merges a real roster into the verse object — exactly the
// shape MemberListSheet reads. This is a spec-local fixture override only.
const ROSTER = [
  { id: 9001, subaccount_id: 9001, role: "owner", display_name: "Visual User", avatar_url: "" },
  { id: 9003, subaccount_id: 9003, role: "mod", display_name: "Mod Mae", avatar_url: "" },
  { id: 9002, subaccount_id: 9002, role: "member", display_name: "Guest User", avatar_url: "" },
  { id: 9004, subaccount_id: 9004, role: "member", display_name: "Reader Ray", avatar_url: "" },
];

async function preparePhoneHub(
  page: Page,
  viewport: { width: number; height: number },
  role: Role = "owner",
) {
  await page.setViewportSize(viewport);
  await mockAuthenticatedApi(page);
  await mockChannelHubApi(page, { role });
  const subAccId = role === "owner" ? 9001 : 9002;
  // Spec-local override: include the live roster in the enter payload.
  await page.route("**/verses/enter/**", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        verse: { ...VERSE_FIXTURE, members: ROSTER, owner_user_id: 9001 },
        manifest: VERSE_FIXTURE.manifest,
        subAcc: {
          id: subAccId,
          versetype: "self_verse",
          username: role === "owner" ? "visual_user" : "guest_user",
          membership: { role },
          profiledata: { username: role === "owner" ? "visual_user" : "guest_user", name: role === "owner" ? "Visual User" : "Guest User" },
        },
      }),
    }),
  );
  await gotoChannelHub(page);
  await waitForAppReady(page, ".rora-verse-runtime.is-phone");
}

async function openPhoneDrawer(page: Page) {
  const drawerBtn = page.locator(".v-verse-strip-drawer-btn").first();
  await expect(drawerBtn, "phone strip must expose a drawer toggle").toBeVisible();
  await drawerBtn.click();
  const drawer = page.locator('.v-overlay-panel [data-role="verse-drawer"]').first();
  await expect(drawer).toBeVisible();
  return drawer;
}

async function expectNoHorizontalOverflow(page: Page) {
  const m = await page.evaluate(() => ({
    docClientWidth: document.documentElement.clientWidth,
    docScrollWidth: document.documentElement.scrollWidth,
  }));
  expect(m.docScrollWidth).toBeLessThanOrEqual(m.docClientWidth + 1);
}

test.describe("mobile-logic-parity-verse-runtime", () => {
  test("phone drawer surfaces the member roster (OPEN_MEMBER_LIST) with real rows, read-only", async ({ page }) => {
    await preparePhoneHub(page, { width: 390, height: 844 }, "owner");

    // Member rail is intentionally hidden on phone (Codex/phase-7 behavior preserved).
    await expect(page.locator('.verse-surface[data-region-policy="four_region_chat"] .region-right')).toBeHidden();

    const drawer = await openPhoneDrawer(page);
    const membersBtn = drawer.locator('[data-role="drawer-members"]');
    await expect(membersBtn, "phone drawer must expose a Members entry").toBeVisible();
    await membersBtn.click();

    // The read-only roster sheet opens with grouped, real rows.
    const sheet = page.locator('[data-role="member-list-sheet"]').first();
    await expect(sheet).toBeVisible();
    await expect(sheet.locator('[data-role="member-list-count"]')).toContainText("4 members");
    expect(await sheet.locator('[data-role="member-list-row"]').count()).toBe(4);
    await expect(sheet.locator('[data-group="owners"]')).toBeVisible();
    await expect(sheet.locator('[data-group="mods"]')).toBeVisible();

    // Read-only: no moderation / role-change controls leak into the roster sheet.
    expect(await page.locator('[data-role="member-moderation"]').count()).toBe(0);

    // No Main dock inside the runtime; no horizontal overflow.
    await expect(page.locator(".main-mobile-dock")).toHaveCount(0);
    await expectNoHorizontalOverflow(page);
  });

  test("owner drawer exposes all four utilities (Members, Command, Design, Verse settings)", async ({ page }) => {
    await preparePhoneHub(page, { width: 390, height: 844 }, "owner");
    const drawer = await openPhoneDrawer(page);
    await expect(drawer.locator('[data-role="drawer-members"]')).toBeVisible();
    await expect(drawer.locator('[data-role="drawer-command"]')).toBeVisible();
    await expect(drawer.locator('[data-role="drawer-design"]')).toBeVisible();
    await expect(drawer.locator('[data-role="drawer-settings"]')).toBeVisible();
  });

  test("member drawer exposes only the shared read utilities; owner tools stay role-gated", async ({ page }) => {
    await preparePhoneHub(page, { width: 390, height: 844 }, "member");
    const drawer = await openPhoneDrawer(page);
    await expect(drawer.locator('[data-role="drawer-members"]')).toBeVisible();
    await expect(drawer.locator('[data-role="drawer-command"]')).toBeVisible();
    await expect(drawer.locator('[data-role="drawer-design"]')).toHaveCount(0);
    await expect(drawer.locator('[data-role="drawer-settings"]')).toHaveCount(0);

    // The roster sheet's owner-only Invite must not appear for a member.
    await drawer.locator('[data-role="drawer-members"]').click();
    await expect(page.locator('[data-role="member-list-sheet"]')).toBeVisible();
    await expect(page.locator('[data-role="member-list-invite"]')).toHaveCount(0);
  });

  test("Command Center opens the command panel from the phone drawer", async ({ page }) => {
    await preparePhoneHub(page, { width: 390, height: 844 }, "member");
    const drawer = await openPhoneDrawer(page);
    await drawer.locator('[data-role="drawer-command"]').click();
    await expect(page.locator(".v-command-panel").first()).toBeVisible();
    await expectNoHorizontalOverflow(page);
  });

  test("owner Verse-settings routes to the runtime settings surface on phone", async ({ page }) => {
    await preparePhoneHub(page, { width: 390, height: 844 }, "owner");
    const drawer = await openPhoneDrawer(page);
    await drawer.locator('[data-role="drawer-settings"]').click();
    await expect(page).toHaveURL(/\/verse\/[^/]+\/settings$/);
  });

  test("desktop/tablet unchanged: drawer utilities stay hidden at 700px (rail/strip controls own those ops)", async ({ page }) => {
    // 641–1023px keeps the strip command/design/owner controls + right-tab members,
    // so the phone-only drawer utilities must remain CSS-hidden there.
    await page.setViewportSize({ width: 700, height: 900 });
    await mockAuthenticatedApi(page);
    await mockChannelHubApi(page, { role: "owner" });
    await page.route("**/verses/enter/**", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          verse: { ...VERSE_FIXTURE, members: ROSTER, owner_user_id: 9001 },
          manifest: VERSE_FIXTURE.manifest,
          subAcc: { id: 9001, versetype: "self_verse", username: "visual_user", membership: { role: "owner" }, profiledata: { username: "visual_user", name: "Visual User" } },
        }),
      }),
    );
    await gotoChannelHub(page);
    await page.waitForSelector('.verse-surface[data-region-policy="four_region_chat"]', { timeout: 30000 });

    // Not the phone root.
    await expect(page.locator(".rora-verse-runtime.is-phone")).toHaveCount(0);

    // Open the tablet drawer and confirm the utilities exist in the DOM but are
    // CSS-hidden (so tablet behavior is untouched).
    await page.locator(".v-verse-strip-drawer-btn").first().click();
    const drawer = page.locator('.v-overlay-panel [data-role="verse-drawer"]').first();
    await expect(drawer).toBeVisible();
    await expect(drawer.locator('[data-role="drawer-mobile-utilities"]')).toHaveCount(1);
    await expect(drawer.locator('[data-role="drawer-members"]')).toBeHidden();
  });
});
