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
    slug: "car",
    name: "Car Verse",
    template_key: "car",
    tagline: "Builds, meets, and fitment.",
    description: "Automotive culture and clean builds.",
    visibility: "public",
    is_predefined: true,
  },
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
    is_default: true,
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
    is_favourite: true,
  },
  {
    verse_id: 7003,
    slug: "third-room",
    name: "Third Room",
    template_key: "reader",
    tagline: "Newest side project.",
    description: "A third owned space.",
    created_at: "2026-03-15T10:00:00.000Z",
    last_activity_at: "2026-05-02T10:00:00.000Z",
    member_count: 2,
    room_count: 1,
    total_likes: 3,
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
  // phone Verse Hub real Joined / Library / Owned content and guarantee the
  // hub fetch resolves. No backend or shared-helper changes — keeps the
  // desktop/tablet fixtures untouched.
  const favouriteVerseKeys = new Set<string>(["car"]);
  const favouriteVerseIds = new Set<number>([7002, 5002]);
  let favouriteVerseOrder = ["verse:5002", "verse:7002", "predefined:car"];

  await page.route("**/rora/main/verses/hub**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(withJoined ? {
        joined: [
          { verseType: "aesthetics", title: "Aesthetic Verse" },
          { verseType: "garage", verse_id: 5002, slug: "pit-lane", title: "Pit Lane", is_predefined: false, isFavourite: favouriteVerseIds.has(5002) },
          { verseType: "anime", verseId: 4002, isPredefined: true, title: "Anime Verse", isFavourite: favouriteVerseKeys.has("anime") },
          { verseType: "car", title: "Car Verse", isFavourite: favouriteVerseKeys.has("car") },
        ],
        recommended: [],
        directory: [],
        settingsContext: {
          defaultVerse: "aesthetics",
          pinnedVerses: ["aesthetics", "anime", "car"],
          favouriteVerses: [...favouriteVerseKeys],
          favouriteVerseIds: [...favouriteVerseIds],
          favouriteVerseOrder,
        },
      } : {
        joined: [],
        recommended: [],
        directory: [],
        settingsContext: { defaultVerse: "", pinnedVerses: [], favouriteVerses: [] },
      }),
    });
  });

  const likedPredefinedVerses = new Set<string>();
  const likedVerseInstances = new Set<number>([7002]);

  await page.route("**/rora/main/verses/likes**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        likes: [
          ...[...likedPredefinedVerses].map((verse_key) => ({ verse_key, kind: "predefined" })),
          ...[...likedVerseInstances].map((verse_id) => ({ verse_id, kind: "instance" })),
        ],
      }),
    });
  });

  await page.route("**/rora/main/verses/like", async (route) => {
    const payload = route.request().postDataJSON() as { verseKey?: string };
    const verseKey = String(payload?.verseKey || "");
    const liked = !likedPredefinedVerses.has(verseKey);
    if (liked) likedPredefinedVerses.add(verseKey);
    else likedPredefinedVerses.delete(verseKey);
    await new Promise((resolve) => setTimeout(resolve, 120));
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ liked, likeCount: liked ? 1 : 0 }) });
  });

  await page.route("**/rora/main/profile/verses/*/like", async (route) => {
    const match = route.request().url().match(/\/profile\/verses\/(\d+)\/like/);
    const verseId = Number(match?.[1]);
    const liked = !likedVerseInstances.has(verseId);
    if (liked) likedVerseInstances.add(verseId);
    else likedVerseInstances.delete(verseId);
    await new Promise((resolve) => setTimeout(resolve, 120));
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ liked, likeCount: liked ? 1 : 0 }) });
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
      body: JSON.stringify({
        owned: OWNED_VERSES.map((verse) => ({
          ...verse,
          is_favourite: favouriteVerseIds.has(verse.verse_id),
        })),
      }),
    });
  });

  await page.route("**/rora/main/verses/favourite", async (route) => {
    const payload = route.request().postDataJSON() as { verseType?: string; verseId?: number };
    const verseId = Number(payload?.verseId);
    const hasVerseId = Number.isFinite(verseId) && verseId > 0;
    const verseKey = String(payload?.verseType || "").toLowerCase();
    const token = hasVerseId ? `verse:${verseId}` : `predefined:${verseKey}`;
    const favourited = hasVerseId ? !favouriteVerseIds.has(verseId) : !favouriteVerseKeys.has(verseKey);
    if (hasVerseId) {
      if (favourited) favouriteVerseIds.add(verseId);
      else favouriteVerseIds.delete(verseId);
    } else if (favourited) favouriteVerseKeys.add(verseKey);
    else favouriteVerseKeys.delete(verseKey);
    favouriteVerseOrder = favourited
      ? [token, ...favouriteVerseOrder.filter((value) => value !== token)]
      : favouriteVerseOrder.filter((value) => value !== token);
    await new Promise((resolve) => setTimeout(resolve, 160));
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        favourited,
        favouriteVerses: [...favouriteVerseKeys],
        favouriteVerseIds: [...favouriteVerseIds],
        favouriteVerseOrder,
      }),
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
      await expect(page.locator(".main-mobile-title-copy > p")).toHaveText("Rora.Joined");
      await expect(page.locator(".main-verses-mobile-head")).toHaveCount(0);

      const firstCard = page.locator(".main-verses-mobile-card").first();
      await expect(firstCard).toBeVisible();
      expect(await page.locator(".main-verses-mobile-card .main-verses-mobile-icon.is-like").count())
        .toBe(await page.locator(".main-verses-mobile-card").count());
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

      const sectionGeometry = await section.evaluate((node) => {
        const rect = node.getBoundingClientRect();
        const shellBackdrop = node.closest(".main-shell-root")?.querySelector(".main-shell-bg-stack");
        return {
          left: rect.left,
          right: rect.right,
          width: rect.width,
          viewportWidth: window.innerWidth,
          radius: getComputedStyle(node).borderRadius,
          shellBackdropVisible: shellBackdrop ? getComputedStyle(shellBackdrop).display !== "none" : false,
        };
      });
      expect(sectionGeometry.left).toBeLessThanOrEqual(1);
      expect(sectionGeometry.right).toBeGreaterThanOrEqual(sectionGeometry.viewportWidth - 1);
      expect(sectionGeometry.width).toBeGreaterThanOrEqual(sectionGeometry.viewportWidth - 1);
      expect(sectionGeometry.radius).toBe("0px");
      expect(sectionGeometry.shellBackdropVisible).toBe(false);

      const tabRail = page.locator(".main-verses-mobile-tabs");
      const railStyles = await tabRail.evaluate((node) => ({
        radius: getComputedStyle(node).borderRadius,
        activeRadius: getComputedStyle(node.querySelector(".main-verses-mobile-tab")!).borderRadius,
        transition: getComputedStyle(node, "::before").transitionProperty,
      }));
      expect(railStyles.radius).toBe("999px");
      expect(railStyles.activeRadius).toBe("999px");
      expect(railStyles.transition).toContain("transform");

      const cardTitles = await page.locator(".main-verses-mobile-card-copy strong").allTextContents();
      expect(cardTitles[0]).toContain("Aesthetic Verse");
      expect(cardTitles[1]).toContain("Pit Lane");
      expect(cardTitles[2]).toContain("Car Verse");
      expect(cardTitles[3]).toContain("Anime Verse");
      const defaultChip = firstCard.locator(".main-verses-mobile-chip.is-default");
      const chipStyle = await defaultChip.evaluate((node) => {
        const style = getComputedStyle(node);
        return {
          borderColor: style.borderTopColor,
          background: style.backgroundColor,
          backdrop: style.backdropFilter || style.webkitBackdropFilter,
        };
      });
      expect(chipStyle.borderColor).not.toBe("rgba(0, 0, 0, 0)");
      expect(chipStyle.background).not.toBe("rgb(107, 240, 168)");
      expect(chipStyle.backdrop).toContain("blur(12px)");
      const favouriteChip = page.locator(".main-verses-mobile-chip.is-fav").first();
      const favouriteStyle = await favouriteChip.evaluate((node) => ({
        borderWidth: getComputedStyle(node).borderTopWidth,
        background: getComputedStyle(node).backgroundColor,
        backdrop: getComputedStyle(node).backdropFilter || getComputedStyle(node).webkitBackdropFilter,
        iconWidth: node.querySelector("svg")?.getBoundingClientRect().width || 0,
      }));
      expect(favouriteStyle.borderWidth).toBe("0px");
      expect(favouriteStyle.background).toBe("rgba(0, 0, 0, 0)");
      expect(favouriteStyle.backdrop).toBe("none");
      expect(favouriteStyle.iconWidth).toBeGreaterThanOrEqual(19);

      const likeButton = firstCard.locator(".main-verses-mobile-icon.is-like");
      await expect(likeButton).toBeVisible();
      await expect(likeButton).toHaveAccessibleName(/Like .*Aesthetic Verse/);
      await likeButton.click();
      await expect(likeButton).toHaveAttribute("aria-pressed", "true");
      await expect(firstCard.locator(".main-verses-mobile-chip.is-like")).toBeVisible();
      const likedStyle = await firstCard.locator(".main-verses-mobile-chip.is-like").evaluate((node) => ({
        color: getComputedStyle(node).color,
        borderWidth: getComputedStyle(node).borderTopWidth,
        background: getComputedStyle(node).backgroundColor,
        backdrop: getComputedStyle(node).backdropFilter || getComputedStyle(node).webkitBackdropFilter,
      }));
      expect(likedStyle.color).toBe("rgb(255, 48, 79)");
      expect(likedStyle.borderWidth).toBe("0px");
      expect(likedStyle.background).toBe("rgba(0, 0, 0, 0)");
      expect(likedStyle.backdrop).toBe("none");

      const animeCard = page.locator(".main-verses-mobile-card").filter({ hasText: "Anime Verse" });
      const animeFavouriteRequest = page.waitForRequest((request) => (
        request.url().includes("/rora/main/verses/favourite")
        && request.method() === "POST"
        && request.postDataJSON()?.verseType === "anime"
      ));
      await animeCard.getByRole("button", { name: "Favourite verse" }).click();
      expect((await animeFavouriteRequest).postDataJSON()?.verseId).toBeUndefined();
      const reorderedTitles = await page.locator(".main-verses-mobile-card-copy strong").allTextContents();
      expect(reorderedTitles[0]).toContain("Aesthetic Verse");
      expect(reorderedTitles[1]).toContain("Anime Verse");
      expect(reorderedTitles[2]).toContain("Pit Lane");
      expect(reorderedTitles[3]).toContain("Car Verse");
      await expect(page.locator(".main-verses-mobile-card").nth(1).locator(".main-verses-mobile-chip.is-fav")).toBeVisible();

      // Predefined rows can still carry a database id. Their favourite must
      // remain key-scoped, and removing it must leave the favourite group
      // immediately instead of waiting for the delayed response/refetch.
      await page.locator(".main-verses-mobile-card").nth(1).getByRole("button", { name: "Unfavourite verse" }).click();
      const unfavouritedTitles = await page.locator(".main-verses-mobile-card-copy strong").allTextContents();
      expect(unfavouritedTitles[0]).toContain("Aesthetic Verse");
      expect(unfavouritedTitles[1]).toContain("Pit Lane");
      expect(unfavouritedTitles[2]).toContain("Car Verse");
      expect(unfavouritedTitles[3]).toContain("Anime Verse");
    });
  }

  test("discover view opens and is phone-safe", async ({ page }) => {
    await preparePhoneVerses(page, { width: 390, height: 844 });

    await page.getByRole("tab", { name: "Library" }).click();
    const section = page.locator(".main-verses-section.is-phone-verses");
    await expect(section).toHaveAttribute("data-phone-verse-view", "discover");
    await expect(page.locator(".main-mobile-title-copy > p")).toHaveText("Rora.VerseLibrary");
    await expect(page.locator(".main-verses-mobile-head")).toHaveCount(0);
    await expect(page.getByText("The Verse Library", { exact: true })).toHaveCount(0);
    await expect(page.getByText("Template or recipe", { exact: true })).toHaveCount(0);
    // The template filter is a round top bar button between search and the
    // inbox, with the native select stretched invisibly over it.
    const libraryFilter = page.locator(".main-mobile-topbar-actions .main-verses-topbar-filter");
    await expect(libraryFilter).toHaveClass(/is-visible/);
    await expect(libraryFilter.locator("select")).toBeEnabled();
    const filterGeometry = () => page.locator(".main-mobile-topbar-actions").evaluate((row) => {
      const rect = (selector: string) => row.querySelector(selector)?.getBoundingClientRect();
      const search = rect('[aria-label^="Open Search"]');
      const filter = rect(".main-verses-topbar-filter");
      const select = rect(".main-verses-topbar-filter select");
      const inbox = rect(".main-mobile-inbox-btn");
      const title = document.querySelector(".main-mobile-title-copy > p")?.getBoundingClientRect();
      if (!search || !filter || !select || !inbox || !title) return null;
      return {
        width: Math.round(filter.width),
        height: Math.round(filter.height),
        ordered: search.right <= filter.left && filter.right <= inbox.left,
        selectCovers: Math.abs(select.width - filter.width) <= 1 && Math.abs(select.height - filter.height) <= 1,
        titleClear: title.right <= search.left,
      };
    });
    await expect.poll(filterGeometry).toEqual({ width: 40, height: 40, ordered: true, selectCovers: true, titleClear: true });

    // Browse library shelves render real /verses/discover data as phone cards.
    const firstShelf = page.locator(".main-verses-mobile-shelf").first();
    await expect(firstShelf).toBeVisible();
    const shelfControls = firstShelf.locator(".main-verses-mobile-shelf-controls");
    await expect(shelfControls).toBeVisible();
    await expect(shelfControls.locator(".main-verses-mobile-shelf-dots span").first()).toHaveClass(/is-active/);
    await firstShelf.getByRole("button", { name: /Next .* verse/ }).click();
    await expect(shelfControls.locator(".main-verses-mobile-shelf-dots span").nth(1)).toHaveClass(/is-active/);
    await firstShelf.getByRole("button", { name: /Previous .* verse/ }).click();
    await expect(shelfControls.locator(".main-verses-mobile-shelf-dots span").first()).toHaveClass(/is-active/);
    await expect.poll(async () => firstShelf.evaluate((shelf) => {
      const title = shelf.querySelector(".main-verses-mobile-shelf-head h4")?.getBoundingClientRect();
      const card = shelf.querySelector(".main-verses-mobile-card")?.getBoundingClientRect();
      return title && card ? Math.abs(title.left - card.left) : 999;
    })).toBeLessThanOrEqual(1);
    await expect(page.locator(".main-verses-mobile-card").first()).toBeVisible();
    const shelfTitleSize = await firstShelf.locator(".main-verses-mobile-shelf-head h4").evaluate((node) => (
      Number.parseFloat(getComputedStyle(node).fontSize)
    ));
    expect(shelfTitleSize).toBeGreaterThanOrEqual(16);
    const shelfCards = firstShelf.locator(".main-verses-mobile-card");
    await expect(shelfCards.first().locator(".main-verses-mobile-icon.is-like")).toBeVisible();
    await expect(shelfCards.first().locator(".main-verses-mobile-card-copy strong")).toContainText("Pit Lane");
    await expect(shelfCards.first().getByRole("button", { name: "Unfavourite verse" })).toBeVisible();
    const pitLaneCard = shelfCards.filter({ hasText: "Pit Lane" });
    await pitLaneCard.getByRole("button", { name: "Unfavourite verse" }).click();
    await expect(pitLaneCard.getByRole("button", { name: "Favourite verse" })).toBeEnabled();
    const unfavouritedLibraryTitles = await shelfCards.locator(".main-verses-mobile-card-copy strong").allTextContents();
    expect(unfavouritedLibraryTitles[0]).toContain("Neon Archive");
    expect(unfavouritedLibraryTitles[1]).toContain("Pit Lane");
    await pitLaneCard.getByRole("button", { name: "Favourite verse" }).click();
    const reorderedLibraryTitles = await shelfCards.locator(".main-verses-mobile-card-copy strong").allTextContents();
    expect(reorderedLibraryTitles[0]).toContain("Pit Lane");
    expect(reorderedLibraryTitles[1]).toContain("Neon Archive");
    expect(await page.locator(".main-verses-mobile-card .main-verses-mobile-icon.is-like").count())
      .toBe(await page.locator(".main-verses-mobile-card").count());
    const shelfGeometry = await shelfCards.evaluateAll((nodes) => nodes.slice(0, 2).map((node) => {
      const rect = node.getBoundingClientRect();
      return { left: rect.left, right: rect.right, width: rect.width, viewportWidth: window.innerWidth };
    }));
    const shelfTitleLeft = await firstShelf.locator(".main-verses-mobile-shelf-head h4").evaluate((node) => (
      node.getBoundingClientRect().left
    ));
    expect(Math.abs(shelfTitleLeft - shelfGeometry[0].left)).toBeLessThanOrEqual(1);
    expect(shelfGeometry[0].width).toBeGreaterThanOrEqual(shelfGeometry[0].viewportWidth * 0.94);
    expect(shelfGeometry[0].width).toBeLessThanOrEqual(shelfGeometry[0].viewportWidth * 0.96);
    expect(shelfGeometry[1].left).toBeLessThan(shelfGeometry[1].viewportWidth);
    expect(await page.locator(".main-verses-mobile-stage").evaluate((node) => getComputedStyle(node).animationName))
      .toBe("main-verses-mobile-stage-in");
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
    expect(await ownedCards.count()).toBeGreaterThanOrEqual(3);
    expect(await page.locator(".main-verses-mobile-card .main-verses-mobile-icon.is-like").count())
      .toBe(await ownedCards.count());
    const ownedTitles = await page.locator(".main-verses-mobile-card-copy strong").allTextContents();
    expect(ownedTitles[0]).toContain("My Aesthetic Room");
    expect(ownedTitles[1]).toContain("Second Room");
    await expect(ownedCards.first().locator(".main-verses-mobile-chip.is-default")).toBeVisible();
    await expect(ownedCards.nth(1).locator(".main-verses-mobile-chip.is-fav")).toBeVisible();
    await expect(ownedCards.nth(1).getByRole("button", { name: "Unlike Second Room" })).toHaveAttribute("aria-pressed", "true");
    const overlayPositions = await ownedCards.nth(1).evaluate((card) => {
      const heart = card.querySelector(".main-verses-mobile-chip.is-like")?.getBoundingClientRect();
      const star = card.querySelector(".main-verses-mobile-chip.is-fav")?.getBoundingClientRect();
      return { heartRight: heart?.right || 0, starLeft: star?.left || 0 };
    });
    expect(overlayPositions.heartRight).toBeLessThanOrEqual(overlayPositions.starLeft);
    const thirdCard = ownedCards.filter({ hasText: "Third Room" });
    await thirdCard.getByRole("button", { name: "Favourite verse" }).click();
    const reorderedOwnedTitles = await page.locator(".main-verses-mobile-card-copy strong").allTextContents();
    expect(reorderedOwnedTitles[0]).toContain("My Aesthetic Room");
    expect(reorderedOwnedTitles[1]).toContain("Third Room");
    expect(reorderedOwnedTitles[2]).toContain("Second Room");
    await expect(page.locator(".main-mobile-title-copy > p")).toHaveText("Rora.Owned 3");
    await expect(page.locator(".main-verses-mobile-head")).toHaveCount(0);
    // The Library filter folds away off the Library.
    const foldedFilter = page.locator(".main-mobile-topbar-actions .main-verses-topbar-filter");
    await expect(foldedFilter).not.toHaveClass(/is-visible/);
    await expect(foldedFilter.locator("select")).toBeDisabled();
    await expect.poll(() => foldedFilter.evaluate((node) => Math.round(node.getBoundingClientRect().width))).toBe(0);
    await cardWidthsFit(page);
    await expectNoHorizontalOverflow(page);
  });

  test("verse search follows the active Joined, Library, and Owned scope", async ({ page }) => {
    await preparePhoneVerses(page, { width: 390, height: 844 });

    const openSearch = async (label: string) => {
      await page.getByRole("button", { name: `Open ${label}` }).click();
      await expect(page.locator(".main-mobile-search-sheet")).toBeVisible();
      return page.locator(".main-mobile-search-sheet").getByPlaceholder(label);
    };
    const closeSearch = async () => {
      await page.locator(".main-mobile-search-sheet").getByRole("button", { name: "Close", exact: true }).dispatchEvent("click");
      await expect(page.locator(".main-mobile-search-sheet")).toHaveCount(0);
    };

    let searchInput = await openSearch("Search your joined verses");
    await expect(page.getByText("Search your joined verses.", { exact: true })).toBeVisible();
    await searchInput.fill("Anime");
    await expect(page.locator(".main-mobile-search-verse-card").getByText("Anime Verse", { exact: true })).toBeVisible();
    await expect(page.getByText("Neon Archive", { exact: true })).toHaveCount(0);
    await closeSearch();

    await page.getByRole("tab", { name: "Library" }).click();
    searchInput = await openSearch("Search the Verse Library");
    await expect(page.getByText("Search every verse on Rora.", { exact: true })).toBeVisible();
    await searchInput.fill("Neon");
    await expect(page.locator(".main-mobile-search-verse-card").getByText("Neon Archive", { exact: true })).toBeVisible();
    await expect(page.getByText("Anime Verse", { exact: true })).toHaveCount(0);
    await closeSearch();

    await page.getByRole("tab", { name: "Owned" }).click();
    searchInput = await openSearch("Search your owned verses");
    await expect(page.getByText("Search the verses you own.", { exact: true })).toBeVisible();
    await searchInput.fill("Second");
    await expect(page.locator(".main-mobile-search-verse-card").getByText("Second Room", { exact: true })).toBeVisible();
    await expect(page.getByText("Neon Archive", { exact: true })).toHaveCount(0);
  });

  test("create entry opens the creator flow phone-safe", async ({ page }) => {
    await preparePhoneVerses(page, { width: 390, height: 844 });

    await page.getByRole("tab", { name: "Create" }).click();
    const panel = page.getByRole("dialog", { name: "Create your new verse" });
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
    await expect(page.locator(".main-verse-detail-sheet")).toBeVisible();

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

    // 2.2.19l (owner, 20 Nov): the overlay has no X; a tap outside it closes it.
    await page.locator(".main-mobile-scrim").click({ position: { x: 20, y: 20 } });
    await expect(page.locator(".main-verse-detail-sheet")).toHaveCount(0);
  });

  test("verse action sheet opens and closes", async ({ page }) => {
    await preparePhoneVerses(page, { width: 390, height: 844 });

    await page.getByRole("button", { name: /More actions for/ }).first().click();
    await expect(page.locator(".main-mobile-sheet")).toBeVisible();
    await expect(page.locator(".main-mobile-action-list")).toBeVisible();
    await expect(page.locator(".main-mobile-action-row").first()).toBeVisible();
    await expect(page.getByRole("button", { name: "Preview verse", exact: true })).toBeVisible();

    await page.getByRole("button", { name: "Cancel" }).click();
    await expect(page.locator(".main-mobile-action-list")).toHaveCount(0);
  });

  test("joined and owned preview actions return to the exact source section", async ({ page }) => {
    await preparePhoneVerses(page, { width: 390, height: 844 });

    await page.getByRole("button", { name: /More actions for .*Aesthetic Verse/ }).click();
    await page.getByRole("button", { name: "Preview verse", exact: true }).click();
    await expect(page).toHaveURL(/\/main\/aesthetics\/preview$/);
    await page.getByRole("dialog").getByRole("button", { name: "Close", exact: true }).click();
    await page.getByRole("button", { name: "Back to Verse Hub" }).click();
    await expect(page.locator(".main-verses-section.is-phone-verses")).toHaveAttribute("data-phone-verse-view", "joined");

    await page.getByRole("tab", { name: "Owned" }).click();
    await expect(page.getByText("Owned Verses: 3", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "More actions for My Aesthetic Room" }).click();
    await page.getByRole("button", { name: "Preview verse", exact: true }).click();
    await expect(page).toHaveURL(/\/main\/my-aesthetic-room\/preview$/);
    await page.getByRole("dialog").getByRole("button", { name: "Close", exact: true }).click();
    await page.getByRole("button", { name: "Back to Owned Verses" }).click();
    await expect(page.locator(".main-verses-section.is-phone-verses")).toHaveAttribute("data-phone-verse-view", "owned");
    await expect(page.getByRole("tab", { name: "Owned" })).toHaveAttribute("aria-selected", "true");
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
