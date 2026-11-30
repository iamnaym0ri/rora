import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";

// Real assertions on the production build at /landing/: where every button goes, the website's exact CSP, alt text,
// readable sizes on a phone, no sideways scroll, the headings, plus the interactions that carry the product story.
test.use({
  viewport: { width: 1440, height: 1000 },
  contextOptions: { reducedMotion: "reduce" },
});

// The Content-Security-Policy rorasocial.com sends with every page (rora-frontend/vercel.json, source /(.*)).
const vercel = JSON.parse(
  readFileSync(new URL("../../../rora-frontend/vercel.json", import.meta.url), "utf8"),
);
const CSP: string = vercel.headers
  .find((row) => row.source === "/(.*)")
  .headers.find((h) => h.key.toLowerCase() === "content-security-policy").value;

const APP = "https://rorasocial.com";
const APP_STORE = "https://apps.apple.com/app/id6839752537";

// Serve the page with the website's CSP and record every violation the browser reports.
async function withWebsiteCsp(page: Page) {
  await page.addInitScript(() => {
    (window as any).__csp = [];
    document.addEventListener("securitypolicyviolation", (e) =>
      (window as any).__csp.push(`${e.violatedDirective} ${e.blockedURI}`),
    );
  });
  await page.route((url) => url.pathname.startsWith("/landing"), async (route) => {
    if (route.request().resourceType() !== "document") return route.continue();
    const response = await route.fetch();
    await route.fulfill({
      response,
      headers: { ...response.headers(), "content-security-policy": CSP },
    });
  });
}

async function prepare(page: Page) {
  await page.goto("./");
  await page.getByRole("button", { name: "See what Rora prepares" }).click();
  await expect(page.locator(".creation-lab")).toHaveAttribute(
    "data-phase",
    "ready",
  );
}

async function expectInside(page: Page, childSelector: string, parentSelector: string) {
  const rects = await page.evaluate(
    ({ childSelector, parentSelector }) => {
      const c = document.querySelector(childSelector)!.getBoundingClientRect();
      const p = document.querySelector(parentSelector)!.getBoundingClientRect();
      return {
        left: c.left - p.left,
        top: c.top - p.top,
        right: p.right - c.right,
        bottom: p.bottom - c.bottom,
      };
    },
    { childSelector, parentSelector },
  );
  for (const value of Object.values(rects))
    expect(value).toBeGreaterThanOrEqual(-1);
}

test("every call to action goes where it says, with no API calls", async ({
  page,
}) => {
  const errors: string[] = [],
    mutations: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("request", (request) => {
    if (!["GET", "HEAD"].includes(request.method()))
      mutations.push(request.url());
  });
  await page.goto("./");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    /Create a world\s*for your world\./,
  );
  const href = (name: string) =>
    page.getByRole("link", { name, exact: true }).first();
  await expect(href("Get Rora")).toHaveAttribute("href", "#get");
  await expect(href("Use Rora on the web")).toHaveAttribute("href", APP);
  await expect(href("Sign in")).toHaveAttribute("href", `${APP}/login`);
  await expect(
    page.getByRole("link", { name: "Download Rora on the App Store" }),
  ).toHaveAttribute("href", APP_STORE);
  await expect(href("Join the waitlist")).toHaveAttribute("href", "/waitlist/");
  await expect(
    page.getByRole("link", { name: "Open the Aesthetic Verse" }),
  ).toHaveAttribute("href", `${APP}/login?next=%2Fverse%2Faesthetics%2Ffeed`);
  const footer = page.getByRole("contentinfo");
  for (const [name, target] of [
    ["Sign in", "/login"],
    ["Terms", "/terms"],
    ["Privacy", "/privacy"],
    ["Community Guidelines", "/community-guidelines"],
    ["Child Safety", "/child-safety"],
    ["Contact", "/contact"],
  ])
    await expect(
      footer.getByRole("link", { name, exact: true }),
    ).toHaveAttribute("href", `${APP}${target}`);
  // Android is in closed testing: no Google Play badge or link anywhere.
  expect(await page.locator('a[href*="play.google.com"]').count()).toBe(0);
  await page.getByRole("link", { name: "Get Rora", exact: true }).first().click();
  await expect(page.locator("#get")).toBeInViewport();
  expect(errors).toEqual([]);
  expect(mutations).toEqual([]);
});

for (const [width, height, mobile] of [
  [390, 844, true],
  [1440, 900, false],
] as const) {
  test(`no CSP violation under the website's policy, and every image loads, at ${width}px`, async ({
    browser,
  }) => {
    const context = await browser.newContext({
      viewport: { width, height },
      isMobile: mobile,
      hasTouch: mobile,
      reducedMotion: "reduce",
      baseURL: "http://127.0.0.1:4178/landing/",
    });
    const page = await context.newPage();
    const failed: string[] = [];
    page.on("response", (r) => {
      if (r.status() >= 400) failed.push(`${r.status()} ${r.url()}`);
    });
    page.on("console", (m) => {
      if (m.type() === "error") failed.push(`console: ${m.text()}`);
    });
    await withWebsiteCsp(page);
    await page.goto("./");
    // Scroll the whole page so every lazy image is requested, then open a product screen.
    await page.evaluate(async () => {
      for (let y = 0; y < document.body.scrollHeight; y += 500) {
        scrollTo(0, y);
        await new Promise((r) => setTimeout(r, 40));
      }
    });
    await page.waitForLoadState("networkidle");
    const broken = await page.evaluate(() =>
      [...document.images]
        .filter((img) => img.getClientRects().length && !(img.complete && img.naturalWidth > 0))
        .map((img) => img.getAttribute("src")),
    );
    expect(broken).toEqual([]);
    await page.getByRole("button", { name: "See your feed in the app" }).click();
    await expect(
      page.getByRole("dialog").getByRole("img", { name: "Your feed" }),
    ).toBeVisible();
    await expect
      .poll(() =>
        page
          .getByRole("dialog")
          .locator("img")
          .evaluate((img: HTMLImageElement) => img.naturalWidth),
      )
      .toBeGreaterThan(0);
    await page.keyboard.press("Escape");
    await page.waitForLoadState("networkidle");
    expect(await page.evaluate(() => (window as any).__csp)).toEqual([]);
    expect(failed).toEqual([]);
    await context.close();
  });
}

test("readable on a phone: no sideways scroll, no text under 12px, body copy at 16px", async ({
  page,
}) => {
  for (const width of [360, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("./");
    await page.evaluate(() => document.fonts.ready);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
    ).toBe(0);
    const small = await page.evaluate(() => {
      const rows: string[] = [];
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        const el = walker.currentNode.parentElement;
        if (!walker.currentNode.textContent!.trim() || !el) continue;
        // Drawn mock-ups that are one image to assistive technology keep their scale.
        if (el.closest('[aria-hidden="true"], [role="img"], noscript, dialog')) continue;
        const cs = getComputedStyle(el);
        if (!el.getClientRects().length || cs.visibility === "hidden") continue;
        if (parseFloat(cs.fontSize) < 12)
          rows.push(`${cs.fontSize} ${walker.currentNode.textContent!.trim().slice(0, 30)}`);
      }
      return rows;
    });
    expect(small).toEqual([]);
    for (const selector of [
      ".opening-description",
      ".places-section .section-intro > p",
      ".how-strip p",
      ".safety-list p",
      ".get-tile p",
    ])
      await expect(page.locator(selector).first()).toHaveCSS("font-size", "16px");
  }
});

test("every image has alt text; decorative ones are hidden from assistive technology", async ({
  page,
}) => {
  await page.goto("./");
  const missing = await page.evaluate(() =>
    [...document.images]
      .filter((img) => {
        const alt = img.getAttribute("alt");
        if (alt === null) return true;
        return alt.trim() === "" && !img.closest('[aria-hidden="true"]');
      })
      .map((img) => img.getAttribute("src")),
  );
  expect(missing).toEqual([]);
});

test("meta, landmarks and headings: share preview, Smart App Banner, one h1, an FAQ heading, skip to content", async ({
  page,
  request,
}) => {
  await page.goto("./");
  const meta = (selector: string) =>
    page.locator(selector).first().getAttribute("content");
  expect(await meta('meta[name="description"]')).toContain("Create a world for your world.");
  expect(await meta('meta[property="og:image"]')).toBe(
    "https://rorasocial.com/landing/og-image.png",
  );
  expect(await meta('meta[name="twitter:card"]')).toBe("summary_large_image");
  expect(await meta('meta[name="apple-itunes-app"]')).toBe("app-id=6839752537");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    "href",
    "https://rorasocial.com/landing",
  );
  const og = await request.get("og-image.png");
  expect(og.status()).toBe(200);
  expect(og.headers()["content-type"]).toContain("image/png");
  await expect(page.locator('link[rel="icon"]')).toHaveAttribute(
    "href",
    "/landing/favicon-32.png",
  );
  await expect(page.locator("h1")).toHaveCount(1);
  await expect(page.locator(".skip-link")).toHaveAttribute("href", "#content");
  await expect(page.locator("main#content")).toHaveCount(1);
  await expect(page.getByRole("contentinfo")).toHaveCount(1);
  expect(
    await page.evaluate(() => !!document.querySelector("main footer")),
  ).toBe(false);
  await expect(
    page.getByRole("heading", { level: 2, name: "A few things you might be wondering" }),
  ).toBeVisible();
  await expect(page.locator(".question > h3 > button")).toHaveCount(12);
  // Decorative glyphs are never read aloud.
  const glyphs = await page.evaluate(() =>
    [...document.querySelectorAll("body *")]
      .filter((el) => [...el.childNodes].some((n) => n.nodeType === 3 && /[✳✦]/.test(n.textContent!)))
      .filter((el) => !el.closest('[aria-hidden="true"]'))
      .map((el) => el.outerHTML.slice(0, 60)),
  );
  expect(glyphs).toEqual([]);
});

test("Get Rora: the official App Store badge at 40px or more, the QR on wide screens only", async ({
  page,
}) => {
  await page.goto("./");
  const badge = page.locator(".app-store-badge img");
  await expect(badge).toHaveAttribute(
    "src",
    "/landing/badges/app-store-badge-black-en-us.svg",
  );
  expect((await badge.boundingBox())!.height).toBeGreaterThanOrEqual(40);
  await expect(page.locator(".get-qr img")).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator(".get-qr")).toBeHidden();
  expect((await badge.boundingBox())!.height).toBeGreaterThanOrEqual(40);
});

test("the headline never runs into the collage at laptop widths", async ({
  page,
}) => {
  for (const width of [1280, 1366, 1440, 1536]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("./");
    await page.evaluate(() => document.fonts.ready);
    const hits = await page.evaluate(() => {
      const range = document.createRange();
      range.selectNodeContents(document.querySelector("h1")!);
      const glyphs = [...range.getClientRects()];
      const pieces = [...document.querySelectorAll(".floating-piece")].map((el) =>
        el.getBoundingClientRect(),
      );
      return glyphs.filter((g) =>
        pieces.some((p) => g.right > p.left && g.left < p.right && g.bottom > p.top && g.top < p.bottom),
      ).length;
    });
    expect(hits, `${width}px`).toBe(0);
  }
});

test("keyboard entry, series, work inspection, the app screen and Escape return", async ({
  page,
}) => {
  await page.goto("./");
  const opener = page.getByRole("button", {
    name: "Enter Soft Focus, Showcase Wall example",
  });
  await opener.focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await expect(dialog.locator("[data-work]")).toHaveCount(3);
  await dialog.getByRole("button", { name: /^Out in the city/ }).click();
  await expect(dialog.locator("[data-work]")).toHaveCount(2);
  await expect(dialog.locator(".gallery-status")).toContainText("2 of 3 works");
  await dialog.locator('[data-work="alley"]').click();
  await expect(
    dialog.getByRole("heading", { name: "Side streets", exact: true }),
  ).toBeFocused();
  await dialog.getByRole("button", { name: "Back to the wall" }).click();
  await dialog.getByRole("button", { name: "See it in the app" }).click();
  await expect(
    dialog.getByRole("img", { name: "A Showcase Wall work in the Rora feed" }),
  ).toBeVisible();
  await dialog.getByRole("button", { name: "Back to the example" }).click();
  await dialog.getByRole("button", { name: "Back to places", exact: true }).focus();
  await page.keyboard.press("Shift+Tab");
  expect(
    await page.evaluate(() =>
      document.querySelector("dialog")!.contains(document.activeElement),
    ),
  ).toBe(true);
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(opener).toBeFocused();
  expect(await page.evaluate(() => document.body.style.overflow)).toBe("");
});

test("Reader opens authored writing; the Channel Hub permits a local member contribution", async ({
  page,
}) => {
  const mutations: string[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST") mutations.push(request.url());
  });
  await page.goto("./");
  await page.getByRole("button", { name: "Enter Side Notes, Reader example" }).click();
  await page.getByRole("button", { name: "Read the story", exact: true }).click();
  await expect(page.locator(".reader-article h4")).toBeFocused();
  await expect(page.locator(".reader-article")).toContainText(
    "I started writing these things down",
  );
  await page.locator(".reader-next button").click();
  await expect(page.locator(".reader-article h4")).toHaveText("The long way home");
  await page.getByRole("button", { name: "Back to the archive" }).click();
  await expect(page.locator(".reader-index button")).toHaveCount(3);
  await page.keyboard.press("Escape");
  await page
    .getByRole("button", { name: "Enter After Hours, Channel Hub example" })
    .click();
  // No app screen of a Channel Hub exists yet, so its dialog offers none.
  await expect(page.getByRole("button", { name: "See it in the app" })).toHaveCount(0);
  await page.getByRole("button", { name: "# introductions", exact: true }).click();
  await expect(page.locator(".room-unread")).toHaveCount(0);
  await page.getByRole("button", { name: "Send a hello", exact: true }).click();
  await expect(page.locator(".message-yours")).toContainText("Hi everyone.");
  await expect(page.locator(".room-members")).toContainText("HERE NOW · 3");
  await expect(
    page.getByRole("button", { name: "Hello sent in this example" }),
  ).toBeDisabled();
  expect(mutations).toEqual([]);
});

test("prepared creation has an empty wall and gains its first series only from a contribution", async ({
  page,
}) => {
  const mutations: string[] = [];
  page.on("request", (request) => {
    if (!["GET", "HEAD"].includes(request.method())) mutations.push(request.url());
  });
  await page.goto("./");
  const access = page.getByRole("combobox", { name: "Example Verse access" });
  await expect(access).toHaveValue("invite_only");
  await access.selectOption("unlisted");
  await expect(page.locator(".access-hint")).toHaveText(
    "Anyone with the link. Not listed in the Library.",
  );
  await page.getByRole("button", { name: "Add a cover, if you like" }).click();
  await page.getByRole("button", { name: "See what Rora prepares" }).click();
  const gallery = page.locator(".lab-preview .gallery");
  await expect(gallery.locator("[data-work]")).toHaveCount(0);
  await expect(gallery.getByRole("button", { name: "All works 0" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Add “Blue hour”" })).toBeFocused();
  await page.getByRole("button", { name: "Add “Blue hour”" }).click();
  await expect(gallery.locator("[data-work]")).toHaveCount(1);
  await expect(gallery.getByRole("button", { name: /^Color studies/ })).toBeVisible();
  await page.getByRole("button", { name: "Reset", exact: true }).click();
  await expect(page.locator(".creation-lab")).toHaveAttribute("data-phase", "idea");
  await expect(access).toHaveValue("invite_only");
  expect(mutations).toEqual([]);
});

test("three arrangements keep the Verse and its works; members cannot author its wall", async ({
  page,
}) => {
  await prepare(page);
  await page.getByRole("button", { name: "Add “Blue hour”" }).click();
  await page.getByRole("button", { name: "Preview an invited member" }).click();
  await expect(page.locator(".preview-perspective")).toContainText("Ellis is here.");
  await expect(
    page.getByRole("button", { name: "Exhibition Promenade", exact: true }),
  ).toBeDisabled();
  await page.getByRole("button", { name: "Back to owner", exact: true }).click();
  await page.getByRole("button", { name: "Add two more studies" }).click();
  const gallery = page.locator(".lab-preview .gallery");
  const geometries: string[] = [];
  for (const [label, id] of [
    ["Home Rail", "rail"],
    ["Exhibition Promenade", "promenade"],
    ["Catalogue Cabinet", "cabinet"],
  ]) {
    await page.getByRole("button", { name: label, exact: true }).click();
    await expect(gallery).toHaveAttribute("data-layout", id);
    await expect(gallery.locator("[data-work]")).toHaveCount(3);
    geometries.push(
      await gallery.locator('[data-work="blue"]').evaluate((el) => {
        const r = el.getBoundingClientRect();
        return JSON.stringify([Math.round(r.width), Math.round(r.height)]);
      }),
    );
  }
  expect(new Set(geometries).size).toBe(3);
  await page.getByRole("button", { name: "Paper Archive", exact: true }).click();
  await expect(gallery).toHaveCSS("background-color", "rgb(242, 233, 215)");
});

for (const [width, height] of [
  [375, 812],
  [768, 1024],
  [1440, 1000],
]) {
  test(`your feed carries each kind into the right place at ${width}px, with no Main post`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await page.goto("./");
    for (const mode of ["A photo", "A story", "A conversation"]) {
      await page.getByRole("button", { name: mode, exact: true }).click();
      const room = mode === "A conversation";
      await expect(page.locator(".main-demo-shell > header")).toContainText(
        room ? "Rora.Messages" : "Rora.Feed",
      );
      await expect(page.locator(".friends-corner")).toHaveCount(room ? 0 : 1);
      await expect(page.locator(".native-post")).toHaveCount(0);
      await page
        .getByRole("button", {
          name: room ? "Find it in Messages" : "See it in your feed",
          exact: true,
        })
        .click();
      await expect(page.locator(".main-bridge")).toHaveClass(/has-arrived/);
      await expectInside(page, ".carried-piece", ".arrival-slot");
      await page.locator(".carried-piece > button").click();
      await expect(page.getByRole("dialog")).toBeVisible();
      await page.keyboard.press("Escape");
    }
    // One @handle for every subaccount.
    for (const label of ["Your profile", "In Soft Focus", "In After Hours"]) {
      await page.getByRole("button", { name: label, exact: true }).click();
      await expect(page.locator(".persona-handle")).toHaveText("@jules");
    }
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    ).toBe(true);
  });
}

test("passive motion plays, pauses, stays paused on reload, and rests offscreen", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("./");
  const piece = page.locator(".piece-photo");
  await expect(piece).toHaveCSS("animation-play-state", "running");
  const first = await piece.evaluate((el) => getComputedStyle(el).transform);
  await page.waitForTimeout(500);
  expect(await piece.evaluate((el) => getComputedStyle(el).transform)).not.toBe(first);
  await page.getByRole("button", { name: "Pause animations", exact: true }).click();
  const paused = await piece.evaluate((el) => getComputedStyle(el).transform);
  await page.waitForTimeout(250);
  expect(await piece.evaluate((el) => getComputedStyle(el).transform)).toBe(paused);
  await page.reload();
  await expect(page.locator(".landing")).toHaveAttribute("data-motion", "false");
  await page.getByRole("button", { name: "Play animations", exact: true }).click();
  await page.locator("#aesthetic").scrollIntoViewIfNeeded();
  await expect(page.locator(".opening")).toHaveAttribute("data-in-view", "false");
  await expect(piece).toHaveCSS("animation-play-state", "paused");
});

test("reduced motion and failed images keep the whole experience", async ({
  page,
}) => {
  await page.route("**/images/*.webp", (route) => route.abort());
  await page.goto("./");
  await expect(page.locator(".landing")).toHaveAttribute("data-motion", "false");
  await expect(page.locator(".piece-photo .media-fallback")).toContainText(
    "Blue hair and pink light",
  );
  await expect(page.getByRole("link", { name: "Get Rora", exact: true }).first()).toBeVisible();
  await page.getByRole("button", { name: "Look inside the Aesthetic Verse" }).click();
  await expect(page.getByRole("dialog").locator(".media-fallback")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "See what Rora prepares" }).click();
  await page.getByRole("button", { name: "Add “Blue hour”" }).click();
  await expect(
    page.locator('.lab-preview [data-work="blue"] .media-fallback'),
  ).toContainText("Blue hour");
});

test("narrow and wide layouts keep the headline inside, the Aesthetic views switch, the FAQ opens in place", async ({
  page,
}) => {
  for (const width of [360, 390, 540, 1024, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("./");
    expect(
      await page.evaluate(() => {
        const headline = document.querySelector("h1")!.getBoundingClientRect();
        return (
          headline.left >= 0 &&
          headline.right <= innerWidth &&
          document.documentElement.scrollWidth === innerWidth
        );
      }),
    ).toBe(true);
    await expect(
      page.getByRole("link", { name: "Get Rora", exact: true }).first(),
    ).toBeVisible();
  }
  await page.setViewportSize({ width: 390, height: 844 });
  for (const [label, file] of [
    ["Find your next fascination", "store-aesthetic-feed"],
    ["Explore a different mood", "phone-explore"],
    ["Make a corner of it yours", "store-aesthetic-you"],
  ]) {
    await page.getByRole("button", { name: label, exact: true }).click();
    await expect(page.locator(".aesthetic-phone img")).toHaveAttribute(
      "src",
      `/landing/images/${file}.webp`,
    );
    await expect
      .poll(() =>
        page
          .locator(".aesthetic-phone img")
          .evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0),
      )
      .toBe(true);
  }
  // On a phone the FAQ reserves no empty space above the footer.
  expect(
    await page.locator(".questions").evaluate((el) => (el as HTMLElement).style.minHeight),
  ).toBe("");
  await page.getByRole("button", { name: "Who can come in?" }).click();
  await expect(page.locator(".question.is-open")).toContainText(
    "anyone with the link",
  );
});

test("on wider screens the FAQ answers open in place without moving the footer", async ({
  page,
}) => {
  await page.goto("./");
  await expect(page.locator(".site-header .wordmark svg[role='img']")).toHaveAttribute(
    "aria-label",
    "Rora",
  );
  const footerTop = () =>
    page
      .locator(".site-footer")
      .evaluate((el) => el.getBoundingClientRect().top + window.scrollY);
  const before = await footerTop();
  const names = await page.locator(".question > h3 > button").allTextContents();
  expect(names).toHaveLength(12);
  for (const name of names) {
    await page.getByRole("button", { name: name.trim(), exact: true }).click();
    await expect(page.locator(".question.is-open h3 > button")).toHaveText(name);
    expect(Math.abs((await footerTop()) - before)).toBeLessThanOrEqual(1);
  }
});
