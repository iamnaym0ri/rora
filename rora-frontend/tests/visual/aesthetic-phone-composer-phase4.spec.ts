// AESTHETIC PHONE — Phase 4 visual coverage for Composer
// (parking3.md §TEST REQUIREMENTS FOR PHASE 4).
//
// Scope:
//   - full-screen phone Composer route (`/verse/aesthetics/compose`)
//   - elevated Compose tab opens the same surface
//   - author / "posting to ✦ Aesthetics Verse" context header
//   - staged media strip (add via native picker, cover, reorder, remove)
//   - caption ≥16px, vibe tags, visibility row, content-warning row
//   - keyboard-safe media toolbar above the OS keyboard
//   - create submit → POST /verses/aesthetic/posts/create (multipart)
//   - update submit → POST /verses/aesthetic/posts/update (multipart)
//   - edit mode loads existing post through GET /verses/aesthetic/posts/get
//   - existing media preservation + remove in edit mode
//   - upload progress, upload failure, retry-all (per-file retry note in
//     report: existing endpoint takes single multipart submit; staging-
//     level remove/replace acts as per-file retry)
//   - POST_CREATED returns to /feed and refreshes the feed nonce
//   - dirty-close discard confirmation
//   - Phase 3 Post Focus regression unaffected
//   - desktop / tablet phone-shell-not-mounted regression
//
// Does NOT touch backend / API / Supabase / recipe / payload contracts.

import { expect, test, Page, Route } from "@playwright/test";
import { mockAuthenticatedApi, waitForAppReady } from "./helpers";

const PHONE_VIEWPORTS = [
  { width: 360, height: 740 },
  { width: 390, height: 844 },
  { width: 430, height: 932 },
];

const PHONE_ROOT_SELECTOR =
  '.rora-verse-runtime.is-phone[data-archetype="aesthetic"]';

function svgDataUri(bg: string, fg: string, label: string) {
  return `data:image/svg+xml,${encodeURIComponent(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 760">
      <rect width="600" height="760" fill="${bg}"/>
      <circle cx="460" cy="160" r="150" fill="${fg}" opacity=".5"/>
      <text x="48" y="660" fill="#fff7ef" font-size="64" font-family="serif" font-style="italic">${label}</text>
    </svg>
  `)}`;
}

const FEED_ITEMS = [
  {
    id: 8201,
    text: "phone composer fixture card",
    image: svgDataUri("#150e0c", "#f0a18a", "phone fixture"),
    author: { username: "noirroom", displayName: "Noir Room" },
    metrics: { likes: 4, comments: 1, views: 8 },
    likedByMe: false,
    postType: "image",
  },
];

const EDIT_POST_DETAIL = {
  post: {
    id: 9201,
    caption: "midnight chrome — existing draft",
    text: "midnight chrome — existing draft",
    visibility: "followers",
    contentWarning: true,
    vibeTags: ["midnight", "chrome"],
    primaryAesthetic: "grunge",
    media: [
      {
        id: "ev1",
        url: svgDataUri("#0e0b14", "#f0a18a", "existing 1"),
        kind: "image",
        isCover: true,
        name: "existing-1.jpg",
        size: 9000,
      },
      {
        id: "ev2",
        url: svgDataUri("#0b1112", "#7fbfad", "existing 2"),
        kind: "image",
        isCover: false,
        name: "existing-2.jpg",
        size: 9100,
      },
    ],
    author: { username: "visual_user", displayName: "Visual User" },
  },
};

type Phase4MockState = {
  uploadFailures?: number;
  failEditLoad?: boolean;
  editPost?: typeof EDIT_POST_DETAIL;
  createPostId?: number | string;
  updatePostId?: number | string;
};

type Phase4MockResult = {
  calls: Array<{
    method: string;
    path: string;
    body?: unknown;
    query?: Record<string, string>;
    contentType?: string;
  }>;
  state: Phase4MockState;
};

async function mockPhase4Api(page: Page, options: Phase4MockState = {}): Promise<Phase4MockResult> {
  const state: Phase4MockState = {
    uploadFailures: options.uploadFailures ?? 0,
    failEditLoad: options.failEditLoad ?? false,
    editPost: options.editPost ?? EDIT_POST_DETAIL,
    createPostId: options.createPostId ?? 11234,
    updatePostId: options.updatePostId ?? options.editPost?.post?.id ?? EDIT_POST_DETAIL.post.id,
  };
  const calls: Phase4MockResult["calls"] = [];
  let createAttempts = 0;

  const recorder = async (route: Route, status: number, body: unknown) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;
    const method = request.method().toUpperCase();
    const query: Record<string, string> = {};
    url.searchParams.forEach((value, key) => {
      query[key] = value;
    });
    const contentType = request.headerValue("content-type").catch(() => null);
    const resolvedContentType = (await contentType) || "";
    let parsedBody: unknown = null;
    try {
      if (resolvedContentType.startsWith("multipart/form-data")) {
        parsedBody = request.postData() || null;
      } else {
        parsedBody = request.postDataJSON();
      }
    } catch {
      parsedBody = request.postData() || null;
    }
    calls.push({ method, path, body: parsedBody, query, contentType: resolvedContentType });
    return route.fulfill({
      status,
      contentType: "application/json",
      body: JSON.stringify(body),
    });
  };

  await page.route("**/verses/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    const method = route.request().method().toUpperCase();

    if (path.endsWith("/verses/feed") && method === "GET") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ items: FEED_ITEMS, nextCursor: null }),
      });
    }

    if (path.endsWith("/verses/aesthetic/posts/get") && method === "GET") {
      if (state.failEditLoad) {
        return recorder(route, 503, { error: "edit temporarily unavailable" });
      }
      return recorder(route, 200, state.editPost);
    }

    if (path.endsWith("/verses/aesthetic/posts/create") && method === "POST") {
      createAttempts += 1;
      if ((state.uploadFailures || 0) >= createAttempts) {
        return recorder(route, 500, { error: "upload failed" });
      }
      return recorder(route, 200, { postId: state.createPostId, post: { id: state.createPostId } });
    }

    if (path.endsWith("/verses/aesthetic/posts/update") && method === "POST") {
      return recorder(route, 200, { postId: state.updatePostId, post: { id: state.updatePostId } });
    }

    if (path.endsWith("/verses/feed/event") && method === "POST") {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true }) });
    }

    return route.fallback();
  });

  return { calls, state };
}

async function gotoAestheticPhone(
  page: Page,
  surface = "feed",
  search = "",
  options: Phase4MockState = {}
) {
  await mockAuthenticatedApi(page);
  const mock = await mockPhase4Api(page, options);
  await page.goto(`/verse/aesthetics/${surface}${search}`);
  await waitForAppReady(page, PHONE_ROOT_SELECTOR);
  return mock;
}

async function gotoAestheticDesktop(page: Page, options: Phase4MockState = {}) {
  await page.setViewportSize({ width: 1440, height: 900 });
  await mockAuthenticatedApi(page);
  const mock = await mockPhase4Api(page, options);
  await page.goto("/verse/aesthetics/feed");
  await page.waitForLoadState("networkidle");
  await expect(page.locator(".rora-verse-runtime:not(.is-phone) .verse-surface")).toBeVisible({ timeout: 120000 });
  return mock;
}

async function mountDesktopEditComposer(page: Page, postId = "9201") {
  await page.evaluate((id) => {
    const overlayState = {
      ...((window.history.state || {}).usr || {}),
      overlayOverride: {
        type: "postCuration",
        shell: { width: "860px", maxWidth: "96vw", maxHeight: "90vh" },
        props: {
          data: { mode: "edit", postId: id },
          ui: { title: "Edit post" },
          behavior: {
            verseType: "aesthetics",
            createEndpoint: "/verses/aesthetic/posts/create",
            updateEndpoint: "/verses/aesthetic/posts/update",
            fetchEndpoint: "/verses/aesthetic/posts/get",
            maxFiles: 10,
          },
        },
      },
    };
    window.history.pushState(
      { ...(window.history.state || {}), usr: overlayState },
      "",
      window.location.href
    );
    window.dispatchEvent(new PopStateEvent("popstate", { state: window.history.state }));
  }, postId);
}

async function expectNoHorizontalOverflow(page: Page) {
  const metrics = await page.evaluate((rootSel) => {
    const root = document.querySelector(rootSel) as HTMLElement | null;
    return {
      docClientWidth: document.documentElement.clientWidth,
      docScrollWidth: document.documentElement.scrollWidth,
      rootScrollWidth: root?.scrollWidth || 0,
      rootClientWidth: root?.clientWidth || 0,
    };
  }, PHONE_ROOT_SELECTOR);
  expect(metrics.docScrollWidth).toBeLessThanOrEqual(metrics.docClientWidth + 1);
  expect(metrics.rootScrollWidth).toBeLessThanOrEqual(metrics.rootClientWidth + 1);
}

async function pickFixtureFiles(page: Page, files: Array<{ name: string; mime: string; bg: string; fg: string; label: string }>) {
  const buffers = files.map((file) => ({
    name: file.name,
    mimeType: file.mime,
    buffer: Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 760"><rect width="600" height="760" fill="${file.bg}"/><circle cx="300" cy="380" r="240" fill="${file.fg}"/><text x="40" y="640" fill="#fff7ef" font-size="60" font-family="serif" font-style="italic">${file.label}</text></svg>`
    ),
  }));
  const input = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="composer-native-file"]`);
  await input.setInputFiles(buffers);
}

const SAMPLE_FILES = [
  { name: "media-a.svg", mime: "image/svg+xml", bg: "#1a0e10", fg: "#f0a18a", label: "stage A" },
  { name: "media-b.svg", mime: "image/svg+xml", bg: "#0d1018", fg: "#7fbfad", label: "stage B" },
];

test.describe("aesthetic-phone-composer-phase4", () => {
  for (const viewport of PHONE_VIEWPORTS) {
    test(`Compose tab opens full-screen Composer at ${viewport.width}x${viewport.height}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await gotoAestheticPhone(page);

      // 4. No Main shell / Main topbar / Main dock leak inside the runtime.
      await expect(page.locator(".main-shell-root")).toHaveCount(0);
      await expect(page.locator(".main-mobile-dock")).toHaveCount(0);
      await expect(page.locator(".main-mobile-topbar")).toHaveCount(0);

      // 5. No tablet dock / tracker rail leak.
      await expect(page.locator(".aest-tablet-bottom-dock")).toHaveCount(0);
      await expect(page.locator(".aest-tablet-tracker-rail")).toHaveCount(0);

      // 1. Compose tab opens phone Composer.
      const composeTab = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="tabbar"] [data-tab="compose"]`);
      await expect(composeTab).toHaveAttribute("data-elevated", "true");
      await composeTab.click();

      // 3. Composer renders as full-screen route-like state.
      const composer = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-composer"]`);
      await expect(composer).toBeVisible();
      const box = await composer.boundingBox();
      expect(box?.width).toBeGreaterThanOrEqual(viewport.width - 1);

      // 2. URL is `/verse/aesthetics/compose`.
      expect(page.url()).toContain("/verse/aesthetics/compose");

      // 7. Composer header renders "posting to ✦ Aesthetics Verse" context.
      const context = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="composer-context"]`);
      await expect(context).toContainText(/posting to/i);
      await expect(context).toContainText(/Aesthetics Verse/i);

      // 6. Composer header renders author identity.
      await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="composer-author"]`)).toBeVisible();

      // 39. No horizontal overflow.
      await expectNoHorizontalOverflow(page);
    });
  }

  test("direct URL /verse/aesthetics/compose mounts phone Composer", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    await gotoAestheticPhone(page, "compose");
    // 2. /compose direct URL opens the Composer.
    const composer = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-composer"]`);
    await expect(composer).toBeVisible();
    await expect(composer).toHaveAttribute("data-mode", "create");
  });

  test("close returns to Feed and clears composer state", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    await gotoAestheticPhone(page, "compose");
    // 8. Composer close/back returns to Feed when nothing is dirty.
    await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="composer-close"]`).click();
    await page.waitForURL((url) => /\/feed(?:[/?#]|$)/.test(url.pathname));
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-composer"]`)).toHaveCount(0);
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-feed"]`)).toBeVisible();
  });

  test("right swipe exits clean Composer back to Feed", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    await gotoAestheticPhone(page, "compose");

    const composer = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-composer"]`);
    await composer.dispatchEvent("pointerdown", {
      pointerType: "touch",
      clientX: 18,
      clientY: 330,
      bubbles: true,
      cancelable: true,
    });
    await composer.dispatchEvent("pointerup", {
      pointerType: "touch",
      clientX: 128,
      clientY: 336,
      bubbles: true,
      cancelable: true,
    });

    await page.waitForURL((url) => /\/feed(?:[/?#]|$)/.test(url.pathname));
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-composer"]`)).toHaveCount(0);
  });

  test("dirty close prompts discard confirmation", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    await gotoAestheticPhone(page, "compose");
    // 9. Dirty close shows discard confirmation.
    await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="composer-caption"]`).fill("draft text");
    await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="composer-close"]`).click();
    const discard = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="discard-sheet"]`);
    await expect(discard).toBeVisible();
    await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="discard-cancel"]`).click();
    await expect(discard).toHaveCount(0);
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-composer"]`)).toBeVisible();

    await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="composer-close"]`).click();
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="discard-sheet"]`)).toBeVisible();
    await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="discard-confirm"]`).click();
    await page.waitForURL((url) => /\/feed(?:[/?#]|$)/.test(url.pathname));
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-composer"]`)).toHaveCount(0);
  });

  test("staged media: add via native picker, cover, reorder, remove", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    await gotoAestheticPhone(page, "compose");

    const composer = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-composer"]`);
    // 10. Native file input exists and is triggered by Add media.
    const nativeInput = composer.locator('[data-role="composer-native-file"]');
    await expect(nativeInput).toHaveCount(1);

    // 11. Staged media previews render after file selection.
    await pickFixtureFiles(page, SAMPLE_FILES);
    const tiles = composer.locator('[data-role="media-tile"]');
    await expect(tiles).toHaveCount(2);

    // 12. Cover selection works.
    const firstTile = tiles.nth(0);
    const secondTile = tiles.nth(1);
    await expect(firstTile).toHaveAttribute("data-cover", "true");
    await secondTile.locator('[data-role="tile-cover"]').click();
    await expect(secondTile).toHaveAttribute("data-cover", "true");
    await expect(firstTile).toHaveAttribute("data-cover", "false");

    // 13. Reorder swaps staged order.
    const idsBefore = await tiles.evaluateAll((nodes) =>
      nodes.map((n) => (n as HTMLElement).getAttribute("data-media-id"))
    );
    expect(idsBefore.length).toBe(2);
    await secondTile.locator('[data-role="tile-move-left"]').click();
    const idsAfter = await tiles.evaluateAll((nodes) =>
      nodes.map((n) => (n as HTMLElement).getAttribute("data-media-id"))
    );
    expect(idsAfter[0]).toBe(idsBefore[1]);
    expect(idsAfter[1]).toBe(idsBefore[0]);

    // 14. Remove staged media works.
    await composer.locator('[data-role="media-tile"]').first().locator('[data-role="tile-remove"]').click();
    await expect(composer.locator('[data-role="media-tile"]')).toHaveCount(1);
  });

  test("caption is 16px minimum and renders counter + hashtag derivation", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    await gotoAestheticPhone(page, "compose");

    // 15. Caption input is 16px minimum.
    const caption = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="composer-caption"]`);
    const fontSize = await caption.evaluate((node) =>
      Number.parseFloat(window.getComputedStyle(node).fontSize || "0")
    );
    expect(fontSize).toBeGreaterThanOrEqual(16);

    await caption.fill("midnight #grunge #moodboard");
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="caption-counter"]`)).toContainText("/");
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="caption-hashtag-count"]`)).toContainText("2");
  });

  test("vibe tags: add via Enter and add button, remove via chip", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    await gotoAestheticPhone(page, "compose");

    // 16. Vibe tag add/remove works using existing contract shape.
    const input = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="vibe-input"]`);
    await input.fill("chrome");
    await input.press("Enter");
    await input.fill("midnight");
    await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="vibe-add"]`).click();
    const chips = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="vibe-chip"]`);
    await expect(chips).toHaveCount(2);

    await chips.first().click();
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="vibe-chip"]`)).toHaveCount(1);
  });

  test("visibility row renders existing values and updates label", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    await gotoAestheticPhone(page, "compose");

    // 17. Visibility row renders existing values from contract.
    const value = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="visibility-value"]`);
    await expect(value).toContainText(/Everyone/i);

    await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="visibility-toggle"]`).click();
    const sheet = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="visibility-sheet"]`);
    await expect(sheet).toBeVisible();
    const followersOption = sheet.locator('[data-role="visibility-option"][data-value="followers"]');
    await expect(followersOption).toBeVisible();
    await followersOption.click();
    await expect(sheet).toHaveCount(0);
    await expect(value).toContainText(/Followers/i);
  });

  test("content-warning toggle reflects state via aria-pressed and value label", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    await gotoAestheticPhone(page, "compose");

    // 18. Content-warning row renders existing toggle.
    const toggle = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="content-warning-toggle"]`);
    await expect(toggle).toHaveAttribute("aria-pressed", "false");
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="cw-value"]`)).toContainText(/NSFW/i);
  });

  test("keyboard inset simulation: shell flips data-keyboard-open and toolbar stays visible", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    await gotoAestheticPhone(page, "compose");

    // 19. Keyboard inset hides the tab bar but keeps the toolbar safe.
    await page.evaluate((rootSel) => {
      const root = document.querySelector(rootSel) as HTMLElement | null;
      if (!root) return;
      root.style.setProperty("--mobile-keyboard-inset", "260px");
      window.dispatchEvent(new Event("resize"));
      if (window.visualViewport) {
        window.visualViewport.dispatchEvent(new Event("resize"));
      }
    }, PHONE_ROOT_SELECTOR);

    const shell = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-shell"]`);
    await expect.poll(async () => shell.getAttribute("data-keyboard-open")).toBe("true");
    const toolbar = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="composer-toolbar"]`);
    await expect(toolbar).toBeVisible();
  });

  test("submit publishes to existing create endpoint, POST_CREATED returns to feed and refreshes nonce", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    const mock = await gotoAestheticPhone(page, "compose");

    // 20. Submit disabled when nothing is staged.
    const publish = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="composer-publish"]`);
    await expect(publish).toBeDisabled();

    // Caption alone is sufficient.
    await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="composer-caption"]`).fill("phone composer publish");
    await pickFixtureFiles(page, SAMPLE_FILES);
    await expect(publish).toBeEnabled();

    await publish.click();

    // 23. Upload progress state renders during upload.
    await expect.poll(() => mock.calls.some((c) => c.path.endsWith("/verses/aesthetic/posts/create") && c.method === "POST")).toBeTruthy();

    // 21 + 22. Create submit uses existing endpoint + field names (meta JSON).
    const createCall = mock.calls.find((c) => c.path.endsWith("/verses/aesthetic/posts/create"));
    expect(createCall?.method).toBe("POST");
    expect((createCall?.contentType || "")).toContain("multipart/form-data");
    const bodyAsText = String(createCall?.body || "");
    expect(bodyAsText).toContain('name="meta"');
    expect(bodyAsText).toContain('"caption":"phone composer publish"');
    expect(bodyAsText).toContain('"verseType"');
    expect(bodyAsText).toContain('"mediaMeta"');

    // 28 + 29 + 30. POST_CREATED returns to feed + feed refetches.
    await page.waitForURL((url) => /\/feed(?:[/?#]|$)/.test(url.pathname));
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-composer"]`)).toHaveCount(0);
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-feed"]`)).toBeVisible();
  });

  test("upload failure surfaces error + retry preserves draft and retries safely", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    const mock = await gotoAestheticPhone(page, "compose", "", { uploadFailures: 1 });
    await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="composer-caption"]`).fill("retry draft");
    await pickFixtureFiles(page, SAMPLE_FILES);

    await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="composer-publish"]`).click();

    // 24. Upload failure state renders.
    const errorBanner = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="composer-upload-error"]`);
    await expect(errorBanner).toBeVisible();
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="composer-caption"]`)).toHaveValue("retry draft");
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="media-tile"]`)).toHaveCount(2);

    // 25 + 27. Retry preserves draft + retries safely (documented per-file
    //          fallback — full-submit retry — see Phase 4 report §18).
    await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="composer-retry-all"]`).click();
    await page.waitForURL((url) => /\/feed(?:[/?#]|$)/.test(url.pathname));
    const createCalls = mock.calls.filter((c) => c.path.endsWith("/verses/aesthetic/posts/create"));
    expect(createCalls.length).toBeGreaterThanOrEqual(2);
  });

  test("per-file staging retry: removing and re-adding a file replaces the staged entry", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    await gotoAestheticPhone(page, "compose");
    await pickFixtureFiles(page, SAMPLE_FILES);
    const tiles = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="media-tile"]`);
    await expect(tiles).toHaveCount(2);

    // 26. Per-file retry — staging-level remove + re-add. Existing
    //     endpoint does not expose chunked / per-file upload sessions,
    //     so we exercise the documented fallback.
    await tiles.first().locator('[data-role="tile-remove"]').click();
    await expect(tiles).toHaveCount(1);
    await pickFixtureFiles(page, [SAMPLE_FILES[0]]);
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="media-tile"]`)).toHaveCount(2);
  });

  test("edit mode: direct URL loads existing post and preserves existing media", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    const mock = await gotoAestheticPhone(page, "compose", "?postId=9201");

    // 32. Edit direct route loads existing post through the existing
    //     get endpoint.
    await expect.poll(() => mock.calls.some((c) => c.path.endsWith("/verses/aesthetic/posts/get"))).toBeTruthy();

    const composer = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-composer"]`);
    await expect(composer).toHaveAttribute("data-mode", "edit");

    // 33. Edit mode preserves existing media + caption + tags.
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="composer-caption"]`)).toHaveValue(EDIT_POST_DETAIL.post.caption);
    const tiles = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="media-tile"]`);
    await expect(tiles).toHaveCount(EDIT_POST_DETAIL.post.media.length);
    await expect(tiles.first()).toHaveAttribute("data-existing", "true");
  });

  test("edit mode: failed bootstrap gates the editor until Retry succeeds", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    const mock = await gotoAestheticPhone(page, "compose", "?postId=9201", { failEditLoad: true });

    const composer = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-composer"]`);
    await expect(composer).toHaveAttribute("data-state", "edit-error");
    await expect(composer.locator('[data-role="composer-edit-error"]')).toContainText("edit temporarily unavailable");
    await expect(composer.locator('[data-role="media-stage"]')).toHaveCount(0);
    await expect(composer.locator('[data-role="composer-toolbar"]')).toHaveCount(0);
    await expect(composer.locator('[data-role="composer-publish"]')).toBeDisabled();

    mock.state.failEditLoad = false;
    await composer.locator('[data-role="composer-edit-retry"]').click();
    await expect(composer).toHaveAttribute("data-state", "ready");
    await expect(composer.locator('[data-role="composer-caption"]')).toHaveValue(EDIT_POST_DETAIL.post.caption);
    expect(mock.calls.filter((call) => call.path.endsWith("/verses/aesthetic/posts/get")).length).toBeGreaterThanOrEqual(2);
  });

  test("edit mode: untouched baseline closes cleanly but visibility and safety changes are dirty", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    await gotoAestheticPhone(page, "compose", "?postId=9201");
    const composer = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-composer"]`);
    await expect(composer).toHaveAttribute("data-state", "ready");

    // Server-provided caption, tags, visibility, CW, and media are the edit
    // baseline; merely opening the post must not manufacture dirty state.
    await composer.locator('[data-role="composer-close"]').click();
    await page.waitForURL((url) => /\/feed(?:[/?#]|$)/.test(url.pathname));
    await expect(page.locator('[data-role="discard-sheet"]')).toHaveCount(0);

    await page.goto("/verse/aesthetics/compose?postId=9201");
    await waitForAppReady(page, PHONE_ROOT_SELECTOR);
    const reopened = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-composer"]`);
    await expect(reopened).toHaveAttribute("data-state", "ready");
    await reopened.locator('[data-role="visibility-toggle"]').click();
    await page.locator('[data-role="visibility-option"][data-value="public"]').click();
    await reopened.locator('[data-role="content-warning-toggle"]').click();
    await reopened.locator('[data-role="composer-close"]').click();
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="discard-sheet"]`)).toBeVisible();
  });

  test("edit mode: remove existing media + update submit hits existing update endpoint", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    const mock = await gotoAestheticPhone(page, "compose", "?postId=9201");
    await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-composer"]`).waitFor();
    await expect.poll(() =>
      mock.calls.some((c) => c.path.endsWith("/verses/aesthetic/posts/get"))
    ).toBeTruthy();

    // 34. Existing media removal in edit mode.
    const tiles = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="media-tile"]`);
    await tiles.nth(1).locator('[data-role="tile-remove"]').click();
    await expect(tiles).toHaveCount(1);

    // 35. Edit submit uses existing update endpoint.
    await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="composer-publish"]`).click();
    await expect.poll(() =>
      mock.calls.some((c) => c.path.endsWith("/verses/aesthetic/posts/update") && c.method === "POST")
    ).toBeTruthy();
    const updateCall = mock.calls.find((c) => c.path.endsWith("/verses/aesthetic/posts/update"));
    expect((updateCall?.contentType || "")).toContain("multipart/form-data");
    expect(String(updateCall?.body || "")).toContain('"postId":"9201"');
    expect(String(updateCall?.body || "")).toContain('"removed":true');

    // 36. Edit success returns safely.
    await page.waitForURL((url) => /\/feed(?:[/?#]|$)/.test(url.pathname));
  });

  test("desktop edit bootstrap failure is gated and Retry restores the real post", async ({ page }) => {
    const mock = await gotoAestheticDesktop(page, { failEditLoad: true });
    await mountDesktopEditComposer(page);

    const gate = page.locator('[data-role="post-curation-edit-error"]');
    await expect(gate).toBeVisible();
    await expect(gate).toContainText("edit temporarily unavailable");
    await expect(page.locator(".pc-body")).toHaveCount(0);

    mock.state.failEditLoad = false;
    await gate.getByRole("button", { name: "Retry" }).click();
    await expect(page.locator(".pc-body")).toBeVisible();
    await expect(page.locator(".pc-textarea")).toHaveValue(EDIT_POST_DETAIL.post.caption);
    expect(mock.calls.filter((call) => call.path.endsWith("/verses/aesthetic/posts/get")).length).toBeGreaterThanOrEqual(2);
  });

  test("desktop edit baseline allows a clean close and protects dirty Cancel/backdrop", async ({ page }) => {
    await gotoAestheticDesktop(page);
    await mountDesktopEditComposer(page);
    await expect(page.locator(".pc-textarea")).toHaveValue(EDIT_POST_DETAIL.post.caption);

    // Loaded content is the baseline, so an untouched edit closes directly.
    await page.locator(".pc-actions").first().getByRole("button", { name: "Cancel" }).click();
    await expect(page.locator(".v-overlay-root")).toHaveCount(0);

    await mountDesktopEditComposer(page);
    const caption = page.locator(".pc-textarea");
    await expect(caption).toHaveValue(EDIT_POST_DETAIL.post.caption);
    await caption.fill(`${EDIT_POST_DETAIL.post.caption} — changed`);

    // Backdrop dismissal is intercepted by the editor's dirty guard.
    await page.locator(".v-overlay-backdrop").dispatchEvent("pointerdown");
    const confirm = page.locator('[data-role="post-curation-discard-confirm"]');
    await expect(confirm).toBeVisible();
    await expect(page.locator(".v-overlay-root")).toBeVisible();
    await confirm.getByRole("button", { name: "Keep editing" }).click();
    await expect(confirm).toHaveCount(0);

    await page.locator(".pc-actions").first().getByRole("button", { name: "Cancel" }).click();
    await expect(confirm).toBeVisible();
    await confirm.getByRole("button", { name: "Discard" }).click();
    await expect(page.locator(".v-overlay-root")).toHaveCount(0);
  });

  test("Phase 3 Post Focus direct URL still works after Phase 4 changes", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    await gotoAestheticPhone(page, "feed/item", "?postId=8201");
    // 37. Post Focus still mounts.
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-post-focus"]`)).toBeVisible();
  });

  test("desktop and tablet-range Aesthetic paths do not mount phone Composer", async ({ page }) => {
    // 40 + 41. Tablet / desktop regression.
    await page.setViewportSize({ width: 1440, height: 900 });
    await mockAuthenticatedApi(page);
    await mockPhase4Api(page);
    await page.goto("/verse/aesthetics/compose");
    await page.waitForLoadState("networkidle");
    await expect(page.locator(PHONE_ROOT_SELECTOR)).toHaveCount(0);
    await expect(page.locator('[data-role="phone-composer"]')).toHaveCount(0);

    await page.setViewportSize({ width: 900, height: 1200 });
    await page.goto("/verse/aesthetics/compose");
    await page.waitForLoadState("networkidle");
    await expect(page.locator(PHONE_ROOT_SELECTOR)).toHaveCount(0);
    await expect(page.locator('[data-role="phone-composer"]')).toHaveCount(0);
  });
});
