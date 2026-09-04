import { expect, test } from "@playwright/test";

async function mountPostFocusHarness(page: import("@playwright/test").Page, tablet = false) {
  await page.goto("/");
  await page.evaluate(async (options) => {
    document.body.innerHTML = '<main id="post-focus-sticky-test-root" style="position:fixed;inset:0"></main>';
    const { mountAestheticPostFocusHarness } = await import(
      "/src/blocks/features/grunge/__tests__/AestheticCarouselHarness.jsx"
    );
    window.__unmountAestheticPostFocusHarness = mountAestheticPostFocusHarness(
      document.querySelector("#post-focus-sticky-test-root"),
      options,
    );
  }, { tablet });
  await expect(page.locator(".v-postFocus")).toBeVisible();
}

for (const mode of [
  { label: "desktop", width: 1440, height: 900, tablet: false },
  { label: "tablet", width: 900, height: 1100, tablet: true },
]) {
  test(`${mode.label} keeps the related shell sticky and scrolls only its results`, async ({ page }) => {
    await page.setViewportSize({ width: mode.width, height: mode.height });
    await mountPostFocusHarness(page, mode.tablet);

    const outer = page.locator(".v-postFocus-scroll");
    const shell = page.locator(".v-postFocus-related");
    const heading = page.locator(".v-postFocus-relatedHead");
    const viewport = page.locator(".v-postFocus-relatedViewport");

    await expect(shell).toBeVisible();
    await expect.poll(() => shell.evaluate((node) => getComputedStyle(node).position)).toBe("sticky");
    await expect.poll(() => viewport.evaluate((node) => getComputedStyle(node).overflowY)).toBe("auto");
    await expect.poll(() => viewport.locator("img").evaluateAll((images) => (
      images.length > 0 && images.every((image) => image.complete)
    ))).toBe(true);
    await expect.poll(() => viewport.evaluate((node) => node.scrollHeight > node.clientHeight)).toBe(true);

    await outer.evaluate((node) => node.scrollTo({ top: node.scrollHeight, behavior: "instant" }));
    // Tablet measures the paired post/breakdown panels after first paint. Let
    // that ResizeObserver settle, then place the outer viewport at its final
    // boundary before checking that only the nested results viewport moves.
    await page.waitForTimeout(250);
    await outer.evaluate((node) => node.scrollTo({ top: node.scrollHeight, behavior: "instant" }));
    const headingTopBefore = await heading.evaluate((node) => Math.round(node.getBoundingClientRect().top));
    const outerTopBefore = await outer.evaluate((node) => node.scrollTop);

    await viewport.evaluate((node) => node.scrollTo({ top: node.scrollHeight, behavior: "instant" }));
    await expect.poll(() => viewport.evaluate((node) => node.scrollTop)).toBeGreaterThan(0);
    expect(await outer.evaluate((node) => node.scrollTop)).toBe(outerTopBefore);
    expect(await heading.evaluate((node) => Math.round(node.getBoundingClientRect().top))).toBe(headingTopBefore);
  });
}
