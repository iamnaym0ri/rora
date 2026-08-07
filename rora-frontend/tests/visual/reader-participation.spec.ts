// Reader participation presentation proof.
//
// The persistence/authority paths are certified against disposable PostgreSQL
// in backend-logic/tests/readerParticipationPgProof.mjs. This fixture-only
// suite drives the real Reader runtime and verifies the browser contract that
// sits on those authorities: compact profiles, saved-work navigation,
// presence/discussion presentation, and focused long-form reading.

import { expect, test } from "@playwright/test";
import { openReader } from "./reader-stabilization.fixture";

test("own profile edits safely, exposes bounded saves, and restores exact focus", async ({ page }) => {
  await openReader(page, { width: 1280, height: 860 }, "member", {
    profileAvatar: "/reader-fixture-avatar.png?inherited=1",
  });

  const trigger = page.locator(".rd-nav").getByRole("button", { name: "Profile", exact: true });
  await trigger.click();
  const dialog = page.getByRole("dialog", { name: "Reader Guest" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("heading", { name: "Saved works" })).toBeVisible();
  await expect(dialog.getByRole("button", { name: /Marginalia as Method/ })).toBeVisible();
  await expect(dialog.locator(".rd-cpfp img")).toHaveAttribute("src", /inherited=1/);

  await dialog.getByRole("button", { name: "Edit profile" }).click();
  await dialog.getByLabel("Display name").fill("Reader Alias");
  await dialog.locator("#rd-member-avatar").setInputFiles({
    name: "new-reader-avatar.png",
    mimeType: "image/png",
    buffer: Buffer.from("reader-avatar-fixture"),
  });
  await expect(dialog.getByRole("button", { name: "Replace picture" })).toBeEnabled();
  await dialog.getByRole("button", { name: "Save profile" }).click();
  const updated = page.getByRole("dialog", { name: "Reader Alias" });
  await expect(updated).toBeVisible();
  await expect(updated.locator(".rd-cpfp img")).toHaveAttribute("src", /managed=1/);
  await updated.getByRole("button", { name: "Close Reader Alias" }).click();
  await expect(trigger).toBeFocused();

  await trigger.click();
  await page.getByRole("dialog", { name: "Reader Alias" })
    .getByRole("button", { name: /Marginalia as Method/ }).click();
  await expect(page.locator(".rd-readerview h1")).toHaveText("Marginalia as Method");
});

test("the owner mast mutes the redundant Profile control and keeps curator editing", async ({ page }) => {
  await openReader(page, { width: 1280, height: 860 }, "owner");
  const profile = page.locator(".rd-nav").getByRole("button", { name: "Profile", exact: true });
  await expect(profile).toBeDisabled();
  await expect(profile).toHaveClass(/is-muted/);

  await page.locator(".rd-nav").getByRole("button", { name: "Curator", exact: true }).click();
  await expect(page.getByRole("button", { name: "Edit curator profile" })).toBeVisible();
});

test("presence, threaded discussion, member profile entry, and focus reading compose", async ({ page }) => {
  await openReader(page, { width: 1280, height: 860 }, "owner");
  await page.locator(".rd-work-open", { hasText: "Open Methods in Quiet Systems" }).click();

  const reader = page.locator('[data-role="reader-view"]');
  await expect(reader.locator(".rd-presence")).toContainText("Reader Guest, Ada and 1 other actively viewing");
  const discussion = reader.locator('[data-role="reader-discussion"]');
  await expect(discussion).toContainText("A careful first response.");
  await expect(discussion).toContainText("The footnotes make the method clearer.");

  await discussion.getByRole("button", { name: "Reply", exact: true }).click();
  await discussion.getByLabel("Add to the discussion").fill("A bounded reply from the owner.");
  await discussion.getByRole("button", { name: "Publish", exact: true }).click();
  await expect(discussion).toContainText("A bounded reply from the owner.");

  await discussion.getByRole("button", { name: /Reader Guest/ }).click();
  const memberProfile = page.getByRole("dialog", { name: "Reader Guest" });
  await expect(memberProfile).toContainText("Reading alongside the archive.");
  await expect(memberProfile.getByRole("button", { name: "Edit profile" })).toHaveCount(0);
  await memberProfile.getByRole("button", { name: "Close Reader Guest" }).click();

  const focusTrigger = reader.getByRole("button", { name: "Focus", exact: true });
  await focusTrigger.click();
  await expect(reader).toHaveAttribute("role", "dialog");
  await expect(reader).toHaveAttribute("aria-modal", "true");
  await expect(reader.locator(".rd-rv-body")).toHaveCount(1);
  await expect(reader.locator(".rd-rv-related")).toBeHidden();
  await expect(reader.locator(".rd-discussion")).toBeHidden();
  await page.keyboard.press("Escape");
  await expect(reader).not.toHaveAttribute("role", "dialog");
  await expect(focusTrigger).toBeFocused();
});

test("Saved navigation uses the canonical shelf projection", async ({ page }) => {
  await openReader(page, { width: 390, height: 844 }, "owner");
  await page.locator(".rd-nav").getByRole("button", { name: "Saved", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Saved works", exact: true }).first()).toBeVisible();
  const saved = page.locator(".rd-work", { hasText: "Marginalia as Method" });
  await expect(saved).toBeVisible();
  await saved.locator(".rd-work-open").click();
  await expect(page.locator(".rd-readerview h1")).toHaveText("Marginalia as Method");
});
