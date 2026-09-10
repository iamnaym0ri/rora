import { expect, test, type Page } from "@playwright/test";
import { mockAuthenticatedApi, waitForAppReady } from "./helpers";

const MUTUAL_FRIEND = {
  userId: 3001,
  username: "mutual_one",
  displayName: "Mutual One",
  profilePicture: "",
  presenceStatus: "offline",
};

const SAVED_MEDIA = "data:image/svg+xml;charset=UTF-8,%3Csvg xmlns='http://www.w3.org/2000/svg' width='480' height='720' viewBox='0 0 480 720'%3E%3Crect width='480' height='720' fill='%2306090d'/%3E%3Ccircle cx='240' cy='300' r='150' fill='%237d284d'/%3E%3C/svg%3E";

function savedItems() {
  return [{
    id: 8801,
    contentId: 7701,
    contentType: "post",
    sourceVerseKey: "aesthetics",
    titleSnapshot: "Saved portrait study",
    savedAt: "2026-08-20T12:00:00.000Z",
    navTarget: { params: { slug: "aesthetics" } },
    mediaSnapshot: {
      packet: {
        packetId: "saved-profile-7701",
        verse: { verseKey: "aesthetics", verseName: "Aesthetics Verse", slug: "aesthetics" },
        content: { contentId: 7701, contentType: "post", authorUsername: "visual_artist", authorPfp: "" },
        packetType: "media",
        renderVariant: "standard",
        payload: {
          text: "Saved portrait study",
          mediaPresentation: { contentKind: "image", mediaItems: [{ url: SAVED_MEDIA, kind: "image" }] },
          stats: { likeCount: 4, commentCount: 1, shareCount: 0 },
          actions: [
            { key: "like", endpoint: "/rora/main/feed/posts/7701/like", active: false },
            { key: "save", active: true },
          ],
        },
        meta: { authorUserId: 1001, createdAt: "2026-08-19T12:00:00.000Z" },
      },
    },
  }, {
    id: 8802,
    contentId: 7702,
    contentType: "post",
    sourceVerseKey: "reader",
    titleSnapshot: "On-Call Notebooks, 2009–2024",
    savedAt: "2026-08-21T12:00:00.000Z",
    navTarget: { params: { slug: "quiet-reader", recipeKey: "reader" } },
    mediaSnapshot: {
      packet: {
        packetId: "saved-profile-reader-7702",
        verse: { verseKey: "reader", verseName: "Quiet Reader", slug: "quiet-reader", recipeKey: "reader" },
        content: { contentId: 7702, contentType: "post", authorUsername: "essayist", authorPfp: "" },
        packetType: "post",
        renderVariant: "standard",
        payload: {
          text: "This is an index rather than an essay. The same six failures recur, wearing different technology each decade.",
          extra: { recipeContent: { title: "On-Call Notebooks, 2009–2024", topic: "Practice" } },
          stats: { likeCount: 0, commentCount: 0, shareCount: 0 },
          actions: [{ key: "save", active: true }],
        },
        meta: { authorUserId: 1002, createdAt: "2026-08-21T12:00:00.000Z" },
      },
    },
  }];
}

function verseItems(count = 8) {
  return Array.from({ length: count }, (_, index) => ({
    id: 2100 + index,
    verseId: 2100 + index,
    slug: `profile-return-${index}`,
    name: `Profile Return ${index}`,
    description: "A Verse used to verify profile preview return behavior.",
    tagline: "A quiet room for long-form work and careful notes.",
    templateKey: "reader",
    recipeKey: "reader",
    visibility: "public",
    createdAt: `2026-08-${String(20 - index).padStart(2, "0")}T12:00:00.000Z`,
    publication: { audience: "public", followsVerseVisibility: true, status: "published" },
    heroImageUrl: "",
    backgroundImageUrl: "",
    stats: { likeCount: index, commentCount: 0, shareCount: 0, memberCount: 1, viewerLiked: false },
    commentPreview: [],
  }));
}

function profilePayload({ self = false, emptyMutual = false, username = "", contentItems = null, savedContentItems = null } = {}) {
  const items = self ? (Array.isArray(contentItems) ? contentItems : verseItems()) : [];
  const resolvedUsername = username || (self ? "visual_user" : "profile_owner");
  return {
    core: {
      userId: self ? 1001 : 2050,
      username: resolvedUsername,
      name: self ? "Visual User" : "Profile Owner",
      bio: "Profile privacy and return-state fixture.",
      profilePicture: "",
      profileVisibility: "public",
    },
    banner: { bannerPicture: "", backgroundImage: "" },
    presence: { status: "offline", lastActiveAt: null },
    viewerRelation: self ? "self" : "outsider",
    friends: self
      ? { totalCount: 0, friends: [] }
      : emptyMutual
        ? { totalCount: 0, friends: [] }
        : { totalCount: 1, friends: [MUTUAL_FRIEND] },
    publicCounts: { subaccountCount: 0, joinedVerseCount: 0, contentCount: items.length },
    subaccounts: [],
    content: {
      mode: "content",
      contentModel: "profile_verse_library_v1",
      items,
      hasMore: false,
      nextCursor: null,
    },
    savedContent: { mode: "saved", items: Array.isArray(savedContentItems) ? savedContentItems : [], hasMore: false, nextCursor: null },
    activity: {},
  };
}

async function mockProfile(page: Page, { self = false, emptyMutual = false, username = "", contentItems = null, savedContentItems = null } = {}) {
  const resolvedUsername = username || (self ? "visual_user" : "profile_owner");
  const userId = self ? 1001 : 2050;
  await page.route("**/rora/main/profile/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.includes("/profile/resolve/")) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ userId, canonicalUsername: resolvedUsername, isPrivate: false }),
      });
    }
    if (path.endsWith("/activity")) {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ items: [] }) });
    }
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(profilePayload({ self, emptyMutual, username: resolvedUsername, contentItems, savedContentItems })),
    });
  });
}

async function prepareProfile(
  page: Page,
  viewport: { width: number; height: number },
  { self = false, emptyMutual = false, username = "", contentItems = null, savedContentItems = null } = {},
) {
  const resolvedUsername = username || (self ? "visual_user" : "profile_owner");
  await page.setViewportSize(viewport);
  await mockAuthenticatedApi(page);
  await mockProfile(page, { self, emptyMutual, username: resolvedUsername, contentItems, savedContentItems });
  await page.goto(`/profile/${resolvedUsername}`);
  await waitForAppReady(page, ".main-profile-section");
}

test.describe("profile preview return and mutual-friend privacy", () => {
  for (const self of [true, false]) {
    test(`phone ${self ? "own" : "other"} profile keeps Verse and Saved empty states the same height`, async ({ page }) => {
      await prepareProfile(page, { width: 390, height: 844 }, { self, contentItems: [] });
      const stream = page.locator(".main-profile-stream-shell");
      const empty = stream.locator(".main-profile-library-empty");
      await expect(empty).toContainText("No Verses in this library yet.");

      const readGeometry = () => stream.evaluate((node) => {
        const streamRect = node.getBoundingClientRect();
        const emptyNode = node.querySelector(".main-profile-library-empty") as HTMLElement;
        const emptyRect = emptyNode.getBoundingClientRect();
        const messageRect = emptyNode.querySelector("p")!.getBoundingClientRect();
        return {
          streamHeight: streamRect.height,
          emptyHeight: emptyRect.height,
          horizontalCenterDelta: Math.abs((messageRect.left + messageRect.width / 2) - (streamRect.left + streamRect.width / 2)),
          verticalCenterDelta: Math.abs((messageRect.top + messageRect.height / 2) - (streamRect.top + streamRect.height / 2)),
        };
      });
      const verses = await readGeometry();
      await page.locator(".main-profile-tabs button", { hasText: "Saved" }).click();
      await expect(empty).toContainText("No saved Verse content.");
      const saved = await readGeometry();
      expect(Math.abs(verses.streamHeight - saved.streamHeight)).toBeLessThanOrEqual(1);
      expect(Math.abs(verses.emptyHeight - saved.emptyHeight)).toBeLessThanOrEqual(1);
      for (const geometry of [verses, saved]) {
        expect(geometry.streamHeight).toBeGreaterThanOrEqual(274);
        expect(Math.abs(geometry.emptyHeight - geometry.streamHeight)).toBeLessThanOrEqual(2);
        expect(geometry.horizontalCenterDelta).toBeLessThanOrEqual(1);
        expect(geometry.verticalCenterDelta).toBeLessThanOrEqual(1);
      }
    });
  }

  test("phone Verse cards keep identity, copy, actions, and comments in their compact layout", async ({ page }) => {
    await prepareProfile(page, { width: 390, height: 844 }, { self: true });

    const card = page.locator(".main-profile-verse-card").first();
    await expect(card).toBeVisible();
    const metrics = await card.evaluate((node) => {
      const owner = node.querySelector(".main-profile-verse-owner") as HTMLElement;
      const avatar = owner.querySelector(":scope > img, :scope > span") as HTMLElement;
      const ownerName = owner.querySelector(":scope > div:not(.main-profile-verse-owner-meta)") as HTMLElement;
      const metadata = owner.querySelector(".main-profile-verse-owner-meta") as HTMLElement;
      const manage = owner.querySelector(".main-profile-verse-manage-btn") as HTMLElement;
      const hero = node.querySelector(".main-profile-verse-hero") as HTMLElement;
      const title = hero.querySelector(".main-profile-verse-title-overlay") as HTMLElement;
      const actions = node.querySelector(".main-profile-verse-actions") as HTMLElement;
      const social = actions.firstElementChild as HTMLElement;
      const preview = actions.querySelector(".main-profile-verse-preview-btn") as HTMLElement;
      const avatarRect = avatar.getBoundingClientRect();
      const nameRect = ownerName.getBoundingClientRect();
      const heroRect = hero.getBoundingClientRect();
      const titleRect = title.getBoundingClientRect();
      const socialRect = social.getBoundingClientRect();
      const previewRect = preview.getBoundingClientRect();
      return {
        cardBorder: getComputedStyle(node).borderColor,
        metadataDisplay: getComputedStyle(metadata).display,
        avatarWidth: avatarRect.width,
        avatarRight: avatarRect.right,
        nameLeft: nameRect.left,
        titleBottomGap: heroRect.bottom - titleRect.bottom,
        actionsDirection: getComputedStyle(actions).flexDirection,
        socialLeft: socialRect.left,
        previewLeft: previewRect.left,
        socialMid: socialRect.top + socialRect.height / 2,
        previewMid: previewRect.top + previewRect.height / 2,
        previewWidth: previewRect.width,
        manageBlur: getComputedStyle(manage).getPropertyValue("backdrop-filter"),
      };
    });

    expect(metrics.cardBorder).toContain("0.2");
    expect(metrics.metadataDisplay).toBe("none");
    expect(metrics.avatarWidth).toBeGreaterThanOrEqual(63);
    expect(metrics.avatarRight).toBeLessThanOrEqual(metrics.nameLeft + 1);
    expect(metrics.titleBottomGap).toBeLessThanOrEqual(16);
    expect(metrics.actionsDirection).toBe("row");
    expect(metrics.socialLeft).toBeLessThan(metrics.previewLeft);
    expect(Math.abs(metrics.socialMid - metrics.previewMid)).toBeLessThanOrEqual(2);
    expect(metrics.previewWidth).toBeLessThan(170);
    expect(metrics.manageBlur).toContain("11px");

    const commentButton = card.locator(".main-profile-verse-actions > div > button").nth(1);
    await commentButton.click();
    await expect(commentButton).toHaveAttribute("aria-expanded", "true");
    await expect(commentButton).not.toHaveClass(/is-active/);
    await expect(card.locator(".main-profile-verse-comments-head")).toBeHidden();
    await expect(card.getByText("0 comments", { exact: true })).toHaveCount(0);
    const sendButton = card.getByRole("button", { name: "Send comment" });
    await expect(sendButton).toBeVisible();
    expect(Number.parseFloat(await sendButton.evaluate((node) => getComputedStyle(node).borderRadius))).toBeGreaterThanOrEqual(20);
    const sendIcon = await sendButton.locator("svg").evaluate((node) => {
      const rect = node.getBoundingClientRect();
      return { width: rect.width, height: rect.height, color: getComputedStyle(node).color };
    });
    expect(sendIcon.width).toBeGreaterThanOrEqual(18);
    expect(sendIcon.height).toBeGreaterThanOrEqual(18);
    expect(sendIcon.color).not.toBe("rgba(0, 0, 0, 0)");
  });

  test("Verse card hover is inert while controls respond and preview returns to the same card", async ({ page }) => {
    await prepareProfile(page, { width: 1440, height: 900 }, { self: true });

    const card = page.locator(".main-profile-verse-card").nth(5);
    await expect(card).toBeVisible();
    await card.evaluate((node) => node.scrollIntoView({ block: "center", behavior: "auto" }));

    const inertBefore = await card.evaluate((node) => ({
      borderColor: getComputedStyle(node).borderColor,
      boxShadow: getComputedStyle(node).boxShadow,
      imageTransform: getComputedStyle(node.querySelector(".main-profile-verse-hero > img") || node).transform,
    }));
    await card.hover({ position: { x: 12, y: 140 } });
    await page.waitForTimeout(250);
    const inertAfter = await card.evaluate((node) => ({
      borderColor: getComputedStyle(node).borderColor,
      boxShadow: getComputedStyle(node).boxShadow,
      imageTransform: getComputedStyle(node.querySelector(".main-profile-verse-hero > img") || node).transform,
    }));
    expect(inertAfter).toEqual(inertBefore);

    const likeButton = card.getByRole("button", { name: "Like Verse" });
    await likeButton.hover();
    await expect.poll(() => likeButton.locator("svg").evaluate((node) => getComputedStyle(node).transform)).not.toBe("none");

    const manageButton = card.getByRole("button", { name: /Manage .* profile post/ });
    const manageDots = manageButton.locator(".lucide-ellipsis-vertical");
    await manageButton.hover();
    await expect.poll(() => manageDots.evaluate((node) => {
      const matrix = new DOMMatrixReadOnly(getComputedStyle(node).transform);
      return Math.abs(matrix.a) < 0.08 && Math.abs(matrix.b) > 1;
    })).toBe(true);

    const preview = card.getByRole("button", { name: /Preview Verse/ });
    const previewBefore = await preview.evaluate((node) => getComputedStyle(node).transform);
    await preview.hover();
    await expect.poll(() => preview.evaluate((node) => getComputedStyle(node).transform)).not.toBe(previewBefore);

    const origin = await card.evaluate((node) => {
      const scroller = node.closest(".main-profile-stream-shell") as HTMLElement | null;
      return {
        verseId: node.getAttribute("data-profile-verse-id"),
        scrollTop: scroller?.scrollTop || 0,
        offset: scroller ? node.getBoundingClientRect().top - scroller.getBoundingClientRect().top : 0,
      };
    });
    await preview.click();
    await expect(page).toHaveURL(/\/main\/profile-return-5\/preview\/?$/);
    await page.getByRole("button", { name: "Exit Preview" }).click();
    await expect(page).toHaveURL(/\/profile\/visual_user$/);

    const returned = page.locator(`[data-profile-verse-id="${origin.verseId}"]`);
    await expect(returned).toBeVisible();
    await expect.poll(async () => returned.evaluate((node) => {
      const scroller = node.closest(".main-profile-stream-shell") as HTMLElement | null;
      return scroller ? Math.round(node.getBoundingClientRect().top - scroller.getBoundingClientRect().top) : 0;
    })).toBe(Math.round(origin.offset));
    const returnedScroll = await returned.evaluate((node) => (node.closest(".main-profile-stream-shell") as HTMLElement | null)?.scrollTop || 0);
    expect(Math.abs(returnedScroll - origin.scrollTop)).toBeLessThanOrEqual(3);
  });

  test("sticky library switcher clips the independently scrolling post viewport", async ({ page }) => {
    await prepareProfile(page, { width: 1440, height: 900 }, { self: true });

    const panel = page.locator(".main-profile-content-panel");
    const tabs = page.locator(".main-profile-tabs");
    const stream = page.locator(".main-profile-stream-shell");
    await expect(stream).toBeVisible();
    const initialPanelScrollHeight = await panel.evaluate((node) => (node as HTMLElement).scrollHeight);

    await panel.evaluate(async (node) => {
      const panelNode = node as HTMLElement;
      const tabsNode = panelNode.querySelector(".main-profile-tabs");
      for (let index = 0; index < 400 && !tabsNode?.classList.contains("is-scroll-active"); index += 1) {
        panelNode.scrollTop += 3;
        await new Promise((resolve) => requestAnimationFrame(resolve));
      }
    });
    await expect(tabs).toHaveClass(/is-scroll-active/);
    await expect(stream).toHaveClass(/is-scroll-active/);
    await stream.evaluate((node) => {
      (node as HTMLElement).scrollTop = Math.min(700, (node as HTMLElement).scrollHeight);
    });

    const geometry = await stream.evaluate((node) => {
      const streamNode = node as HTMLElement;
      const tabNode = streamNode.previousElementSibling as HTMLElement | null;
      const firstCard = streamNode.querySelector(".main-profile-verse-card") as HTMLElement | null;
      const streamStyle = getComputedStyle(streamNode);
      const panelNode = streamNode.closest(".main-profile-content-panel") as HTMLElement | null;
      const panelStyle = panelNode ? getComputedStyle(panelNode) : null;
      const tabRect = tabNode?.getBoundingClientRect();
      const viewportRect = streamNode.getBoundingClientRect();
      const panelRect = panelNode?.getBoundingClientRect();
      const firstRect = firstCard?.getBoundingClientRect();
      return {
        viewportOverflowY: streamStyle.overflowY,
        stickyUnderlayContent: tabNode ? getComputedStyle(tabNode, "::before").content : "",
        tabBottom: tabRect?.bottom || 0,
        viewportTop: viewportRect.top,
        firstCardBottom: firstRect?.bottom || 0,
        viewportScrollTop: streamNode.scrollTop,
        tabTop: tabRect?.top || 0,
        panelTop: panelRect?.top || 0,
        panelPaddingTop: panelNode ? Number.parseFloat(getComputedStyle(panelNode).paddingTop) : 0,
        panelScrollTop: panelNode?.scrollTop || 0,
        panelScrollHeight: panelNode?.scrollHeight || 0,
        panelScrollbarWidth: panelStyle?.scrollbarWidth || "",
        streamScrollbarWidth: streamStyle.scrollbarWidth,
        panelScrollbarColor: panelStyle?.scrollbarColor || "",
        streamScrollbarColor: streamStyle.scrollbarColor,
      };
    });

    expect(geometry.viewportOverflowY).toBe("auto");
    expect(geometry.stickyUnderlayContent).toBe("none");
    expect(geometry.tabTop).toBeGreaterThanOrEqual(geometry.panelTop + 6);
    expect(geometry.tabTop).toBeLessThanOrEqual(geometry.panelTop + 10);
    expect(geometry.viewportTop).toBeGreaterThanOrEqual(geometry.tabBottom - 1);
    expect(geometry.viewportScrollTop).toBeGreaterThan(0);
    expect(geometry.firstCardBottom).toBeLessThanOrEqual(geometry.viewportTop + 2);
    expect(Math.abs(geometry.panelScrollHeight - initialPanelScrollHeight)).toBeLessThanOrEqual(2);
    expect(geometry.panelScrollbarWidth).toBe("none");
    expect(geometry.streamScrollbarWidth).toBe("thin");
    expect(geometry.panelScrollbarColor).not.toBe(geometry.streamScrollbarColor);
    await expect(panel).toBeVisible();
    await expect(tabs).toBeVisible();
  });

  test("profile scrolling carries wheel momentum smoothly across both handoff directions", async ({ page }) => {
    await prepareProfile(page, { width: 1440, height: 900 }, { self: true });

    const panel = page.locator(".main-profile-content-panel");
    const tabs = page.locator(".main-profile-tabs");
    const stream = page.locator(".main-profile-stream-shell");
    const before = await stream.evaluate((node) => {
      const streamNode = node as HTMLElement;
      const panelNode = streamNode.closest(".main-profile-content-panel") as HTMLElement;
      const tabsNode = streamNode.previousElementSibling as HTMLElement;
      const panelStyle = getComputedStyle(panelNode);
      const tabsStyle = getComputedStyle(tabsNode);
      const edge = panelNode.getBoundingClientRect().top
        + Number.parseFloat(panelStyle.borderTopWidth || "0")
        + Number.parseFloat(panelStyle.paddingTop || "0")
        + Number.parseFloat(tabsStyle.top || "0");
      return {
        distanceToPin: Math.max(0, tabsNode.getBoundingClientRect().top - edge),
        outerScrollTop: panelNode.scrollTop,
      };
    });

    const carriedDown = 120;
    await stream.dispatchEvent("wheel", { deltaY: Math.ceil(before.distanceToPin + carriedDown), bubbles: true, cancelable: true });
    await expect(tabs).toHaveClass(/is-scroll-active/);
    await expect(stream).toHaveClass(/is-scroll-active/);
    await expect.poll(() => stream.evaluate((node) => (node as HTMLElement).scrollTop)).toBeGreaterThanOrEqual(carriedDown - 3);

    const pinned = await stream.evaluate((node) => {
      const streamNode = node as HTMLElement;
      const panelNode = streamNode.closest(".main-profile-content-panel") as HTMLElement;
      return { outerScrollTop: panelNode.scrollTop, streamScrollTop: streamNode.scrollTop };
    });
    expect(pinned.outerScrollTop - before.outerScrollTop).toBeCloseTo(before.distanceToPin, 0);

    const carriedUp = 80;
    await stream.dispatchEvent("wheel", {
      deltaY: -(pinned.streamScrollTop + carriedUp),
      bubbles: true,
      cancelable: true,
    });
    await expect(stream).not.toHaveClass(/is-scroll-active/);
    const released = await stream.evaluate((node) => {
      const streamNode = node as HTMLElement;
      const panelNode = streamNode.closest(".main-profile-content-panel") as HTMLElement;
      return { outerScrollTop: panelNode.scrollTop, streamScrollTop: streamNode.scrollTop };
    });
    expect(released.streamScrollTop).toBe(0);
    expect(pinned.outerScrollTop - released.outerScrollTop).toBeCloseTo(carriedUp, 0);
    await expect(panel).toBeVisible();
  });

  test("profile Verse posts auto-load near the stream end without a pagination button", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await mockAuthenticatedApi(page);
    let appendRequests = 0;
    const initialItems = verseItems(8);
    const appendedItem = { ...verseItems(9)[8], name: "Automatically loaded Verse" };
    await page.route("**/rora/main/profile/**", async (route) => {
      const url = new URL(route.request().url());
      if (url.pathname.includes("/profile/resolve/")) {
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ userId: 1001, canonicalUsername: "visual_user", isPrivate: false }),
        });
      }
      if (url.pathname.endsWith("/activity")) {
        return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ items: [] }) });
      }
      const isAppend = url.searchParams.get("contentBefore") === "profile-page-2";
      if (isAppend) appendRequests += 1;
      const payload = profilePayload({ self: true, contentItems: isAppend ? [appendedItem] : initialItems });
      payload.content.hasMore = !isAppend;
      payload.content.nextCursor = isAppend ? null : "profile-page-2";
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(payload) });
    });

    await page.goto("/profile/visual_user");
    await waitForAppReady(page, ".main-profile-section");
    await expect(page.getByRole("button", { name: "Load more" })).toHaveCount(0);

    const tabs = page.locator(".main-profile-tabs");
    const stream = page.locator(".main-profile-stream-shell");
    await tabs.evaluate((node) => node.scrollIntoView({ block: "start", behavior: "auto" }));
    await expect(stream).toHaveClass(/is-scroll-active/);
    await stream.evaluate((node) => {
      const streamNode = node as HTMLElement;
      streamNode.scrollTop = streamNode.scrollHeight;
    });

    await expect(page.getByText("Automatically loaded Verse", { exact: true })).toBeVisible();
    expect(appendRequests).toBe(1);
    await expect(page.getByRole("button", { name: "Load more" })).toHaveCount(0);
  });

  test("Saved keeps media compact, opens fitted details, and leaves native work expanded", async ({ page }) => {
    await prepareProfile(page, { width: 1440, height: 900 }, {
      self: true,
      savedContentItems: savedItems(),
    });

    await page.locator(".main-profile-tabs button", { hasText: "Saved" }).click();
    const savedLibrary = page.locator(".main-profile-saved-native-library");
    const compactMedia = savedLibrary.getByRole("button", { name: "Open saved content: Saved portrait study" });
    await expect(compactMedia).toBeVisible();
    await expect(savedLibrary.locator(".main-media-tile")).toHaveCount(0);
    await expect(savedLibrary.locator(".main-recipe-card.is-reader")).toBeVisible();
    await expect(savedLibrary.getByText("On-Call Notebooks, 2009–2024", { exact: true })).toBeVisible();

    await compactMedia.click();
    const overlay = page.locator(".main-profile-saved-focus-shell[data-saved-media-fit]");
    await expect(overlay).toBeVisible();
    const mediaGeometry = await overlay.evaluate((node) => {
      const shell = node as HTMLElement;
      const frame = node.querySelector(".main-feed-post-overlay-frame") as HTMLElement | null;
      const viewport = node.querySelector(".main-feed-post-overlay-viewport") as HTMLElement | null;
      const media = node.querySelector(".main-feed-post-overlay-media") as HTMLElement | null;
      const close = node.querySelector(".main-profile-saved-focus-close") as HTMLElement | null;
      const shellRect = shell.getBoundingClientRect();
      const frameRect = frame?.getBoundingClientRect();
      const mediaRect = media?.getBoundingClientRect();
      const closeRect = close?.getBoundingClientRect();
      const shellStyle = getComputedStyle(shell);
      const viewportStyle = viewport ? getComputedStyle(viewport) : null;
      return {
        shellWidth: shellRect.width,
        shellOverflowX: shellStyle.overflowX,
        shellOverflowY: shellStyle.overflowY,
        shellMaxHeight: shellStyle.maxHeight,
        shellAnimationName: shellStyle.animationName,
        frameWidth: frameRect?.width || 0,
        frameHeight: frameRect?.height || 0,
        mediaWidth: mediaRect?.width || 0,
        mediaHeight: mediaRect?.height || 0,
        viewportOverflowX: viewportStyle?.overflowX || "",
        viewportOverflowY: viewportStyle?.overflowY || "",
        viewportScrollLeft: viewport?.scrollLeft || 0,
        closeWidth: closeRect?.width || 0,
        closeHeight: closeRect?.height || 0,
        closeRadius: close ? getComputedStyle(close).borderRadius : "",
        objectFit: media ? getComputedStyle(media).objectFit : "",
        background: media ? getComputedStyle(media).backgroundColor : "",
      };
    });
    expect(mediaGeometry.shellWidth).toBeGreaterThanOrEqual(758);
    expect(mediaGeometry.shellOverflowX).toBe("hidden");
    expect(mediaGeometry.shellOverflowY).toBe("hidden");
    expect(mediaGeometry.shellMaxHeight).toBe("none");
    expect(mediaGeometry.shellAnimationName).toBe("main-feed-overlay-pop-in");
    expect(mediaGeometry.viewportOverflowX).toBe("hidden");
    expect(mediaGeometry.viewportOverflowY).toBe("hidden");
    expect(mediaGeometry.viewportScrollLeft).toBe(0);
    expect(Math.abs(mediaGeometry.closeWidth - mediaGeometry.closeHeight)).toBeLessThanOrEqual(1);
    expect(mediaGeometry.closeRadius).toBe("999px");
    expect(mediaGeometry.frameHeight).toBeGreaterThan(0);
    expect(Math.abs(mediaGeometry.frameWidth - mediaGeometry.mediaWidth)).toBeLessThanOrEqual(2);
    expect(Math.abs(mediaGeometry.frameHeight - mediaGeometry.mediaHeight)).toBeLessThanOrEqual(2);
    expect(mediaGeometry.objectFit).toBe("cover");
    expect(mediaGeometry.background).toBe("rgba(0, 0, 0, 0)");

    const closeButton = overlay.getByRole("button", { name: "Close saved content" });
    const viewInsideButton = overlay.getByRole("button", { name: "View Inside Verse" });
    await expect(viewInsideButton).toHaveCSS("background-color", "rgba(0, 0, 0, 0.64)");
    await expect(viewInsideButton).toHaveCSS("border-color", "rgba(255, 255, 255, 0.22)");
    await viewInsideButton.hover();
    await expect(viewInsideButton).toHaveCSS("background-color", "rgba(12, 56, 27, 0.86)");
    await expect(viewInsideButton).toHaveCSS("border-color", "rgba(93, 224, 140, 0.6)");
    await closeButton.hover();
    await expect.poll(() => closeButton.locator(".lucide-x").evaluate((node) => {
      const matrix = new DOMMatrixReadOnly(getComputedStyle(node).transform);
      return Math.abs(matrix.a) < 0.08 && Math.abs(matrix.b) > 1;
    })).toBe(true);

    const backdrop = page.locator(".main-profile-saved-focus-backdrop");
    await closeButton.click();
    await expect(backdrop).toHaveClass(/is-closing/);
    await expect(overlay).toBeVisible();
    await expect(backdrop).toBeHidden();
  });

  test("profile back restores the exact prior Main location and uses the profile arrow", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await mockAuthenticatedApi(page, { useDefaultTabletMessages: true });
    await mockProfile(page, { username: "leahspikes" });
    await page.goto("/main/overview?returnMarker=orbit#activity");
    await waitForAppReady(page, ".main-overview-section");

    await page.getByPlaceholder("Search users").fill("leah");
    const result = page.locator(".main-user-search-dropdown .main-search-user-row", { hasText: "@leahspikes" });
    await expect(result).toBeVisible();
    await result.click();

    await expect(page).toHaveURL(/\/profile\/leahspikes$/);
    const back = page.getByRole("button", { name: "Back from profile" });
    await expect(back.locator(".lucide-arrow-left")).toHaveCount(1);
    await expect(back.locator(".lucide-chevron-left")).toHaveCount(0);
    await back.click();

    await expect(page).toHaveURL(/\/main\/overview\?returnMarker=orbit#activity$/);
  });

  test("collapsed mutual-friends empty state stays centered inside the rail", async ({ page }) => {
    await prepareProfile(page, { width: 1440, height: 900 }, { emptyMutual: true });

    // The desktop friends rail starts collapsed; assert that state explicitly
    // so this check follows the same path as the reported narrow layout.
    await expect(page.getByRole("button", { name: "Expand friends list" })).toBeVisible();
    const panel = page.locator(".main-profile-friends-panel.is-collapsed");
    const emptyState = panel.getByText("No mutual friends yet.", { exact: true });
    await expect(emptyState).toBeVisible();

    const measurements = await emptyState.evaluate((node) => {
      const panelNode = node.closest(".main-profile-friends-panel");
      const stateRect = node.getBoundingClientRect();
      const panelRect = panelNode?.getBoundingClientRect();
      return {
        fontSize: Number.parseFloat(getComputedStyle(node).fontSize),
        stateTop: stateRect.top,
        stateBottom: stateRect.bottom,
        stateCenter: stateRect.top + (stateRect.height / 2),
        panelTop: panelRect?.top || 0,
        panelBottom: panelRect?.bottom || 0,
        panelCenter: panelRect ? panelRect.top + (panelRect.height / 2) : 0,
      };
    });
    expect(measurements.fontSize).toBeLessThanOrEqual(10);
    expect(measurements.stateTop).toBeGreaterThanOrEqual(measurements.panelTop);
    expect(measurements.stateBottom).toBeLessThanOrEqual(measurements.panelBottom);
    expect(Math.abs(measurements.stateCenter - measurements.panelCenter)).toBeLessThanOrEqual(24);
  });

  test("desktop friends rail eases its container and contents in both directions", async ({ page }) => {
    await prepareProfile(page, { width: 1440, height: 900 });

    const panel = page.locator(".main-profile-friends-panel");
    const title = panel.locator(".main-profile-friends-title");
    const friendCopy = panel.locator(".main-profile-friend-copy").first();
    await expect(panel).toHaveClass(/is-collapsed/);
    await expect(title).toHaveCSS("display", "flex");
    await expect(title).toHaveCSS("opacity", "0");
    await expect(friendCopy).toHaveCSS("opacity", "0");

    await page.getByRole("button", { name: "Expand friends list" }).click();
    await expect(panel).not.toHaveClass(/is-collapsed/);
    await expect(title).toHaveCSS("opacity", "1");
    await expect(friendCopy).toHaveCSS("opacity", "1");

    await page.getByRole("button", { name: "Collapse friends list" }).click();
    await expect(panel).toHaveClass(/is-collapsed/);
    await expect(title).toHaveCSS("opacity", "0");
    await expect(friendCopy).toHaveCSS("opacity", "0");
  });

  test("Verse creation age stays inline before four weeks and exact dates cluster afterward", async ({ page }) => {
    const now = new Date();
    const oldDay = new Date(now.getTime() - (40 * 24 * 60 * 60 * 1000));
    oldDay.setHours(20, 0, 0, 0);
    const oldDayMorning = new Date(oldDay);
    oldDayMorning.setHours(9, 0, 0, 0);
    const priorDay = new Date(oldDay);
    priorDay.setDate(priorDay.getDate() - 1);
    const items = verseItems(5).map((item, index) => ({
      ...item,
      createdAt: [
        new Date(now.getTime() - (22 * 60 * 60 * 1000)).toISOString(),
        new Date(now.getTime() - (8 * 24 * 60 * 60 * 1000)).toISOString(),
        oldDay.toISOString(),
        oldDayMorning.toISOString(),
        priorDay.toISOString(),
      ][index],
    }));

    await prepareProfile(page, { width: 1440, height: 900 }, { self: true, contentItems: items });

    await expect(page.locator('[data-profile-verse-id="2100"] time')).toHaveText("22h");
    await expect(page.locator('[data-profile-verse-id="2101"] time')).toHaveText("1 week ago");
    await expect(page.getByRole("separator", { name: "1 week ago" })).toHaveCount(0);

    const separators = page.locator(".main-profile-verse-date-cluster");
    await expect(separators).toHaveCount(2);
    await expect(separators.nth(0)).toHaveText(oldDay.toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
    }));
    await expect(separators.nth(1)).toHaveText(priorDay.toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
    }));
  });

});

test.describe("profile mutual-friend privacy on touch layouts", () => {
  test.use({ hasTouch: true, isMobile: true });

  test("phone touch inertia crosses the outer and internal profile boundaries in both directions", async ({ page }) => {
    await prepareProfile(page, { width: 390, height: 844 }, { self: true });
    const tabs = page.locator(".main-profile-tabs");
    const stream = page.locator(".main-profile-stream-shell");

    const distanceToPin = await stream.evaluate((node) => {
      const streamNode = node as HTMLElement;
      const contentPanel = streamNode.closest(".main-profile-content-panel") as HTMLElement;
      const phoneSection = streamNode.closest(".main-profile-section.is-phone-profile") as HTMLElement;
      const outer = contentPanel.scrollHeight > contentPanel.clientHeight + 2 ? contentPanel : phoneSection;
      const tabsNode = streamNode.previousElementSibling as HTMLElement;
      const outerStyle = getComputedStyle(outer);
      const tabsStyle = getComputedStyle(tabsNode);
      const edge = outer.getBoundingClientRect().top
        + Number.parseFloat(outerStyle.borderTopWidth || "0")
        + Number.parseFloat(outerStyle.paddingTop || "0")
        + Number.parseFloat(tabsStyle.top || "0");
      return Math.max(0, tabsNode.getBoundingClientRect().top - edge);
    });
    await stream.evaluate((node, distance) => {
      const streamNode = node as HTMLElement;
      const contentPanel = streamNode.closest(".main-profile-content-panel") as HTMLElement;
      const phoneSection = streamNode.closest(".main-profile-section.is-phone-profile") as HTMLElement;
      const outer = contentPanel.scrollHeight > contentPanel.clientHeight + 2 ? contentPanel : phoneSection;
      outer.scrollTop = Math.max(0, Number(distance) - 20);
    }, distanceToPin);

    await stream.dispatchEvent("touchstart", {
      touches: [{ identifier: 1, clientX: 190, clientY: 420 }],
      bubbles: true,
      cancelable: true,
    });
    await page.waitForTimeout(12);
    await stream.dispatchEvent("touchmove", {
      touches: [{ identifier: 1, clientX: 190, clientY: 400 }],
      bubbles: true,
      cancelable: true,
    });
    await page.waitForTimeout(12);
    await stream.dispatchEvent("touchmove", {
      touches: [{ identifier: 1, clientX: 190, clientY: 380 }],
      bubbles: true,
      cancelable: true,
    });
    await stream.dispatchEvent("touchend", {
      touches: [],
      changedTouches: [{ identifier: 1, clientX: 190, clientY: 380 }],
      bubbles: true,
      cancelable: true,
    });

    await expect(stream).toHaveClass(/is-scroll-active/);
    await expect.poll(() => stream.evaluate((node) => (node as HTMLElement).scrollTop)).toBeGreaterThan(0);

    await stream.evaluate((node) => { (node as HTMLElement).scrollTop = 150; });
    const pinnedOuterScrollTop = await stream.evaluate((node) => {
      const streamNode = node as HTMLElement;
      const contentPanel = streamNode.closest(".main-profile-content-panel") as HTMLElement;
      const phoneSection = streamNode.closest(".main-profile-section.is-phone-profile") as HTMLElement;
      const outer = contentPanel.scrollHeight > contentPanel.clientHeight + 2 ? contentPanel : phoneSection;
      return outer.scrollTop;
    });
    await stream.dispatchEvent("touchstart", {
      touches: [{ identifier: 2, clientX: 190, clientY: 300 }],
      bubbles: true,
      cancelable: true,
    });
    await page.waitForTimeout(12);
    await stream.dispatchEvent("touchmove", {
      touches: [{ identifier: 2, clientX: 190, clientY: 340 }],
      bubbles: true,
      cancelable: true,
    });
    await page.waitForTimeout(12);
    await stream.dispatchEvent("touchmove", {
      touches: [{ identifier: 2, clientX: 190, clientY: 380 }],
      bubbles: true,
      cancelable: true,
    });
    await stream.dispatchEvent("touchend", {
      touches: [],
      changedTouches: [{ identifier: 2, clientX: 190, clientY: 380 }],
      bubbles: true,
      cancelable: true,
    });

    await expect.poll(() => stream.evaluate((node) => (node as HTMLElement).scrollTop)).toBe(0);
    await expect.poll(() => stream.evaluate((node) => {
      const streamNode = node as HTMLElement;
      const contentPanel = streamNode.closest(".main-profile-content-panel") as HTMLElement;
      const phoneSection = streamNode.closest(".main-profile-section.is-phone-profile") as HTMLElement;
      const outer = contentPanel.scrollHeight > contentPanel.clientHeight + 2 ? contentPanel : phoneSection;
      return outer.scrollTop;
    })).toBeLessThan(pinnedOuterScrollTop);
    await expect(tabs).not.toHaveClass(/is-scroll-active/);
  });

  test("phone saved focus remains auto-height and has no scrollable overlay axis", async ({ page }) => {
    await prepareProfile(page, { width: 390, height: 844 }, {
      self: true,
      savedContentItems: savedItems(),
    });
    await page.locator(".main-profile-tabs button", { hasText: "Saved" }).click();
    await page.getByRole("button", { name: "Open saved content: Saved portrait study" }).click();

    const overlay = page.locator(".main-profile-saved-focus-shell[data-saved-media-fit]");
    await expect(overlay).toBeVisible();
    const geometry = await overlay.evaluate((node) => {
      const shell = node as HTMLElement;
      const viewport = shell.querySelector(".main-feed-post-overlay-viewport") as HTMLElement;
      const shellStyle = getComputedStyle(shell);
      const viewportStyle = getComputedStyle(viewport);
      return {
        width: shell.getBoundingClientRect().width,
        maxHeight: shellStyle.maxHeight,
        overflowX: shellStyle.overflowX,
        overflowY: shellStyle.overflowY,
        viewportOverflowX: viewportStyle.overflowX,
        viewportOverflowY: viewportStyle.overflowY,
      };
    });
    expect(geometry.width).toBeCloseTo(374, 0);
    expect(geometry.maxHeight).toBe("none");
    expect(geometry.overflowX).toBe("hidden");
    expect(geometry.overflowY).toBe("hidden");
    expect(geometry.viewportOverflowX).toBe("hidden");
    expect(geometry.viewportOverflowY).toBe("hidden");
  });

  for (const layout of [
    { name: "tablet", width: 1024, height: 900 },
    { name: "phone", width: 390, height: 844 },
  ]) {
    test(`${layout.name} activates the clipped post viewport beneath the touch switcher`, async ({ page }) => {
      await prepareProfile(page, layout, { self: true });
      const tabs = page.locator(".main-profile-tabs");
      const viewport = page.locator(".main-profile-stream-shell");

      await tabs.evaluate((node) => node.scrollIntoView({ block: "start", behavior: "auto" }));
      await expect(tabs).toHaveClass(/is-scroll-active/);
      await expect(viewport).toHaveClass(/is-scroll-active/);
      await viewport.evaluate((node) => { (node as HTMLElement).scrollTop = 520; });

      const geometry = await Promise.all([tabs, viewport].map((locator) => locator.evaluate((node) => {
        const rect = node.getBoundingClientRect();
        return { top: rect.top, bottom: rect.bottom, overflowY: getComputedStyle(node).overflowY };
      })));
      expect(geometry[1].top).toBeGreaterThanOrEqual(geometry[0].bottom - 1);
      expect(geometry[1].overflowY).toBe("auto");
      const minTouchHeight = await tabs.locator("button").first().evaluate((node) => node.getBoundingClientRect().height);
      expect(minTouchHeight).toBeGreaterThanOrEqual(layout.name === "phone" ? 30 : 40);
    });
  }

  test("tablet renders the projected mutual-friends list in the existing drawer", async ({ page }) => {
    await prepareProfile(page, { width: 1024, height: 900 });
    await page.locator(".main-profile-tablet-fab").click();
    const drawer = page.locator(".main-profile-tablet-friends-drawer");
    await expect(drawer.getByRole("heading", { name: "Mutual Friends" })).toBeVisible();
    await expect(drawer.getByText("Mutual One", { exact: true })).toBeVisible();
    await expect(page.getByText("Friends List", { exact: true })).toHaveCount(0);
  });

  test("phone renders the projected mutual-friends list in the existing sheet", async ({ page }) => {
    await prepareProfile(page, { width: 390, height: 844 });
    await page.locator(".main-profile-mobile-action.is-more").click();
    await page.getByRole("button", { name: /^Mutuals ·/i }).click();
    await expect(page.getByRole("heading", { name: "Mutual Friends" })).toBeVisible();
    await expect(page.locator(".main-profile-mobile-friends-sheet").getByText("Mutual One", { exact: true })).toBeVisible();
    await expect(page.getByText("Friends List", { exact: true })).toHaveCount(0);
  });
  for (const width of [360, 390]) {
    test(`phone ${width}px mutuals stat opens the existing list directly`, async ({ page }) => {
      await prepareProfile(page, { width, height: 844 });
      const stat = page.locator(".main-profile-count-trigger");
      await expect(stat).toContainText("Mutuals");
      const labelFits = await stat.locator("span").evaluate((node) => node.scrollWidth <= node.clientWidth);
      expect(labelFits).toBe(true);
      await stat.click();
      await expect(page.getByRole("heading", { name: "Mutual Friends" })).toBeVisible();
      await expect(page.locator(".main-profile-mobile-friends-sheet").getByText("Mutual One", { exact: true })).toBeVisible();
      await expect(page.locator(".main-mobile-action-list")).toHaveCount(0);
    });
  }

  test("phone sheets accept a lighter swipe while ignoring tiny, cancelled, and body gestures", async ({ page }) => {
    await prepareProfile(page, { width: 390, height: 844 });
    const stat = page.locator(".main-profile-count-trigger");
    await stat.click();
    const sheet = page.locator(".main-mobile-sheet").filter({ has: page.locator(".main-profile-mobile-friends-sheet") });
    const swipe = async (selector: string, distance: number, duration: number, cancel = false) => {
      const target = sheet.locator(selector);
      const touch = (clientY: number) => [{ identifier: 1, clientX: 160, clientY }];
      await target.dispatchEvent("touchstart", { touches: touch(200), bubbles: true });
      await page.waitForTimeout(duration);
      await target.dispatchEvent("touchmove", { touches: touch(200 + distance), bubbles: true });
      await target.dispatchEvent(cancel ? "touchcancel" : "touchend", {
        touches: [], changedTouches: touch(200 + distance), bubbles: true,
      });
    };
    for (const [selector, distance, duration, cancel] of [
      [".main-mobile-sheet-header", 12, 1, false],
      [".main-mobile-sheet-header", -80, 180, false],
      [".main-mobile-sheet-header", 100, 180, true],
      [".main-mobile-sheet-body", 100, 180, false],
    ] as const) {
      await swipe(selector, distance, duration, cancel);
      await expect(sheet).not.toHaveClass(/is-closing/);
      await expect(sheet).toBeVisible();
    }
    await swipe(".main-mobile-sheet-header", 80, 220);
    await expect(sheet).toHaveCount(0);

    await stat.click();
    await expect(sheet).toBeVisible();
    await swipe(".main-mobile-sheet-handle", 40, 20);
    await expect(sheet).toHaveCount(0);
  });

  test("tablet mutuals stat opens its existing drawer", async ({ page }) => {
    await prepareProfile(page, { width: 1024, height: 900 });
    await page.locator(".main-profile-count-trigger").click();
    const drawer = page.locator(".main-profile-tablet-friends-drawer");
    await expect(drawer).toHaveClass(/is-open/);
    await expect(drawer.getByText("Mutual One", { exact: true })).toBeVisible();
  });

  test("desktop friends stat expands its existing rail with keyboard access", async ({ page }) => {
    await prepareProfile(page, { width: 1440, height: 900 }, { self: true });
    const stat = page.locator(".main-profile-count-trigger");
    await stat.focus();
    await page.keyboard.press("Enter");
    const rail = page.locator(".main-profile-friends-panel");
    await expect(rail).not.toHaveClass(/is-collapsed/);
    await expect(rail.getByText("No friends yet.", { exact: true })).toBeVisible();
  });

});
