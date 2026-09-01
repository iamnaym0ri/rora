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
          author: {
            userId: 42,
            username: "quietbuilder",
            displayName: "Quiet Builder",
            avatarUrl: null,
            description: "I make focused creative spaces.",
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
    await expect(page.getByRole("button", { name: "Exit Preview" })).toBeVisible();

    const preview = page.locator(".main-verse-preview-page.is-shell-embedded");
    const hero = page.locator(".main-verse-hero-column.is-preview-page");
    const rail = page.locator(".main-myverses-showcaseRail.is-preview-page");
    const ownerControls = page.getByText("Owner controls later", { exact: true });
    const railSwitch = page.getByRole("button", { name: "Show structure and controls" });
    await expect(page.getByText("Verse details", { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Quiet Builder" })).toBeVisible();
    await expect(page.getByText("I make focused creative spaces.", { exact: true })).toBeVisible();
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

  test("Joined and My Verses carousels commit each direction on the first click", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await mockAuthenticatedApi(page);
    const pixel = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=", "base64");
    await page.route("**/hero-*.png", async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 450));
      await route.fulfill({ status: 200, contentType: "image/png", body: pixel });
    });
    await page.route("**/rora/main/verses/hub**", (route) => route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        joined: [
          { verseId: 901, verseType: "first-room", templateKey: "aesthetic_club", slug: "first-room", title: "First Room", image: "/hero-one.png", description: "First description", isPredefined: false },
          { verseId: 902, verseType: "second-room", templateKey: "aesthetic_club", slug: "second-room", title: "Second Room", image: "/hero-two.png", description: "Second description", isPredefined: false },
        ],
        recommended: [],
        directory: [],
        settingsContext: {},
      }),
    }));
    await page.route("**/verses/mine**", (route) => route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        owned: [
          { verse_id: 903, slug: "owned-one", name: "Owned One", template_key: "aesthetic_club", showcase: { heroImageUrl: "/hero-owned-one.png" } },
          { verse_id: 904, slug: "owned-two", name: "Owned Two", template_key: "aesthetic_club", showcase: { heroImageUrl: "/hero-owned-two.png" } },
        ],
      }),
    }));

    await page.goto("/main/verses");
    await waitForAppReady(page, ".main-verses-section");
    const joinedShell = page.locator(".main-verse-hub-grid .main-hero-shell");
    await expect(joinedShell.locator(".main-hero-media-layer.is-current")).toHaveAttribute("style", /hero-one\.png/, { timeout: 2000 });
    await joinedShell.getByRole("button", { name: "Next verse" }).click();
    await expect(joinedShell.locator(".main-hero-media-layer.is-current")).toHaveAttribute("style", /hero-two\.png/, { timeout: 200 });
    await joinedShell.getByRole("button", { name: "Previous verse" }).click();
    await expect(joinedShell.locator(".main-hero-media-layer.is-current")).toHaveAttribute("style", /hero-one\.png/, { timeout: 200 });

    await page.getByRole("button", { name: "My Verses", exact: true }).click();
    const ownedShell = page.locator(".main-myverses-panel .main-hero-shell");
    await expect(ownedShell.locator(".main-hero-media-layer.is-current")).toHaveAttribute("style", /hero-owned-one\.png/, { timeout: 2000 });
    await ownedShell.getByRole("button", { name: "Next verse" }).click();
    await expect(ownedShell.locator(".main-hero-media-layer.is-current")).toHaveAttribute("style", /hero-owned-two\.png/, { timeout: 200 });
  });

  test("library uses recipe identity and the updated chrome", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await mockAuthenticatedApi(page);
    await page.route("**/rora/main/verses/hub**", (route) => route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ joined: [], recommended: [], directory: [], settingsContext: {} }),
    }));
    await page.route("**/verses/discover**", (route) => route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        verses: [
          { verse_id: 951, slug: "switchboard", name: "Switchboard", template_key: "aesthetic_club", recipe_key: "channel_hub", visibility: "public", is_predefined: false },
          { verse_id: 952, slug: "quiet-reader", name: "Quiet Reader", template_key: "aesthetic_club", recipe_key: "reader", visibility: "public", is_predefined: false },
        ],
      }),
    }));

    await page.goto("/main/verses");
    await waitForAppReady(page, ".main-verses-section");
    await page.getByRole("button", { name: "Browse Library" }).click();
    await expect(page.getByText("The Verse Library", { exact: true })).toBeVisible();
    await expect(page.locator(".main-verse-library-cardBadge").filter({ hasText: "Channel Hub" }).first()).toBeVisible();
    await expect(page.locator(".main-verse-library-cardBadge").filter({ hasText: "Reader" }).first()).toBeVisible();
    await expect(page.locator(".main-verse-library-cardBadge").filter({ hasText: "Aesthetic Club" })).toHaveCount(0);
  });
});
