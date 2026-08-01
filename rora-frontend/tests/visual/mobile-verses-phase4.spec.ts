import { expect, test, Page } from "@playwright/test";
import {
  mockAuthenticatedApi,
  waitForAppReady,
} from "./helpers";

const PHONE_VIEWPORTS = [
  { width: 360, height: 740 },
  { width: 390, height: 844 },
  { width: 430, height: 932 },
];

const DISCOVER_VERSES = [
  {
    verse_id: 5001,
    slug: "neon-archive",
    name: "Neon Archive",
    template_key: "aesthetic_club",
    tagline: "A visual reference vault.",
    description: "Moodboards, palettes, and reference pulls.",
    visibility: "public",
    is_predefined: false,
  },
  {
    verse_id: 5002,
    slug: "pit-lane",
    name: "Pit Lane",
    template_key: "garage",
    tagline: "Builds, meets, and fitment.",
    description: "Automotive culture and clean builds.",
    visibility: "public",
    is_predefined: false,
  },
  {
    verse_id: 5003,
    slug: "studio-invite",
    name: "Studio Invite",
    template_key: "aesthetic_club",
    tagline: "Invite-only studio space.",
    description: "A gated room for collaborators.",
    visibility: "invite_only",
    is_predefined: false,
  },
];

const OWNED_VERSES = [
  {
    verse_id: 7001,
    slug: "my-aesthetic-room",
    name: "My Aesthetic Room",
    template_key: "aesthetic_club",
    tagline: "My personal visual lane.",
    description: "Everything I am collecting and shipping.",
    created_at: "2026-04-02T10:00:00.000Z",
    last_activity_at: "2026-05-20T10:00:00.000Z",
    member_count: 12,
    room_count: 3,
    total_likes: 48,
  },
  {
    verse_id: 7002,
    slug: "second-room",
    name: "Second Room",
    template_key: "garage",
    tagline: "Side project verse.",
    description: "A smaller owned space.",
    created_at: "2026-03-12T10:00:00.000Z",
    last_activity_at: "2026-05-01T10:00:00.000Z",
    member_count: 4,
    room_count: 1,
    total_likes: 9,
  },
];

async function expectNoHorizontalOverflow(page: Page) {
  const metrics = await page.evaluate(() => {
    const shell = document.querySelector(".main-shell-root");
    const section = document.querySelector(".main-verses-section");
    return {
      docClientWidth: document.documentElement.clientWidth,
      docScrollWidth: document.documentElement.scrollWidth,
      sectionClientWidth: (section as HTMLElement)?.clientWidth || 0,
      sectionScrollWidth: (section as HTMLElement)?.scrollWidth || 0,
      shellClientWidth: (shell as HTMLElement)?.clientWidth || 0,
      shellScrollWidth: (shell as HTMLElement)?.scrollWidth || 0,
    };
  });

  expect(metrics.docScrollWidth).toBeLessThanOrEqual(metrics.docClientWidth + 1);
  expect(metrics.shellScrollWidth).toBeLessThanOrEqual(metrics.shellClientWidth + 1);
  expect(metrics.sectionScrollWidth).toBeLessThanOrEqual(metrics.sectionClientWidth + 1);
}

async function applyVerseHubFixtures(page: Page, { withJoined = true } = {}) {
  // Spec-local overrides registered after mockAuthenticatedApi take precedence
  // (Playwright matches routes in reverse registration order). They give the
  // phone Verse Hub real Joined / Discover / Owned content and guarantee the
  // hub fetch resolves. No backend or shared-helper changes — keeps the
  // desktop/tablet fixtures untouched.
  await page.route("**/rora/main/verses/hub**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(withJoined ? {
        joined: [
          { verseType: "aesthetics", title: "Aesthetics Verse" },
          { verseType: "anime", title: "Anime Verse" },
          { verseType: "car", title: "Car Verse" },
        ],
        recommended: [],
        directory: [],
        settingsContext: {
          defaultVerse: "aesthetics",
          pinnedVerses: ["aesthetics", "anime", "car"],
          favouriteVerses: ["aesthetics"],
        },
      } : {
        joined: [],
        recommended: [],
        directory: [],
        settingsContext: { defaultVerse: "", pinnedVerses: [], favouriteVerses: [] },
      }),
    });
  });

  await page.route("**/rora/main/verses/likes**", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ likes: [] }) });
  });

  await page.route("**/rora/main/verses/metadata**", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ metadata: {} }) });
  });

  await page.route("**/verses/discover**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ verses: DISCOVER_VERSES }),
    });
  });

  await page.route("**/verses/mine**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ owned: OWNED_VERSES }),
    });
  });
}

async function preparePhoneVerses(page: Page, viewport: { width: number; height: number }, { withJoined = true } = {}) {
  await page.setViewportSize(viewport);
  await mockAuthenticatedApi(page, { usePinnedWorkbenchFixture: withJoined });
  await applyVerseHubFixtures(page, { withJoined });

  await page.goto("/main/verses");
  await waitForAppReady(page, ".main-verses-section.is-phone-verses");
  await expect(page.locator(".main-shell-root")).toHaveAttribute("data-main-phone", "true");
  await expect(page.locator(".main-mobile-topbar")).toBeVisible();
  await expect(page.locator(".main-mobile-dock")).toBeVisible();
}

async function cardWidthsFit(page: Page) {
  const cards = page.locator(".main-verses-mobile-card");
  const count = await cards.count();
  for (let i = 0; i < count; i += 1) {
    const widths = await cards.nth(i).evaluate((node) => ({
      cardWidth: node.getBoundingClientRect().width,
      viewportWidth: document.documentElement.clientWidth,
    }));
    expect(widths.cardWidth).toBeLessThanOrEqual(widths.viewportWidth);
  }
}

test.describe("mobile-verses-phase4", () => {
  for (const viewport of PHONE_VIEWPORTS) {
    test(`verses-joined-phone-${viewport.width}x${viewport.height}`, async ({ page }) => {
      await preparePhoneVerses(page, viewport);

      const section = page.locator(".main-verses-section.is-phone-verses");
      await expect(section).toHaveAttribute("data-phone-verse-view", "joined");
      await expect(page.locator(".main-verses-mobile-tabs")).toBeVisible();

      const firstCard = page.locator(".main-verses-mobile-card").first();
      await expect(firstCard).toBeVisible();
      await cardWidthsFit(page);
      await expectNoHorizontalOverflow(page);

      // Primary "Enter" action sits above the bottom dock.
      const enterMetrics = await firstCard.locator(".main-verses-mobile-enter").evaluate((node) => {
        const rect = node.getBoundingClientRect();
        const dock = document.querySelector(".main-mobile-dock")?.getBoundingClientRect();
        return {
          bottom: rect.bottom,
          width: rect.width,
          dockTop: dock?.top || window.innerHeight,
          viewportWidth: document.documentElement.clientWidth,
        };
      });
      expect(enterMetrics.width).toBeLessThanOrEqual(enterMetrics.viewportWidth);
      expect(enterMetrics.bottom).toBeLessThanOrEqual(enterMetrics.dockTop + 1);
    });
  }

  test("discover view opens and is phone-safe", async ({ page }) => {
    await preparePhoneVerses(page, { width: 390, height: 844 });

    await page.getByRole("tab", { name: "Discover" }).click();
    const section = page.locator(".main-verses-section.is-phone-verses");
    await expect(section).toHaveAttribute("data-phone-verse-view", "discover");

    // Browse library shelves render real /verses/discover data as phone cards.
    await expect(page.locator(".main-verses-mobile-shelf").first()).toBeVisible();
    await expect(page.locator(".main-verses-mobile-card").first()).toBeVisible();
    await cardWidthsFit(page);
    await expectNoHorizontalOverflow(page);
  });

  test("owned view opens and is phone-safe", async ({ page }) => {
    await preparePhoneVerses(page, { width: 390, height: 844 });

    await page.getByRole("tab", { name: "Owned" }).click();
    const section = page.locator(".main-verses-section.is-phone-verses");
    await expect(section).toHaveAttribute("data-phone-verse-view", "owned");

    const ownedCards = page.locator(".main-verses-mobile-card");
    await expect(ownedCards.first()).toBeVisible();
    expect(await ownedCards.count()).toBeGreaterThanOrEqual(2);
    await cardWidthsFit(page);
    await expectNoHorizontalOverflow(page);
  });

  test("create entry opens the creator flow phone-safe", async ({ page }) => {
    await preparePhoneVerses(page, { width: 390, height: 844 });

    await page.getByRole("tab", { name: "Create" }).click();
    const panel = page.locator(".vc-root .vc-panel");
    await expect(panel).toBeVisible();

    const widths = await panel.evaluate((node) => ({
      panelWidth: node.getBoundingClientRect().width,
      viewportWidth: document.documentElement.clientWidth,
    }));
    expect(widths.panelWidth).toBeLessThanOrEqual(widths.viewportWidth + 1);
    await expectNoHorizontalOverflow(page);
  });

  test("verse detail sheet opens and closes", async ({ page }) => {
    await preparePhoneVerses(page, { width: 390, height: 844 });

    await page.locator(".main-verses-mobile-card-media").first().click();
    await expect(page.locator(".main-mobile-sheet")).toBeVisible();
    await expect(page.locator(".main-verses-mobile-detail-sheet")).toBeVisible();

    await expect.poll(() => page.locator(".main-mobile-sheet").evaluate((node) => (
      Math.abs(node.getBoundingClientRect().bottom - window.innerHeight)
    ))).toBeLessThanOrEqual(1);

    const sheetMetrics = await page.locator(".main-mobile-sheet").evaluate((node) => {
      const layer = node.closest(".main-mobile-sheet-layer");
      const shell = node.closest(".main-shell-root");
      const scrim = layer?.querySelector(".main-mobile-scrim");
      const topbar = shell?.querySelector(".main-mobile-topbar");
      const dock = shell?.querySelector(".main-mobile-dock");
      const rect = node.getBoundingClientRect();
      const layerRect = layer?.getBoundingClientRect();
      return {
        width: rect.width,
        bottom: rect.bottom,
        viewportWidth: document.documentElement.clientWidth,
        viewportHeight: window.innerHeight,
        layerTop: layerRect?.top,
        layerBottom: layerRect?.bottom,
        layerZ: Number.parseInt(window.getComputedStyle(layer!).zIndex || "0", 10),
        topbarZ: Number.parseInt(window.getComputedStyle(topbar!).zIndex || "0", 10),
        dockZ: Number.parseInt(window.getComputedStyle(dock!).zIndex || "0", 10),
        scrimBackground: scrim ? window.getComputedStyle(scrim).backgroundColor : "",
        portaledToShell: layer?.parentElement === shell,
      };
    });
    expect(sheetMetrics.width).toBeLessThanOrEqual(sheetMetrics.viewportWidth + 1);
    expect(sheetMetrics.bottom).toBeCloseTo(sheetMetrics.viewportHeight, 0);
    expect(sheetMetrics.layerTop).toBeCloseTo(0, 0);
    expect(sheetMetrics.layerBottom).toBeCloseTo(sheetMetrics.viewportHeight, 0);
    expect(sheetMetrics.layerZ).toBeGreaterThan(sheetMetrics.topbarZ);
    expect(sheetMetrics.layerZ).toBeGreaterThan(sheetMetrics.dockZ);
    expect(sheetMetrics.scrimBackground).toBe("rgba(0, 0, 0, 0.7)");
    expect(sheetMetrics.portaledToShell).toBe(true);

    await page.getByRole("button", { name: "Close", exact: true }).click();
    await expect(page.locator(".main-verses-mobile-detail-sheet")).toHaveCount(0);
  });

  test("verse action sheet opens and closes", async ({ page }) => {
    await preparePhoneVerses(page, { width: 390, height: 844 });

    await page.getByRole("button", { name: /More actions for/ }).first().click();
    await expect(page.locator(".main-mobile-sheet")).toBeVisible();
    await expect(page.locator(".main-mobile-action-list")).toBeVisible();
    await expect(page.locator(".main-mobile-action-row").first()).toBeVisible();

    await page.getByRole("button", { name: "Cancel" }).click();
    await expect(page.locator(".main-mobile-action-list")).toHaveCount(0);
  });

  test("joined empty state is dock-safe", async ({ page }) => {
    await preparePhoneVerses(page, { width: 360, height: 740 }, { withJoined: false });

    const empty = page.locator(".main-verses-mobile-empty");
    await expect(empty).toBeVisible();
    await expectNoHorizontalOverflow(page);

    const metrics = await empty.evaluate((node) => {
      const rect = node.getBoundingClientRect();
      const dock = document.querySelector(".main-mobile-dock")?.getBoundingClientRect();
      return {
        bottom: rect.bottom,
        dockTop: dock?.top || window.innerHeight,
      };
    });
    expect(metrics.bottom).toBeLessThanOrEqual(metrics.dockTop + 1);
  });

  test("entering a verse uses existing main-to-verse navigation", async ({ page }) => {
    await preparePhoneVerses(page, { width: 390, height: 844 });

    await page.locator(".main-verses-mobile-card .main-verses-mobile-enter").first().click();
    await page.waitForURL("**/verse/**", { timeout: 15000 });
    expect(page.url()).toContain("/verse/");
  });
});
