import { expect, test, type Page, type TestInfo } from "@playwright/test";

// Release 2.2.19k (owner, 19 Nov: E2–E5; contract S7 "Render-page contract"): the website's link-preview render pages.
// The public preview model is answered here, so no backend is needed; pictures are inline SVG. Each ready render is
// saved beside the results (link-preview-<case>-<w>x<h>.png) for the owner to look at before go-live.
// Run (coordinator): npx playwright test tests/visual/link-preview-render.spec.ts

const SIZES = [{ width: 1080, height: 1080 }, { width: 1200, height: 628 }];

const picture = (fill: string, width = 1600, height = 1000) => `data:image/svg+xml;utf8,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="${fill}"/>`
  + `<circle cx="${width / 2}" cy="${height / 2}" r="${height / 4}" fill="#f4f1ea"/></svg>`,
)}`;

const verseCard = {
  verseId: 330, name: "Art.my", slug: "art-my", visibility: "public", recipeKey: "showcase_wall", templateKey: "showcase_wall",
  heroImageUrl: picture("#2b1d3f"), accentColor: "#c8a2ff", memberCount: 128,
  author: { name: "Nova", username: "nova", pfp: picture("#111", 200, 200), tappable: false },
  stats: { likeCount: 12, commentCount: 4, shareCount: 3 },
  identity: { name: "Art.my", descriptionState: "present", description: "Works from the studio, every week." },
};

const CASES: Record<string, { type: string; id: string; body: unknown }> = {
  "post-image": {
    type: "post", id: "501",
    body: { ok: true, type: "post", model: {
      packetId: "501", verse: { verseId: 330, verseKey: "showcase_wall", recipeKey: "showcase_wall", verseName: "Art.my" },
      payload: { mediaPresentation: { contentKind: "image", mediaItems: [{ url: picture("#5b2a86"), kind: "image" }] } },
      content: { contentId: "501", authorUsername: "nova" }, meta: { createdAt: "2026-11-18T10:00:00Z" },
    } },
  },
  "post-reader": {
    type: "post", id: "502",
    body: { ok: true, type: "post", model: {
      packetId: "502", packetType: "post", verse: { verseId: 318, verseKey: "reader", recipeKey: "reader", verseName: "Ink Hall", colour: { scheme: "dark", value: "#0b0b10" } },
      payload: {
        text: "The lamp was still warm when she came back for the letters.",
        extra: {
          feedPresentation: { recipeKey: "reader" },
          recipeContent: { title: "The Letters", topic: "Fiction", excerpt: "The lamp was still warm when she came back for the letters. Nobody had touched the desk." },
        },
        engagement: { v: 1, kind: "reader", views: { count: 1200 }, comments: { count: 4, enabled: true }, shares: { count: 5 }, saves: { count: 9, byMe: false }, shareable: true },
      },
      content: { contentId: "502", authorUsername: "rhea" }, meta: { createdAt: "2026-11-17T09:00:00Z" },
    } },
  },
  verse: { type: "verse", id: "330", body: { ok: true, type: "verse", model: verseCard } },
  invite: { type: "invite", id: "Ab3dE5gH9k", body: { ok: true, type: "invite", model: verseCard } },
  profile: {
    type: "profile", id: "nova",
    body: { ok: true, type: "profile", model: { username: "nova", displayName: "Nova K", pfp: picture("#1d3b58", 400, 400), banner: picture("#3b1d2a", 1500, 500) } },
  },
  "profile-no-banner": {
    type: "profile", id: "plain",
    body: { ok: true, type: "profile", model: { username: "plain", displayName: "Plain", pfp: "" } },
  },
};

async function answerModel(page: Page, body: unknown, status = 200) {
  const seen: { cookie?: string }[] = [];
  await page.route("**/api/share/preview-model/**", async (route) => {
    seen.push({ cookie: route.request().headers().cookie });
    await route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
  });
  return seen;
}

const readyState = (page: Page) => page.evaluate(() => document.documentElement.dataset.previewReady || "");

async function render(page: Page, testInfo: TestInfo, name: string, size: { width: number; height: number }) {
  const { type, id, body } = CASES[name];
  const seen = await answerModel(page, body);
  await page.setViewportSize(size);
  await page.goto(`/__preview/${type}/${id}?v=1&w=${size.width}&h=${size.height}`);
  await expect.poll(() => readyState(page), { timeout: 8_000 }).toBe("1");
  const box = await page.locator("#rora-preview-root").boundingBox();
  expect(box).toEqual({ x: 0, y: 0, width: size.width, height: size.height });
  const scroll = await page.evaluate(() => ({
    width: document.documentElement.scrollWidth, height: document.documentElement.scrollHeight,
    innerWidth: window.innerWidth, innerHeight: window.innerHeight,
  }));
  expect(scroll.width).toBeLessThanOrEqual(scroll.innerWidth);
  expect(scroll.height).toBeLessThanOrEqual(scroll.innerHeight);
  // No app around it: no dock, top bar, sign-in screen or gate.
  await expect(page.locator(".main-bottom-dock, .main-mobile-topbar, .main-top-chrome, .auth-shell, .native-launch-hold")).toHaveCount(0);
  expect(seen.length).toBeGreaterThan(0);
  expect(seen.every((request) => !request.cookie)).toBe(true);
  await page.locator("#rora-preview-root").screenshot({ path: testInfo.outputPath(`link-preview-${name}-${size.width}x${size.height}.png`) });
}

test.describe("link-preview render pages (S7)", () => {
  for (const size of SIZES) {
    for (const name of Object.keys(CASES)) {
      test(`${name} at ${size.width}x${size.height} is ready, exact and alone`, async ({ page }, testInfo) => {
        await render(page, testInfo, name, size);
      });
    }
  }

  test("a post's picture fills the frame", async ({ page }, testInfo) => {
    await render(page, testInfo, "post-image", SIZES[0]);
    const fit = await page.locator(".rora-link-preview-image").evaluate((img) => ({
      objectFit: getComputedStyle(img).objectFit, width: img.getBoundingClientRect().width, height: img.getBoundingClientRect().height,
    }));
    expect(fit).toEqual({ objectFit: "cover", width: 1080, height: 1080 });
  });

  test("a Reader work is its Joined-feed card", async ({ page }, testInfo) => {
    await render(page, testInfo, "post-reader", SIZES[0]);
    await expect(page.locator("#rora-preview-root .main-share-packet-preview .main-recipe-card.is-reader")).toHaveCount(1);
  });

  // 2.2.19n (owner, 20 Nov: N23): "that whole box should show the hero image and overlayed on the bottom left is the
  // verse name". The logo is the server's (no container, S9), so the page draws none.
  for (const name of ["verse", "invite"]) {
    for (const size of SIZES) {
      test(`a ${name} link is its hero filling the frame with its name on the bottom left (${size.width}x${size.height})`, async ({ page }, testInfo) => {
        await render(page, testInfo, name, size);
        const hero = page.locator("#rora-preview-root .rora-link-preview-verse.has-picture > img.rora-link-preview-verse-hero");
        await expect(hero).toHaveCount(1);
        expect(await hero.boundingBox()).toEqual({ x: 0, y: 0, width: size.width, height: size.height });
        const title = page.locator("#rora-preview-root .rora-link-preview-verse-name");
        await expect(title).toHaveText("Art.my");
        const box = await title.boundingBox();
        expect(box!.x).toBeLessThan(size.width * 0.1);
        expect(box!.y + box!.height).toBeGreaterThan(size.height * 0.82);
        await expect(page.locator("#rora-preview-root .main-profile-verse-card")).toHaveCount(0);
      });
    }
  }

  // 2.2.19n (owner, 20 Nov: N24): "the pfp should be in the center then the Display name below it then the username
  // while the entire background is the banner image".
  for (const size of SIZES) {
    test(`a profile is its banner with the picture, name and username centred (${size.width}x${size.height})`, async ({ page }, testInfo) => {
      await render(page, testInfo, "profile", size);
      const root = page.locator("#rora-preview-root");
      expect(await root.locator(".rora-link-preview-profile-banner").boundingBox()).toEqual({ x: 0, y: 0, width: size.width, height: size.height });
      const centre = async (selector: string) => { const b = (await root.locator(selector).boundingBox())!; return { x: b.x + b.width / 2, top: b.y, bottom: b.y + b.height }; };
      const pfp = await centre(".rora-link-preview-profile-pfp");
      const name = await centre(".rora-link-preview-profile-names strong");
      const handle = await centre(".rora-link-preview-profile-names span");
      for (const part of [pfp, name, handle]) expect(Math.abs(part.x - size.width / 2)).toBeLessThanOrEqual(2);
      expect(pfp.bottom).toBeLessThanOrEqual(name.top);
      expect(name.bottom).toBeLessThanOrEqual(handle.top + 1);
      await expect(root.locator(".rora-link-preview-profile-names strong")).toHaveText("Nova K");
      await expect(root.locator(".rora-link-preview-profile-names span")).toHaveText("@nova");
    });
  }

  test("a refused model draws nothing and says so", async ({ page }) => {
    await answerModel(page, { ok: true, refused: true });
    await page.setViewportSize(SIZES[0]);
    await page.goto("/__preview/profile/minor?v=1&w=1080&h=1080");
    await expect.poll(() => readyState(page), { timeout: 8_000 }).toBe("refused");
    await expect(page.locator("#rora-preview-root > *")).toHaveCount(0);
  });

  test("a missing model or a failing server says refused", async ({ page }) => {
    await answerModel(page, { ok: false, error: "nope" }, 500);
    await page.setViewportSize(SIZES[1]);
    await page.goto("/__preview/post/404?v=1&w=1200&h=628");
    await expect.poll(() => readyState(page), { timeout: 8_000 }).toBe("refused");
    await expect(page.locator("#rora-preview-root > *")).toHaveCount(0);
  });

  test("an unknown page type is refused without asking the server", async ({ page }) => {
    const seen = await answerModel(page, { ok: true, refused: true });
    await page.goto("/__preview/settings/1?v=1&w=1080&h=1080");
    await expect.poll(() => readyState(page), { timeout: 8_000 }).toBe("refused");
    expect(seen.length).toBe(0);
  });
});

// 2.2.19k (laptop note 2 to the server): the owner wants the preview to be the card "the way its displayed on rora",
// i.e. the phone form. Captured at a phone-width page with device-pixel-ratio 3, a 360 x 360 page gives the
// 1080 x 1080 square and 400 x 209 gives X's card. These renders are the ones shown to the owner.
test.describe("link-preview render pages at phone width, 3x", () => {
  test.use({ deviceScaleFactor: 3 });
  for (const name of ["post-reader", "verse", "profile", "post-image"]) {
    for (const size of [{ width: 360, height: 360 }, { width: 400, height: 209 }]) {
      test(`${name} at ${size.width}x${size.height} css (x3)`, async ({ page }, testInfo) => {
        const { type, id, body } = CASES[name];
        await answerModel(page, body);
        await page.setViewportSize(size);
        await page.goto(`/__preview/${type}/${id}?v=1&w=${size.width}&h=${size.height}`);
        await expect.poll(() => readyState(page), { timeout: 8_000 }).toBe("1");
        const box = await page.locator("#rora-preview-root").boundingBox();
        expect(box).toEqual({ x: 0, y: 0, width: size.width, height: size.height });
        await page.locator("#rora-preview-root").screenshot({ path: testInfo.outputPath(`phone3x-${name}-${size.width * 3}x${size.height * 3}.png`) });
      });
    }
  }
});
