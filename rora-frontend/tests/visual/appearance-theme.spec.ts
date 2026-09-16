// Appearance theme — visual capture in both modes.
//
// The static gates (test:theme-contrast, test:theme-dark-parity) prove the
// numbers and prove dark did not move. They cannot see what a browser actually
// composites: a gradient built from two tokens, an image with a dark background
// baked into the asset, an iframe or a third-party embed that never heard of
// the theme. This renders the real shell in both modes so those are visible.

import { expect, test } from "@playwright/test";
import { mockAuthenticatedApi, stabilizeForScreenshot, waitForAppReady } from "./helpers";

const MODES = ["dark", "light"] as const;

/** Picks the theme the way the app does, before the first paint of the route. */
async function useTheme(page: import("@playwright/test").Page, mode: string) {
  await page.addInitScript((value) => {
    try { window.localStorage.setItem("rora.theme", value); } catch { /* ignore */ }
  }, mode);
}

const SURFACES = [
  { name: "verse-hub", path: "/main/verses", ready: ".main-shell-root" },
  { name: "feed", path: "/main/feed", ready: ".main-shell-root" },
  { name: "settings", path: "/settings", ready: ".main-settings-rail, .main-settings-card" },
];

for (const mode of MODES) {
  for (const surface of SURFACES) {
    test(`appearance-${surface.name}-${mode}`, async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await useTheme(page, mode);
      await mockAuthenticatedApi(page);

      await page.goto(surface.path);
      await waitForAppReady(page, surface.ready);
      await stabilizeForScreenshot(page);

      // The controller must have resolved the stored choice onto the root.
      await expect(page.locator("html")).toHaveAttribute("data-rora-theme", mode);

      await page.screenshot({
        path: `test-results/appearance/${surface.name}-${mode}.png`,
        fullPage: false,
        animations: "disabled",
      });
    });
  }
}

/* Phone is a separate risk, not a smaller one: the shell has its own
   `.main-shell-root.is-phone` stylesheet with its own surfaces, and none of it
   was looked at while the desktop layout was being checked. */
for (const surface of [
  { name: "verse-hub", path: "/main/verses" },
  { name: "feed", path: "/main/feed" },
]) {
  test(`appearance-phone-${surface.name}-light`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await useTheme(page, "light");
    await mockAuthenticatedApi(page);

    await page.goto(surface.path);
    await waitForAppReady(page, ".main-shell-root");
    await stabilizeForScreenshot(page);

    await expect(page.locator("html")).toHaveAttribute("data-rora-theme", "light");
    await page.screenshot({
      path: `test-results/appearance/phone-${surface.name}-light.png`,
      animations: "disabled",
    });
  });
}

/* Surfaces migrated by the codemod but never rendered during review. */
for (const surface of [
  { name: "messages", path: "/main/messages" },
  { name: "overview", path: "/main/overview" },
]) {
  test(`appearance-${surface.name}-light`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await useTheme(page, "light");
    await mockAuthenticatedApi(page);

    await page.goto(surface.path);
    await waitForAppReady(page, ".main-shell-root");
    await stabilizeForScreenshot(page);

    await page.screenshot({
      path: `test-results/appearance/${surface.name}-light.png`,
      animations: "disabled",
    });
  });
}

/* "System" is the only choice whose resolution can change without a user
   action, and the only one with no explicit value to assert against — so it is
   the one most likely to be wrong and least likely to be noticed. */
for (const os of ["light", "dark"] as const) {
  test(`system theme follows a ${os} OS`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await useTheme(page, "system");
    await page.emulateMedia({ colorScheme: os });
    await mockAuthenticatedApi(page);

    await page.goto("/main/verses");
    await waitForAppReady(page, ".main-shell-root");
    await expect(page.locator("html")).toHaveAttribute("data-rora-theme", os);

    // And it must track a live OS change, not just the value at boot.
    const flipped = os === "light" ? "dark" : "light";
    await page.emulateMedia({ colorScheme: flipped });
    await expect(page.locator("html")).toHaveAttribute("data-rora-theme", flipped);
  });
}

test("an explicit choice beats the OS", async ({ page }) => {
  // The failure this guards: keying the theme off prefers-color-scheme alone,
  // which silently ignores anyone who picked Light on a dark-set machine.
  await page.setViewportSize({ width: 1440, height: 900 });
  await useTheme(page, "light");
  await page.emulateMedia({ colorScheme: "dark" });
  await mockAuthenticatedApi(page);

  await page.goto("/main/verses");
  await waitForAppReady(page, ".main-shell-root");
  await expect(page.locator("html")).toHaveAttribute("data-rora-theme", "light");
});

test("a Verse surface keeps its author's dark look under light chrome", async ({ page }) => {
  // The promise made to creators: a viewer's chrome preference does not
  // repaint their Verse. The isolation selector lives in theme.css; this is the
  // only check that it actually resolves.
  await page.setViewportSize({ width: 1440, height: 900 });
  await useTheme(page, "light");
  await mockAuthenticatedApi(page);

  await page.goto("/main/verses");
  await waitForAppReady(page, ".main-shell-root");

  const tokens = await page.evaluate(() => {
    const probe = document.createElement("div");
    probe.className = "verse-surface";
    document.body.appendChild(probe);
    const inside = getComputedStyle(probe);
    const read = (el: CSSStyleDeclaration, name: string) => el.getPropertyValue(name).trim();
    const result = {
      chromeInk: read(getComputedStyle(document.documentElement), "--rora-ink-a08"),
      verseInk: read(inside, "--rora-ink-a08"),
      verseText: read(inside, "--rora-text-primary"),
      verseScheme: inside.colorScheme,
    };
    probe.remove();
    return result;
  });

  // Chrome is light: its ink polarity is near-black. The Verse must stay white.
  expect(tokens.chromeInk).toContain("11, 15, 25");
  expect(tokens.verseInk).toContain("255, 255, 255");
  expect(tokens.verseText).toBe("#f6f8fc");
  expect(tokens.verseScheme).toBe("dark");
});

/* The gate that matches what people actually complain about.
 *
 * checkThemeContrast.mjs proves the token ladders are sound, but a token can be
 * sound and still be used wrongly — white text kept over what turned out to be
 * a 16% tint reads at 1.29:1 while every token involved is correct. Only the
 * composited result on a real page catches that, so this walks every rendered
 * control and fails on anything a reader could not read. */
for (const surface of [
  { name: "verse-hub", path: "/main/verses", width: 1440, height: 900 },
  { name: "verse-hub-phone", path: "/main/verses", width: 390, height: 844 },
  { name: "feed", path: "/main/feed", width: 1440, height: 900 },
  { name: "settings", path: "/settings", width: 1440, height: 900 },
]) {
  test(`no unreadable controls in light mode — ${surface.name}`, async ({ page }) => {
    await page.setViewportSize({ width: surface.width, height: surface.height });
    await useTheme(page, "light");
    await mockAuthenticatedApi(page);

    await page.goto(surface.path);
    await waitForAppReady(page, ".main-shell-root, .main-settings-card");
    await stabilizeForScreenshot(page);

    const failures = await page.evaluate(() => {
      const parse = (s: string) => {
        const m = s.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?/);
        return m ? { r: +m[1], g: +m[2], b: +m[3], a: m[4] === undefined ? 1 : +m[4] } : null;
      };
      const lum = ({ r, g, b }: any) => {
        const c = (v: number) => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; };
        return 0.2126 * c(r) + 0.7152 * c(g) + 0.0722 * c(b);
      };
      const over = (f: any, b: any) => ({
        r: f.r * f.a + b.r * (1 - f.a), g: f.g * f.a + b.g * (1 - f.a), b: f.b * f.a + b.b * (1 - f.a), a: 1,
      });
      const ratio = (x: any, y: any) => {
        const [h, l] = lum(x) > lum(y) ? [lum(x), lum(y)] : [lum(y), lum(x)];
        return (h + 0.05) / (l + 0.05);
      };
      // Nearest painted ancestor, so text on a transparent element is measured
      // against what is actually behind it rather than against the page.
      const groundOf = (el: Element) => {
        let node: Element | null = el;
        while (node) {
          const bg = parse(getComputedStyle(node).backgroundColor);
          if (bg && bg.a > 0.95) return bg;
          node = node.parentElement;
        }
        return { r: 245, g: 246, b: 249, a: 1 };
      };
      const out: any[] = [];
      for (const el of Array.from(document.querySelectorAll("button, a, input, label, h1, h2, h3, p, span"))) {
        const cs = getComputedStyle(el);
        if (cs.visibility === "hidden" || cs.display === "none" || Number(cs.opacity) < 0.3) continue;
        const rect = el.getBoundingClientRect();
        if (rect.width < 4 || rect.height < 4) continue;
        // Leaf text only, so a wrapper is not blamed for its children's text.
        const text = Array.from(el.childNodes)
          .filter((n) => n.nodeType === 3).map((n) => n.textContent || "").join("").trim();
        if (!text) continue;
        const fg = parse(cs.color);
        if (!fg || fg.a === 0) continue;
        const ground = groundOf(el);
        const r = ratio(over(fg, ground), ground);
        // 3:1 is the large-text floor; anything under it is unreadable at any size.
        if (r < 3) out.push({ text: text.slice(0, 32), cls: String(el.className).slice(0, 48), color: cs.color, ratio: +r.toFixed(2) });
      }
      return out;
    });

    expect(failures, `unreadable in light mode:\n${JSON.stringify(failures, null, 2)}`).toEqual([]);
  });
}

/* Light mode with actual content in the feed.
 *
 * The empty-state captures prove the platform's own frames turn light. They
 * cannot show the thing that matters most here — that a post, and anything
 * floating over a picture inside it, is left as its author made it. An empty
 * feed has no posts to get wrong. */
for (const mode of MODES) {
  test(`appearance-feed-with-posts-${mode}`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await useTheme(page, mode);
    await mockAuthenticatedApi(page, { useDefaultTabletFeed: true, usePinnedWorkbenchFixture: true });

    await page.goto("/main/feed");
    await waitForAppReady(page, ".main-shell-root");
    await stabilizeForScreenshot(page);

    await expect(page.locator("html")).toHaveAttribute("data-rora-theme", mode);
    await page.screenshot({
      path: `test-results/appearance/feed-posts-${mode}.png`,
      animations: "disabled",
    });
  });
}

test("a post keeps its own surface when the platform turns light", async ({ page }) => {
  // The promise to authors: switching your own chrome to light does not
  // repaint what other people made. Compared against the same post rendered in
  // dark, so the assertion is "unchanged", not a guessed colour.
  await page.setViewportSize({ width: 1440, height: 900 });
  await mockAuthenticatedApi(page, { useDefaultTabletFeed: true, usePinnedWorkbenchFixture: true });

  const readPostSurfaces = async () => page.evaluate(() => {
    const out: Record<string, string> = {};
    for (const el of Array.from(document.querySelectorAll('[class*="shared-post"], [class*="main-slot"], [class*="main-media"]'))) {
      const cs = getComputedStyle(el);
      // Only elements that actually paint something of their own.
      if (cs.backgroundColor === "rgba(0, 0, 0, 0)" && cs.backgroundImage === "none") continue;
      const key = `${el.className}`.slice(0, 60);
      out[key] = `${cs.backgroundColor}|${cs.backgroundImage.slice(0, 40)}|${cs.backdropFilter}`;
    }
    return out;
  });

  await useTheme(page, "dark");
  await page.goto("/main/feed");
  await waitForAppReady(page, ".main-shell-root");
  await stabilizeForScreenshot(page);
  const inDark = await readPostSurfaces();

  await page.evaluate(() => window.__roraTheme.light());
  await expect(page.locator("html")).toHaveAttribute("data-rora-theme", "light");
  await stabilizeForScreenshot(page);
  const inLight = await readPostSurfaces();

  expect(Object.keys(inDark).length).toBeGreaterThan(0);
  expect(inLight).toEqual(inDark);
});

test("switching theme at runtime repaints without a reload", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await useTheme(page, "dark");
  await mockAuthenticatedApi(page);

  await page.goto("/main/verses");
  await waitForAppReady(page, ".main-shell-root");
  await stabilizeForScreenshot(page);

  const bodyBg = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  const before = await bodyBg();

  await page.evaluate(() => window.__roraTheme.light());
  await expect(page.locator("html")).toHaveAttribute("data-rora-theme", "light");
  await stabilizeForScreenshot(page);

  const after = await bodyBg();
  expect(after).not.toBe(before);

  // color-scheme has to follow, or native scrollbars and form controls stay
  // dark inside a light interface.
  const scheme = await page.evaluate(() => getComputedStyle(document.documentElement).colorScheme);
  expect(scheme).toBe("light");

  await page.screenshot({
    path: "test-results/appearance/runtime-switch-light.png",
    animations: "disabled",
  });
});
