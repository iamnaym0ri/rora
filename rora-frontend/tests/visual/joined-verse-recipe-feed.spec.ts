import { expect, test } from "@playwright/test";
import { mockAuthenticatedApi, waitForAppReady } from "./helpers";

const LONG_READER_EXCERPT = Array.from(
  { length: 14 },
  (_, index) => `Section ${index + 1}. Durable systems are built by tracing the details that disappear first: context, ownership, and the reasons behind each decision.`
).join("\n\n");

function art(label: string, a = "#17131d", b = "#b24f75") {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 900"><defs><linearGradient id="g"><stop stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="800" height="900" fill="url(#g)"/><text x="400" y="470" text-anchor="middle" fill="white" font-size="64" font-family="Arial">${label}</text></svg>`;
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

function packet({
  id,
  verseId,
  verseName,
  recipeKey,
  contentKind,
  bundleLabel,
  itemLabel,
  layout,
  recipeContent,
  mediaUrl = "",
  createdAt,
}: Record<string, any>) {
  const packetType = mediaUrl ? "media" : "post";
  return {
    packetId: `recipe-packet-${id}`,
    packetType,
    renderVariant: "standard",
    enterVerseUrl: `/verse/verse-${verseId}`,
    verse: {
      verseKey: recipeKey === "aesthetics" ? "aesthetics" : "aesthetic_club",
      verseName,
      verseId,
      slug: `verse-${verseId}`,
      recipeKey,
      isSelfVerse: recipeKey !== "aesthetics",
    },
    nav: { verseKey: `verse-${verseId}`, params: { verseId, recipeKey } },
    content: {
      contentId: id,
      contentType: "verse_post",
      contentKind,
      authorUsername: "rora",
    },
    meta: { createdAt, authorUserId: 1, isSaved: false },
    payload: {
      text: recipeContent.excerpt || recipeContent.statement || recipeContent.note || recipeContent.caption || `Post ${id}`,
      stats: { likeCount: 2, commentCount: 1, shareCount: 0 },
      media: mediaUrl ? [{ url: mediaUrl, type: "image" }] : [],
      mediaPresentation: mediaUrl ? {
        contentKind: "image",
        mediaItems: [{ url: mediaUrl, kind: "image", width: 800, height: 900 }],
      } : { contentKind: null, mediaItems: [] },
      extra: {
        recipeContent,
        feedPresentation: { recipeKey, contentKind, bundleLabel, itemLabel, layout },
      },
      actions: [
        { key: "like", endpoint: `/rora/main/feed/posts/${id}/interaction`, active: false },
        { key: "comment", endpoint: `/rora/main/feed/posts/${id}/interaction` },
        { key: "save", active: false },
        { key: "share", endpoint: "/rora/main/feed/share" },
        { key: "enter_verse", endpoint: `/verse/verse-${verseId}` },
      ],
    },
  };
}

function fixture() {
  const aesthetic = Array.from({ length: 6 }, (_, index) => packet({
    id: `a-${index}`,
    verseId: 1,
    verseName: "Aesthetic Verse",
    recipeKey: "aesthetics",
    contentKind: "aesthetic_post",
    bundleLabel: "Aesthetic posts",
    itemLabel: "post",
    layout: "masonry",
    recipeContent: {},
    mediaUrl: art(`A${index + 1}`),
    createdAt: `2026-08-24T12:${String(59 - index).padStart(2, "0")}:00.000Z`,
  }));
  return [
    ...aesthetic,
    packet({
      id: "reader-1", verseId: 20, verseName: "Field Notes", recipeKey: "reader",
      contentKind: "reader_work", bundleLabel: "Reader works", itemLabel: "work", layout: "column",
      recipeContent: { title: "How quiet archives remember", excerpt: LONG_READER_EXCERPT, topic: "Research", resourceIds: ["r1"] },
      createdAt: "2026-08-24T11:20:00.000Z",
    }),
    packet({
      id: "reader-2", verseId: 20, verseName: "Field Notes", recipeKey: "reader",
      contentKind: "reader_work", bundleLabel: "Reader works", itemLabel: "work", layout: "column",
      recipeContent: { title: "Margins as memory", excerpt: "Small annotations become the shape of an archive.", topic: "Essays" },
      createdAt: "2026-08-24T11:10:00.000Z",
    }),
    packet({
      id: "showcase-1", verseId: 30, verseName: "North Wall", recipeKey: "showcase_wall",
      contentKind: "showcase_work", bundleLabel: "Showcase works", itemLabel: "work", layout: "gallery",
      recipeContent: { title: "Afterlight", statement: "A study in shape, reflection, and distance.", medium: "Photography", year: "2026", series: "Night Rooms" },
      mediaUrl: art("Afterlight", "#07131d", "#416bd1"), createdAt: "2026-08-24T10:10:00.000Z",
    }),
    packet({
      id: "atlas-1", verseId: 40, verseName: "Material Index", recipeKey: "collection_atlas",
      contentKind: "collection_atlas_entry", bundleLabel: "Atlas entries", itemLabel: "entry", layout: "atlas",
      recipeContent: { title: "Handmade paper sample", note: "Warm fibres and an uneven deckled edge.", sectionLabel: "Materials", sourceType: "reference", tags: ["paper", "texture"] },
      createdAt: "2026-08-24T09:10:00.000Z",
    }),
    packet({
      id: "loop-1", verseId: 50, verseName: "Signal Garden", recipeKey: "discovery_loop",
      contentKind: "discovery_loop_signal", bundleLabel: "Discovery signals", itemLabel: "signal", layout: "mosaic",
      recipeContent: { title: "Green signal", caption: "A prompt-led visual drop.", promptLabel: "Find a living pattern", mediaType: "image", tags: ["nature"] },
      mediaUrl: art("Signal", "#06221d", "#2d9d79"), createdAt: "2026-08-24T08:10:00.000Z",
    }),
  ];
}

test("joined feed bundles self-Verse recipe content without flattening its native form", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await mockAuthenticatedApi(page, { feedPages: [fixture()], usePinnedWorkbenchFixture: true });
  await page.goto("/main/feed");
  await waitForAppReady(page, ".main-feed-section");

  const bundles = page.locator(".main-feed-bundle");
  await expect(bundles).toHaveCount(6);
  await expect(bundles.nth(0).locator("h3")).toHaveText("Aesthetic Verse");
  await expect(bundles.nth(1).locator("h3")).toHaveText("Field Notes");
  await expect(bundles.nth(2).locator("h3")).toHaveText("North Wall");
  await expect(bundles.nth(3).locator("h3")).toHaveText("Material Index");
  await expect(bundles.nth(4).locator("h3")).toHaveText("Signal Garden");
  await expect(bundles.nth(5)).toHaveClass(/is-remainder/);

  await expect(page.locator(".main-recipe-card.is-reader")).toHaveCount(2);
  await expect(page.locator(".main-recipe-card.is-showcase")).toHaveCount(1);
  await expect(page.locator(".main-recipe-card.is-atlas")).toHaveCount(1);
  await expect(page.locator(".main-recipe-card.is-discovery")).toHaveCount(1);
  await expect(page.getByText("How quiet archives remember")).toBeVisible();
  await expect(page.getByText("Afterlight")).toBeVisible();

  const geometry = await page.evaluate(() => {
    const stream = document.querySelector(".main-feed-stream")?.getBoundingClientRect();
    const rows = [...document.querySelectorAll(".main-feed-bundle")].map((node) => node.getBoundingClientRect());
    return {
      streamWidth: stream?.width || 0,
      minBundleWidth: Math.min(...rows.map((row) => row.width)),
      maxBundleRight: Math.max(...rows.map((row) => row.right)),
      streamRight: stream?.right || 0,
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    };
  });
  expect(geometry.minBundleWidth).toBeGreaterThan(geometry.streamWidth * 0.85);
  expect(geometry.maxBundleRight).toBeLessThanOrEqual(geometry.streamRight + 1);
  expect(geometry.overflow).toBeLessThanOrEqual(1);

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator(".main-feed-section.is-phone-feed")).toBeVisible();
  const phoneGeometry = await page.evaluate(() => {
    const grid = document.querySelector(".main-feed-bundle.is-gallery .main-feed-bundle-grid");
    return {
      columns: grid ? window.getComputedStyle(grid).gridTemplateColumns.split(" ").filter(Boolean).length : 0,
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    };
  });
  expect(phoneGeometry.columns).toBe(1);
  expect(phoneGeometry.overflow).toBeLessThanOrEqual(1);

  const showcaseCard = page.locator(".main-recipe-card.is-showcase");
  await showcaseCard.scrollIntoViewIfNeeded();
  await showcaseCard.locator(".main-recipe-media").click();
  const focusShell = page.locator(".main-feed-post-overlay-shell");
  await expect(focusShell).toBeVisible();
  const focusGeometry = await focusShell.evaluate((node) => {
    const style = window.getComputedStyle(node);
    const enterButton = node.querySelector(".main-feed-showcase-overlay-meta button")?.getBoundingClientRect();
    const meta = node.querySelector(".main-feed-showcase-overlay-meta")?.getBoundingClientRect();
    return {
      borderRadius: Number.parseFloat(style.borderTopLeftRadius || "0"),
      borderWidth: Number.parseFloat(style.borderTopWidth || "0"),
      buttonWidth: enterButton?.width || 0,
      metaWidth: meta?.width || 0,
    };
  });
  expect(focusGeometry.borderRadius).toBeGreaterThanOrEqual(14);
  expect(focusGeometry.borderWidth).toBe(1);
  expect(focusGeometry.buttonWidth).toBeGreaterThan(0);
  expect(focusGeometry.buttonWidth).toBeLessThan(focusGeometry.metaWidth * 0.7);

  await page.locator(".main-feed-post-overlay-backdrop").dispatchEvent("mousedown");
  await expect(page.locator(".main-feed-post-overlay-backdrop")).toHaveCount(0);

  const readerCard = page.locator(".main-recipe-card.is-reader").first();
  await readerCard.scrollIntoViewIfNeeded();
  await readerCard.locator(".main-reader-work-trigger").click();
  const readerBackdrop = page.locator(".main-feed-post-overlay-backdrop");
  const readerShell = page.locator(".main-feed-post-overlay-shell");
  await expect(readerShell).toBeVisible();

  const readOverlayGeometry = () => readerBackdrop.evaluate((node) => {
    const shell = node.querySelector(".main-feed-post-overlay-shell");
    const frame = node.querySelector(".main-feed-post-overlay-frame.is-reader-work");
    const footer = node.querySelector(".main-feed-reader-overlay-footer");
    const shellBox = shell?.getBoundingClientRect();
    const frameBox = frame?.getBoundingClientRect();
    const footerBox = footer?.getBoundingClientRect();
    return {
      centerDelta: shellBox
        ? Math.abs((shellBox.top + shellBox.height / 2) - window.innerHeight / 2)
        : 999,
      shellTop: shellBox?.top || 0,
      shellBottom: shellBox?.bottom || 0,
      frameBottom: frameBox?.bottom || 0,
      footerBottom: footerBox?.bottom || 0,
      frameHeight: frame?.clientHeight || 0,
      frameScrollHeight: frame?.scrollHeight || 0,
      viewportHeight: window.innerHeight,
      backdropColor: window.getComputedStyle(node).backgroundColor,
    };
  });

  const phoneReaderGeometry = await readOverlayGeometry();
  expect(phoneReaderGeometry.centerDelta).toBeLessThanOrEqual(2);
  expect(phoneReaderGeometry.shellTop).toBeGreaterThanOrEqual(17);
  expect(phoneReaderGeometry.shellBottom).toBeLessThanOrEqual(phoneReaderGeometry.viewportHeight - 17);
  expect(phoneReaderGeometry.frameBottom).toBeLessThanOrEqual(phoneReaderGeometry.shellBottom);
  expect(phoneReaderGeometry.footerBottom).toBeLessThanOrEqual(phoneReaderGeometry.shellBottom);
  expect(phoneReaderGeometry.frameScrollHeight).toBeGreaterThan(phoneReaderGeometry.frameHeight);
  expect(phoneReaderGeometry.backdropColor).toBe("rgba(0, 0, 0, 0.8)");

  await page.setViewportSize({ width: 820, height: 1180 });
  const tabletReaderGeometry = await readOverlayGeometry();
  expect(tabletReaderGeometry.centerDelta).toBeLessThanOrEqual(2);
  expect(tabletReaderGeometry.shellTop).toBeGreaterThanOrEqual(47);
  expect(tabletReaderGeometry.shellBottom).toBeLessThanOrEqual(tabletReaderGeometry.viewportHeight - 47);
  expect(tabletReaderGeometry.frameScrollHeight).toBeGreaterThan(tabletReaderGeometry.frameHeight);
  expect(tabletReaderGeometry.backdropColor).toBe("rgba(0, 0, 0, 0.76)");
});

for (const viewport of [{ width: 1440, height: 900 }, { width: 820, height: 1180 }]) {
  test(`feed auto-loads the next page near the bottom without a load-more control at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await mockAuthenticatedApi(page, { useDefaultTabletFeed: true, usePinnedWorkbenchFixture: true });
    await page.goto("/main/feed");
    await waitForAppReady(page, ".main-feed-section");

    const packetCards = page.locator(".main-feed-packet-shell");
    await expect(packetCards.first()).toBeVisible();
    await expect(page.getByRole("button", { name: "Load more" })).toHaveCount(0);
    const initialCardCount = await packetCards.count();

    const secondPage = page.waitForResponse((response) => {
      const url = new URL(response.url());
      return url.pathname.endsWith("/rora/main/feed/joined-verses")
        && url.searchParams.get("before") === "feed-page-2"
        && response.status() === 200;
    });
    await page.locator(".main-packet-list").evaluate((node) => {
      node.scrollTo({ top: node.scrollHeight, behavior: "auto" });
    });
    await secondPage;
    await expect.poll(async () => packetCards.count()).toBeGreaterThan(initialCardCount);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
  });
}
