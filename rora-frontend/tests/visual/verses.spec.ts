import { expect, test } from "@playwright/test";
import {
  DESKTOP_VIEWPORTS,
  expectBackdropBlur,
  mockAuthenticatedApi,
  snapshotName,
  stabilizeForScreenshot,
  waitForAppReady,
} from "./helpers";

test.describe("visual-verses", () => {
  for (const viewport of DESKTOP_VIEWPORTS) {
    test(`verses-${viewport.width}x${viewport.height}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await mockAuthenticatedApi(page);

      await page.goto("/app");
      await waitForAppReady(page, ".main-shell-root");

      await page.getByRole("button", { name: "Verse Hub" }).click();
      await expect(page.locator(".main-shell-watermark span")).toHaveText("Verse Hub", { timeout: 20000 });
      await expectBackdropBlur(page, [".main-verse-recommendation-column", ".main-hero-description-overlay", ".main-top-left"]);
      await stabilizeForScreenshot(page);

      await expect(page).toHaveScreenshot(snapshotName("verses", viewport.width, viewport.height), {
        fullPage: true,
        animations: "disabled",
      });
    });
  }

  test("embedded verse preview moves product details into the right rail", async ({ page }) => {
    await page.setViewportSize({ width: 1920, height: 900 });
    await mockAuthenticatedApi(page, { usePinnedWorkbenchFixture: true });
    await page.route("**/verses/preview/aesthetics", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          verse: {
            verse_id: 501,
            slug: "aesthetics",
            name: "Aesthetics Verse",
            template_key: "aesthetics",
            is_predefined: true,
          },
          showcase: {
            title: "Aesthetics Verse",
            tagline: "Curate your visual identity",
            description: "A visual-first lane for style studies, moodboards, and aesthetic culture.",
            stats: [
              { id: "members", label: "Members", value: "28" },
              { id: "rooms", label: "Rooms", value: "3" },
              { id: "likes", label: "Public likes", value: "69" },
              { id: "activity", label: "Activity", value: "Jun 18, 12:38 AM" },
            ],
          },
          viewer: { authenticated: true, cta: "enter" },
          product: {
            blockMode: "predefined",
            verseTypeLiteral: "predefined",
            archetype: "aesthetic_club",
            styleProfile: "gallery_dark",
            defaultSurface: "feed",
            capabilities: { boards: true, discoveryRail: true, rooms: true },
            surfaces: ["feed", "boards", "rooms", "profile"],
            regionPolicy: { layout: "three_region" },
            behaviors: [
              { id: "feed.sort", policy: { defaultSort: "trending" } },
              { id: "community.pace", policy: { mode: "threaded" } },
            ],
            supportAttachment: {
              services: [
                {
                  id: "safety",
                  label: "Safety",
                  attached: true,
                  roraAuthority: "required",
                  ownerInteraction: "configure",
                  implementationStatus: "active",
                },
              ],
            },
          },
        }),
      });
    });

    await page.goto("/main/aesthetics/preview");
    await waitForAppReady(page, ".main-verse-preview-page.is-shell-embedded");
    await expect(page.locator(".main-top-create-btn")).toContainText("Post");

    const preview = page.locator(".main-verse-preview-page.is-shell-embedded");
    const hero = page.locator(".main-verse-hero-column.is-preview-page");
    const rail = page.locator(".main-myverses-showcaseRail.is-preview-page");
    const ownerControls = page.getByText("Owner controls later", { exact: true });
    const railSwitch = page.getByRole("button", { name: "Show structure and controls" });
    await expect(page.getByText("Verse details", { exact: true })).toBeVisible();
    await expect(ownerControls).toBeHidden();
    expect(await railSwitch.evaluate((element) => ({
      width: element.getBoundingClientRect().width,
      height: element.getBoundingClientRect().height,
    }))).toEqual({ width: 44, height: 44 });
    const heroBefore = await hero.boundingBox();
    const railBefore = await rail.boundingBox();
    const previewBefore = await preview.evaluate((element) => ({
      clientHeight: element.clientHeight,
      scrollHeight: element.scrollHeight,
    }));
    await railSwitch.click();
    await expect(page.getByText("Structure & controls", { exact: true })).toBeVisible();
    await expect(page.getByText("Domain structure", { exact: true })).toBeVisible();

    expect(await hero.boundingBox()).toEqual(heroBefore);
    expect(await rail.boundingBox()).toEqual(railBefore);
    expect(await preview.evaluate((element) => ({
      clientHeight: element.clientHeight,
      scrollHeight: element.scrollHeight,
    }))).toEqual(previewBefore);

    const productSlide = page.locator(".main-verse-preview-railProductPage");
    const productSlideMetrics = await productSlide.evaluate((element) => ({
      clientHeight: element.clientHeight,
      scrollHeight: element.scrollHeight,
    }));
    expect(productSlideMetrics.scrollHeight).toBeGreaterThan(productSlideMetrics.clientHeight);
    await productSlide.evaluate((element) => element.scrollTo({ top: element.scrollHeight }));
    await expect.poll(() => productSlide.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
    await expect(ownerControls).toBeVisible();
    expect(await preview.evaluate((element) => element.scrollTop)).toBe(0);
    await page.getByRole("button", { name: "Show verse details" }).click();
    await expect(page.getByText("Verse details", { exact: true })).toBeVisible();
  });
});
