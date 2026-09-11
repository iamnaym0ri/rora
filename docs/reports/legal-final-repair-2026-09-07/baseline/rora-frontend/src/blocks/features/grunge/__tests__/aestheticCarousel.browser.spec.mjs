import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

async function mountHarness(page) {
  await page.goto("/");
  await page.evaluate(async () => {
    document.body.innerHTML = '<main id="carousel-test-root"></main>';
    const { mountAestheticCarouselHarness } = await import(
      "/src/blocks/features/grunge/__tests__/AestheticCarouselHarness.jsx"
    );
    window.__unmountAestheticCarouselHarness = mountAestheticCarouselHarness(
      document.querySelector("#carousel-test-root"),
      { count: 5 }
    );
  });
  await expect(page.getByTestId("carousel-harness")).toBeVisible();
}

async function mountPostFocusHarness(page, { tablet = false } = {}) {
  await page.goto("/");
  await page.evaluate(async (options) => {
    document.body.innerHTML = '<main id="post-focus-test-root"></main>';
    const { mountAestheticPostFocusHarness } = await import(
      "/src/blocks/features/grunge/__tests__/AestheticCarouselHarness.jsx"
    );
    window.__unmountAestheticPostFocusHarness = mountAestheticPostFocusHarness(
      document.querySelector("#post-focus-test-root"),
      options
    );
  }, { tablet });
  await expect(page.locator(".v-postFocus")).toBeVisible();
}

async function cursor(page) {
  return page.getByTestId("cursor").evaluate((node) => ({
    target: Number(node.dataset.target),
    observed: Number(node.dataset.observed),
    settled: Number(node.dataset.settled),
  }));
}

test("rapid bidirectional controls commit every intended step", async ({ page }) => {
  await mountHarness(page);

  await page.getByTestId("viewport").evaluate((node) => {
    window.__aestheticCarouselSamples = [];
    node.addEventListener("scroll", () => {
      window.__aestheticCarouselSamples.push(node.scrollLeft);
    });
  });
  await page.getByRole("button", { name: "Next media" }).click();
  await expect.poll(() => cursor(page)).toEqual({ target: 1, observed: 1, settled: 1 });
  expect(await page.evaluate(() => window.__aestheticCarouselSamples.some((offset) => offset > 1 && offset < 299))).toBe(true);
  await page.getByRole("button", { name: "Go to media 1" }).click();
  await expect.poll(() => cursor(page)).toEqual({ target: 0, observed: 0, settled: 0 });

  await page.evaluate(() => {
    const next = document.querySelector('button[aria-label="Next media"]');
    next.click();
    next.click();
  });

  await expect.poll(() => cursor(page)).toEqual({ target: 2, observed: 2, settled: 2 });
  await expect.poll(() => page.getByTestId("viewport").evaluate((node) => Math.round(node.scrollLeft))).toBe(600);

  await page.getByRole("button", { name: "Go to media 1" }).click();
  await expect.poll(() => cursor(page)).toEqual({ target: 0, observed: 0, settled: 0 });

  await page.evaluate(async () => {
    const next = document.querySelector('button[aria-label="Next media"]');
    next.click();
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const previous = document.querySelector('button[aria-label="Previous media"]');
    previous.click();
  });

  await expect.poll(() => cursor(page)).toEqual({ target: 0, observed: 0, settled: 0 });
  await expect(page.getByRole("button", { name: "Go to media 1" })).toHaveAttribute("aria-current", "true");
  await expect(page.getByRole("button", { name: "Previous media" })).toBeDisabled();

  await page.getByTestId("viewport").focus();
  await page.keyboard.press("ArrowRight");
  await expect.poll(() => cursor(page)).toEqual({ target: 1, observed: 1, settled: 1 });
  await page.keyboard.press("ArrowLeft");
  await expect.poll(() => cursor(page)).toEqual({ target: 0, observed: 0, settled: 0 });
});

test("manual scrolling settles cleanly and restores mandatory snap", async ({ page }) => {
  await mountHarness(page);

  await page.getByTestId("viewport").evaluate((node) => {
    node.scrollLeft = 600;
    node.dispatchEvent(new Event("scroll", { bubbles: true }));
  });

  await expect.poll(() => cursor(page)).toEqual({ target: 2, observed: 2, settled: 2 });
  await expect.poll(() => page.getByTestId("viewport").evaluate((node) => getComputedStyle(node).scrollSnapType)).toContain("mandatory");
});

test("reduced motion commits the destination without an animated intermediate state", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await mountHarness(page);

  await page.getByRole("button", { name: "Next media" }).click();
  expect(await cursor(page)).toEqual({ target: 1, observed: 1, settled: 1 });
  expect(await page.getByTestId("viewport").evaluate((node) => Math.round(node.scrollLeft))).toBe(300);
});

test("desktop Post Focus uses the same first-press bidirectional contract", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await mountPostFocusHarness(page);

  const carousel = page.locator(".v-postFocus .v-carousel").first();
  await expect(carousel).toBeVisible({ timeout: 20_000 });
  const next = carousel.getByRole("button", { name: "Next media" });
  await next.evaluate((node) => {
    node.click();
    node.click();
  });

  await expect(carousel.locator(".v-carouselCount")).toHaveText("3/3");
  await expect.poll(() => carousel.locator(".v-carouselViewport").evaluate((node) => (
    Math.round(node.scrollLeft / Math.max(1, node.clientWidth))
  ))).toBe(2);
  await expect.poll(() => carousel.locator(".v-carouselViewport").evaluate((node) => (
    getComputedStyle(node).scrollSnapType
  ))).toContain("mandatory");
  const carouselA11y = await new AxeBuilder({ page }).include(".v-carousel").analyze();
  expect(carouselA11y.violations.filter((violation) => ["critical", "serious"].includes(violation.impact))).toEqual([]);

  const previous = carousel.getByRole("button", { name: "Previous media" });
  await previous.click();
  await expect(carousel.locator(".v-carouselCount")).toHaveText("2/3");
  await expect(carousel.getByRole("button", { name: "Go to media 2" })).toHaveAttribute("aria-current", "true");
});

test("tablet media viewer is keyboard-contained, navigable, and restores focus", async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 1200 });
  await mountPostFocusHarness(page, { tablet: true });

  const carousel = page.locator(".v-postFocus .v-carousel").first();
  await expect(carousel).toBeVisible({ timeout: 20_000 });
  const returnButton = carousel.getByRole("button", { name: "Next media" });
  await returnButton.focus();
  await carousel.locator(".v-carouselViewport").evaluate((node) => node.click());

  const viewer = page.getByRole("dialog", { name: "Media viewer" });
  await expect(viewer).toBeVisible({ timeout: 5_000 });
  await expect(viewer.getByRole("button", { name: "Close media viewer" })).toBeFocused();
  await expect.poll(() => page.evaluate(() => document.body.style.overflow)).toBe("hidden");
  await page.keyboard.press("ArrowRight");
  await expect(viewer.locator(".v-postFocus-mediaOverlay-indicator")).toHaveText("2/3");
  await expect.poll(() => viewer.evaluate((node) => (
    [...node.parentElement.children]
      .filter((sibling) => sibling !== node)
      .every((sibling) => sibling.hasAttribute("inert"))
  ))).toBe(true);
  const lastDot = viewer.getByRole("button", { name: "Go to media 3" });
  await lastDot.focus();
  await page.keyboard.press("Tab");
  await expect(viewer.getByRole("button", { name: "Close media viewer" })).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(lastDot).toBeFocused();
  const viewerA11y = await new AxeBuilder({ page }).include(".v-postFocus-mediaOverlay").analyze();
  expect(viewerA11y.violations.filter((violation) => ["critical", "serious"].includes(violation.impact))).toEqual([]);

  await page.keyboard.press("Escape");
  await expect(viewer).toHaveCount(0);
  await expect(returnButton).toBeFocused();
  await expect.poll(() => page.evaluate(() => document.body.style.overflow)).toBe("");
});
