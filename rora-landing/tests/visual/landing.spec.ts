import { expect, test } from "@playwright/test";

// Real interactions and geometry protect the product story; screenshots alone cannot.
test.use({
  viewport: { width: 1440, height: 1000 },
  contextOptions: { reducedMotion: "reduce" },
});

async function prepare(page) {
  await page.goto("/");
  await page.getByRole("button", { name: "See what Rora prepares" }).click();
  await expect(page.locator(".creation-lab")).toHaveAttribute(
    "data-phase",
    "ready",
  );
}

async function expectInside(page, childSelector, parentSelector) {
  const rects = await page.evaluate(
    ({ childSelector, parentSelector }) => {
      const c = document.querySelector(childSelector).getBoundingClientRect();
      const p = document.querySelector(parentSelector).getBoundingClientRect();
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

test("opening and public handoffs are complete without API mutations", async ({
  page,
}) => {
  const errors: string[] = [],
    mutations: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("request", (request) => {
    if (!["GET", "HEAD"].includes(request.method()))
      mutations.push(request.url());
  });
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    "Your people.",
  );
  await expect(
    page.getByRole("link", { name: "Find your place", exact: true }),
  ).toHaveAttribute("href", "https://rorasocial.com/");
  await expect(
    page.getByRole("link", { name: "Get started", exact: true }),
  ).toHaveAttribute(
    "href",
    "https://rorasocial.com/register?next=%2Fmain%2Fverses",
  );
  await expect(
    page.getByRole("link", { name: "Get started with Rora", exact: true }),
  ).toHaveAttribute("href", "https://rorasocial.com/");
  await expect(
    page.getByRole("link", { name: "Log in", exact: true }).first(),
  ).toHaveAttribute("href", "https://rorasocial.com/");
  await expect(
    page.getByRole("link", { name: "Log in", exact: true }).last(),
  ).toHaveAttribute(
    "href",
    "https://rorasocial.com/login?next=%2Fmain%2Fverses",
  );
  await expect(
    page.getByRole("link", { name: "Explore the Aesthetic Verse" }),
  ).toHaveAttribute(
    "href",
    "https://rorasocial.com/login?next=%2Fverse%2Faesthetics%2Ffeed",
  );
  await expect(
    page.getByRole("link", { name: "Terms", exact: true }),
  ).toHaveAttribute("href", "https://rorasocial.com/terms");
  await expect(
    page.getByRole("link", { name: "Privacy", exact: true }),
  ).toHaveAttribute("href", "https://rorasocial.com/privacy");
  await page.getByRole("link", { name: "Take a look" }).click();
  await expect(
    page.getByRole("heading", { name: "Come on in." }),
  ).toBeInViewport();
  expect(errors).toEqual([]);
  expect(mutations).toEqual([]);
});

test("keyboard entry, series, work inspection, real capture and Escape return", async ({
  page,
}) => {
  await page.goto("/");
  const opener = page.getByRole("button", {
    name: "Enter Soft Focus, Showcase Wall example",
  });
  await opener.focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await expect(dialog.locator("[data-work]")).toHaveCount(3);
  await dialog
    .getByRole("button", { name: /^Out in the city/ })
    .click();
  await expect(dialog.locator("[data-work]")).toHaveCount(2);
  await expect(dialog.locator(".gallery-status")).toContainText(
    "2 of 3 works",
  );
  await dialog.locator('[data-work="alley"]').click();
  await expect(
    dialog.getByRole("heading", { name: "Side streets", exact: true }),
  ).toBeFocused();
  await dialog.getByRole("button", { name: "Back to the wall" }).click();
  await dialog.getByRole("button", { name: "See a real Verse" }).click();
  await expect(
    dialog.getByRole("img", { name: "An actual Showcase Wall in Rora" }),
  ).toBeVisible();
  await dialog.getByRole("button", { name: "Back to the example" }).click();
  await dialog
    .getByRole("button", { name: "Back to places", exact: true })
    .focus();
  await page.keyboard.press("Shift+Tab");
  expect(
    await page.evaluate(() =>
      document.querySelector("dialog").contains(document.activeElement),
    ),
  ).toBe(true);
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(opener).toBeFocused();
  expect(await page.evaluate(() => document.body.style.overflow)).toBe("");
});

test("Reader opens authored writing and Room Network permits a local member contribution", async ({
  page,
}) => {
  const mutations: string[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST") mutations.push(request.url());
  });
  await page.goto("/");
  await page
    .getByRole("button", { name: "Enter Side Notes, Reader example" })
    .click();
  await page
    .getByRole("button", { name: "Read the story", exact: true })
    .click();
  await expect(page.locator(".reader-article h4")).toBeFocused();
  await expect(page.locator(".reader-article")).toContainText(
    "I started writing these things down",
  );
  await expect(page.locator(".reader-article > .mini-label")).toContainText(
    "min read",
  );
  await page.locator(".reader-next button").click();
  await expect(page.locator(".reader-article h4")).toHaveText(
    "The long way home",
  );
  await page.getByRole("button", { name: "Back to the archive" }).click();
  await expect(page.locator(".reader-index button")).toHaveCount(3);
  await page.keyboard.press("Escape");
  await page
    .getByRole("button", { name: "Enter After Hours, Room Network example" })
    .click();
  await page
    .getByRole("button", { name: "# introductions", exact: true })
    .click();
  await expect(page.locator(".room-unread")).toHaveCount(0);
  await page.getByRole("button", { name: "Send a hello", exact: true }).click();
  await expect(page.locator(".message-yours")).toContainText("Hi everyone.");
  await expect(page.locator(".message-yours time")).toHaveText("just now");
  await expect(page.locator(".room-members")).toContainText("HERE NOW · 3");
  await expect(
    page.getByRole("button", { name: "Hello sent in this example" }),
  ).toBeDisabled();
  await page
    .getByRole("button", { name: "# what youre making", exact: true })
    .click();
  await expect(page.locator(".conversation")).toContainText(
    "Calling it Soft Focus.",
  );
  expect(mutations).toEqual([]);
});

test("prepared creation has an empty wall and gains its first series only from a contribution", async ({
  page,
}) => {
  const mutations: string[] = [];
  page.on("request", (request) => {
    if (!["GET", "HEAD"].includes(request.method()))
      mutations.push(request.url());
  });
  await page.goto("/");
  await expect(
    page.getByRole("combobox", { name: "Example Verse access" }),
  ).toHaveValue("invite_only");
  await page
    .getByRole("combobox", { name: "Example Verse access" })
    .selectOption("unlisted");
  await expect(page.locator(".access-hint")).toContainText(
    "Not listed in the Library",
  );
  await page.getByRole("button", { name: "Add a cover, if you like" }).click();
  await page.getByRole("button", { name: "See what Rora prepares" }).click();
  const gallery = page.locator(".lab-preview .gallery");
  await expect(gallery.locator("[data-work]")).toHaveCount(0);
  await expect(gallery.getByRole("navigation").getByRole("button")).toHaveCount(
    1,
  );
  await expect(
    gallery.getByRole("button", { name: "All works 0" }),
  ).toBeVisible();
  await expect(
    gallery.getByRole("img", {
      name: "The cover chosen for this example Verse",
    }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Add “Blue hour”" }),
  ).toBeFocused();
  await page.getByRole("button", { name: "Add “Blue hour”" }).click();
  await expect(gallery.locator("[data-work]")).toHaveCount(1);
  await expect(
    gallery.getByRole("button", { name: /^Color studies/ }),
  ).toBeVisible();
  await expect(gallery.locator("[data-work]")).toBeFocused();
  await page.getByRole("button", { name: "Reset", exact: true }).click();
  await expect(page.locator(".creation-lab")).toHaveAttribute(
    "data-phase",
    "idea",
  );
  await expect(
    page.getByRole("combobox", { name: "Example Verse access" }),
  ).toHaveValue("invite_only");
  await expect(page.locator(".lab-preview [data-work]")).toHaveCount(0);
  expect(mutations).toEqual([]);
});

test("three compatible arrangements preserve the Verse and its works; members cannot author its wall", async ({
  page,
}) => {
  await prepare(page);
  await page.getByRole("button", { name: "Add “Blue hour”" }).click();
  await page.getByRole("button", { name: "Preview an invited member" }).click();
  await expect(page.locator(".preview-perspective")).toContainText(
    "Ellis is here.",
  );
  await expect(
    page.getByRole("button", { name: "Add two more studies" }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Exhibition Promenade", exact: true }),
  ).toBeDisabled();
  await expect(page.locator(".controls-lock")).toContainText(
    "Publishing and appearance stay with Jules",
  );
  await page
    .getByRole("button", { name: "Back to owner", exact: true })
    .click();
  await page.getByRole("button", { name: "Add two more studies" }).click();
  const gallery = page.locator(".lab-preview .gallery");
  const geometries = [];
  for (const [label, id] of [
    ["Home Rail", "rail"],
    ["Exhibition Promenade", "promenade"],
    ["Catalogue Cabinet", "cabinet"],
  ]) {
    await page.getByRole("button", { name: label, exact: true }).click();
    await expect(gallery).toHaveAttribute("data-layout", id);
    await expect(gallery.locator("[data-work]")).toHaveCount(3);
    await expect(gallery.locator(".gallery-identity")).toHaveText("Soft Focus");
    geometries.push(
      await gallery.locator('[data-work="blue"]').evaluate((el) => {
        const r = el.getBoundingClientRect();
        return [Math.round(r.width), Math.round(r.height)];
      }),
    );
  }
  expect(new Set(geometries.map(JSON.stringify)).size).toBe(3);
  await page
    .getByRole("button", { name: "Lilac Exhibition", exact: true })
    .click();
  await expect(gallery).toHaveAttribute("data-preset", "lilac");
  await page
    .getByRole("button", { name: "Paper Archive", exact: true })
    .click();
  await expect(gallery).toHaveCSS("background-color", "rgb(242, 233, 215)");
  await expect(gallery.locator('[data-work="blue"]')).toContainText(
    "Blue hour",
  );
});

for (const [width, height] of [
  [375, 812],
  [768, 1024],
  [1440, 1000],
]) {
  test(`Main carries each kind into its correct surface at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await page.goto("/");
    for (const mode of ["A photo", "A story", "A conversation"]) {
      await page.getByRole("button", { name: mode, exact: true }).click();
      const room = mode === "A conversation";
      await expect(page.locator(".main-demo-shell > header")).toContainText(
        room ? "Rora.Messages" : "Rora.Feed",
      );
      await expect(page.locator(".native-post")).toHaveCount(room ? 0 : 1);
      await page
        .getByRole("button", {
          name: room ? "Find it in Messages" : "See it on Main",
          exact: true,
        })
        .click();
      await expect(page.locator(".main-bridge")).toHaveClass(/has-arrived/);
      await expectInside(page, ".carried-piece", ".arrival-slot");
      await expect(
        page.locator(".bridge-action"),
      ).toHaveText(room ? /Enter After Hours/ : /Open (Soft Focus|Side Notes)/);
      const button = page.locator(".carried-piece > button");
      await button.click();
      await expect(page.getByRole("dialog")).toBeVisible();
      if (room) await expect(page.locator(".conversation")).toBeVisible();
      else if (mode === "A photo")
        await expect(page.locator(".work-detail h3")).toHaveText("Blue hour");
      else await expect(page.locator(".reader-index")).toBeVisible();
      await page.keyboard.press("Escape");
    }
    await page
      .getByRole("button", { name: "In After Hours", exact: true })
      .click();
    await expect(page.locator(".persona-card")).toContainText(
      "jules.afterdark",
    );
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  });
}

test("passive motion plays, pauses, stays paused on reload, and rests offscreen", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  const piece = page.locator(".piece-photo");
  await expect(piece).toHaveCSS("animation-play-state", "running");
  const first = await piece.evaluate((el) => getComputedStyle(el).transform);
  await page.waitForTimeout(500);
  expect(await piece.evaluate((el) => getComputedStyle(el).transform)).not.toBe(
    first,
  );
  await page
    .getByRole("button", { name: "Pause animations", exact: true })
    .click();
  const paused = await piece.evaluate((el) => getComputedStyle(el).transform);
  await page.waitForTimeout(250);
  expect(await piece.evaluate((el) => getComputedStyle(el).transform)).toBe(
    paused,
  );
  await page.reload();
  await expect(page.locator(".landing")).toHaveAttribute(
    "data-motion",
    "false",
  );
  await page
    .getByRole("button", { name: "Enter Soft Focus, Showcase Wall example" })
    .click();
  await expect(page.getByRole("dialog")).toHaveCSS("opacity", "1");
  await page.keyboard.press("Escape");
  await page
    .getByRole("button", { name: "Play animations", exact: true })
    .click();
  await page.getByRole("button", { name: "See what Rora prepares" }).click();
  await page.getByRole("button", { name: "Add “Blue hour”" }).click();
  await page.locator('.lab-preview [data-work="blue"]').click();
  await expect(page.getByRole("dialog")).toHaveCSS("opacity", "1");
  await expect(
    page
      .getByRole("dialog")
      .getByRole("heading", { name: "Blue hour", exact: true }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.locator('.lab-preview [data-work="blue"]')).toBeFocused();
  await page.locator("#aesthetic").scrollIntoViewIfNeeded();
  await expect(page.locator(".opening")).toHaveAttribute(
    "data-in-view",
    "false",
  );
  await expect(piece).toHaveCSS("animation-play-state", "paused");
});

test("reduced motion and failed images retain the complete experience", async ({
  page,
}) => {
  await page.route("**/images/*.webp", (route) => route.abort());
  await page.goto("/");
  await expect(page.locator(".landing")).toHaveAttribute(
    "data-motion",
    "false",
  );
  await expect(page.locator(".piece-photo .media-fallback")).toContainText(
    "Blue hair and pink light",
  );
  await expect(
    page.getByRole("link", { name: "Find your place", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Look inside the Aesthetic Verse" })
    .click();
  await expect(
    page.getByRole("dialog").locator(".media-fallback"),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "See what Rora prepares" }).click();
  await expect(page.locator(".creation-lab")).toHaveAttribute(
    "data-phase",
    "ready",
  );
  await page.getByRole("button", { name: "Add “Blue hour”" }).click();
  await expect(
    page.locator('.lab-preview [data-work="blue"] .media-fallback'),
  ).toContainText("Blue hour");
});

test("narrow and intermediate layouts retain readable headings, visible controls and beta views", async ({
  page,
}) => {
  for (const width of [360, 390, 540, 1024, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    expect(
      await page.evaluate(() => {
        const headline = document.querySelector("h1").getBoundingClientRect();
        return (
          headline.left >= 0 &&
          headline.right <= innerWidth &&
          document.documentElement.scrollWidth === innerWidth
        );
      }),
    ).toBe(true);
    await expect(
      page.getByRole("link", { name: "Get started", exact: true }),
    ).toBeVisible();
    expect(
      await page.locator(".idea-sheet h3").evaluate((el) =>
        el.innerText.replace(/\s+/g, " "),
      ),
    ).toContain("A little place for your point of view.");
  }
  await page.setViewportSize({ width: 390, height: 844 });
  for (const [label, view] of [
    ["Find your next fascination", "feed"],
    ["Explore a different mood", "explore"],
    ["Make a corner of it yours", "profile"],
  ]) {
    await page.getByRole("button", { name: label, exact: true }).click();
    await expect(page.locator(".aesthetic-phone img")).toHaveAttribute(
      "src",
      `/images/phone-${view}.webp`,
    );
    await expect
      .poll(() =>
        page
          .locator(".aesthetic-phone img")
          .evaluate(
            (img: HTMLImageElement) => img.complete && img.naturalWidth > 0,
          ),
      )
      .toBe(true);
  }
  const footerTop = () =>
    page
      .locator(".site-footer")
      .evaluate((el) => el.getBoundingClientRect().top + window.scrollY);
  const before = await footerTop();
  await page.getByRole("button", { name: "Who can come in?" }).click();
  await expect(page.locator(".question.is-open")).toContainText(
    "Unlisted spaces are reachable by address",
  );
  expect(Math.abs((await footerTop()) - before)).toBeLessThanOrEqual(1);
});

test("optional answers open in place without moving the wordmark, and the wordmark is the logo", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator(".site-header .wordmark svg[role='img']")).toHaveAttribute(
    "aria-label",
    "Rora",
  );
  await expect(page.locator(".footer-wordmark svg[role='img']")).toBeVisible();
  const footerTop = () =>
    page
      .locator(".site-footer")
      .evaluate((el) => el.getBoundingClientRect().top + window.scrollY);
  const before = await footerTop();
  for (const name of [
    "What can I make?",
    "Who can come in?",
    "Does Rora create my content?",
    "Can I be someone different in each place?",
    "How do people find my Verse?",
    "How do I start?",
  ]) {
    await page.getByRole("button", { name, exact: true }).click();
    await expect(
      page.locator(".question.is-open > button"),
    ).toHaveText(new RegExp(name.replace("?", "\\?")));
    expect(Math.abs((await footerTop()) - before)).toBeLessThanOrEqual(1);
  }
});
