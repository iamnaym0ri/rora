// Track A / A2c, R1 — the founding badge on the preview surface, at phone and
// desktop width, and the promise that it is absent when the server sent no
// date (which is what a flag-off deployment looks like from the browser).

import { expect, test, type Page } from "@playwright/test";

import { mockAuthenticatedApi, waitForAppReady } from "./helpers";

const SLUG = "salt-line";

function previewBody(foundingAt: string | null) {
  return {
    verse: {
      verse_id: 777,
      slug: SLUG,
      name: "The Salt Line",
      template_key: "editorial_journal",
      visibility: "public",
      status: "active",
      is_predefined: false,
      ...(foundingAt ? { founding_at: foundingAt } : {}),
    },
    showcase: {
      title: "The Salt Line",
      tagline: "Field notes from a changing coast",
      description: "A quiet archive of essays and letters.",
      stats: [{ id: "members", label: "Members", value: "12" }],
    },
    author: { userId: 42, username: "quietbuilder", displayName: "Quiet Builder" },
    access: "full",
  };
}

async function openPreview(page: Page, foundingAt: string | null) {
  await mockAuthenticatedApi(page);
  await page.route(`**/verses/preview/${SLUG}`, (route) => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify(previewBody(foundingAt)),
  }));
  await page.route("**/verses/resolve/**", (route) => route.fulfill({
    status: 200, contentType: "application/json", body: JSON.stringify({ slug: SLUG }),
  }));
  await page.goto(`/main/${SLUG}/preview`);
  await waitForAppReady(page, ".main-verses-section");
}

test.describe("founding badge", () => {
  for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
    test(`renders beside the Verse's name @${viewport.width}`, async ({ page }, testInfo) => {
      await page.setViewportSize(viewport);
      await openPreview(page, "2026-09-22T10:00:00.000Z");

      const badge = page.locator("[data-role='founding-badge']").first();
      await expect(badge).toBeVisible();
      await expect(badge).toHaveText(/Founding/);
      // It says what it is to a screen reader, including the year.
      await expect(badge).toHaveAttribute("aria-label", "Founding community since 2026");

      // It sits beside the title, not on top of it, and never overflows.
      const title = page.locator(".main-verse-hub-title.is-preview-title").first();
      const [badgeBox, titleBox] = [await badge.boundingBox(), await title.boundingBox()];
      expect(badgeBox).not.toBeNull();
      expect(badgeBox!.width).toBeGreaterThan(40);
      expect(badgeBox!.height).toBeLessThan(40);
      expect(badgeBox!.x + badgeBox!.width).toBeLessThanOrEqual(viewport.width);
      expect(titleBox).not.toBeNull();
      const overlaps = badgeBox!.x < titleBox!.x + titleBox!.width
        && badgeBox!.y < titleBox!.y + titleBox!.height
        && titleBox!.y < badgeBox!.y + badgeBox!.height
        && titleBox!.x < badgeBox!.x + badgeBox!.width;
      expect(overlaps).toBe(false);

      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth))
        .toBeLessThanOrEqual(0);
      await page.screenshot({ path: testInfo.outputPath(`founding-badge-${viewport.width}.png`) });
    });
  }

  test("is absent entirely when the server sent no date (the flag-off shape)", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await openPreview(page, null);
    await expect(page.locator(".main-verse-hub-title.is-preview-title").first()).toBeVisible();
    await expect(page.locator("[data-role='founding-badge']")).toHaveCount(0);
    await expect(page.getByText("Founding", { exact: false })).toHaveCount(0);
  });
});
