// Verse invite in the Rora share sheet — browser evidence.
//
// FIXTURE-ONLY page with every network read stubbed. What this proves that a
// unit test cannot: the sheet renders an INVITE rather than the post-shaped
// fallthrough card (an author it has none of, engagement counts that mean
// nothing about a link), both lanes are present and titled for an invite, the
// external lane holds the real invite URL, and the internal lane sends through
// the invite endpoint rather than the feed share.

import { test, expect } from "@playwright/test";

const HARNESS = "/share-sheet-invite-harness.html";

test.beforeEach(async ({ page }) => {
  await page.goto(HARNESS);
  await page.waitForSelector('[data-role="share-invite-harness"]');
  await page.waitForSelector(".main-share-sheet-invite-preview");
});

test("an invite renders as an invite, never as a post", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });

  await expect(page.locator(".main-share-sheet-invite-preview")).toBeVisible();
  await expect(page.locator(".main-share-sheet-invite-name")).toHaveText("My Spot");
  await expect(page.locator(".main-share-sheet-invite-kicker")).toHaveText("Verse invite");

  // The fallthrough card must not be what rendered.
  await expect(page.locator(".main-share-sheet-post-preview")).toHaveCount(0);
  await expect(page.locator(".main-share-sheet-generic-preview")).not.toContainText("likes");
  await expect(page.locator(".main-share-sheet-generic-preview")).not.toContainText("comments");

  await expect(page.locator(".main-share-sheet-invite-facts")).toContainText("24 people here");
  await expect(page.locator(".main-share-sheet-invite-facts")).toContainText("Expires in 7 days");
  await page.screenshot({ path: "test-results/invite-sheet-1280.png" });
});

test("both lanes are present and titled for an invite", async ({ page }) => {
  const heads = page.locator(".main-share-sheet-generic-lane-head h4");
  await expect(heads).toHaveCount(2);
  await expect(heads.nth(0)).toHaveText("Invite outside Rora");
  await expect(heads.nth(1)).toHaveText("Invite someone on Rora");
});

test("the external lane SHOWS the real invite link, not just a copy button", async ({ page }) => {
  const field = page.locator('[data-role="share-invite-link"]');
  await expect(field).toBeVisible();
  await expect(field).toHaveValue("https://rorasocial.com/join/tok");
  await expect(field).toHaveAttribute("readonly", "");
  await expect(page.locator(".main-share-sheet-copy-btn")).toContainText("Copy invite link");
});

test("the share resolver is never called for an invite", async ({ page }) => {
  const calls = await page.locator(".ssih-log code").allTextContents();
  expect(calls.some((line) => line.includes("/api/share/"))).toBe(false);
  // ...and the friends list IS read, so the internal lane has people in it.
  expect(calls.some((line) => line.includes("/rora/main/friends"))).toBe(true);
});

test("sending to a person posts to the invite endpoint with a recipient", async ({ page }) => {
  await page.locator(".main-share-sheet-friends button").first().click();
  await expect
    .poll(async () => (await page.locator(".ssih-log code").allTextContents()).join("\n"))
    .toContain('POST /verses/236/invites {"recipient_user_id":11');
  // Not the feed share: that needs a friendship and delivers a content card.
  const calls = await page.locator(".ssih-log code").allTextContents();
  expect(calls.some((line) => line.includes("/rora/main/feed/share"))).toBe(false);
});

test("a Verse with no members yet says so; an unknown count says nothing", async ({ page }) => {
  await page.selectOption(".ssih-controls select", "0");
  await expect(page.locator(".main-share-sheet-invite-facts")).toContainText("0 people here");

  await page.selectOption(".ssih-controls select", "1");
  await expect(page.locator(".main-share-sheet-invite-facts")).toContainText("1 person here");

  // `null` and `0` are different answers — an unloaded count must not claim zero.
  await page.selectOption(".ssih-controls select", "null");
  await expect(page.locator(".main-share-sheet-invite-facts")).not.toContainText("people here");
  await expect(page.locator(".main-share-sheet-invite-facts")).toContainText("Expires in 7 days");
});

test("phone: the invite preview fits and both lanes are reachable", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const card = (await page.locator(".main-share-sheet-invite-preview").boundingBox())!;
  expect(card.x).toBeGreaterThanOrEqual(0);
  expect(card.x + card.width).toBeLessThanOrEqual(390);
  await expect(page.locator(".main-share-sheet-generic-lane-head h4")).toHaveCount(2);
  await page.screenshot({ path: "test-results/invite-sheet-390.png" });
});
