import { expect, test, type Page, type Route } from "@playwright/test";

import { mockAuthenticatedApi, waitForAppReady } from "./helpers";

function json(route: Route, body: unknown, status = 200) {
  return route.fulfill({
    status,
    contentType: "application/json",
    body: JSON.stringify(body),
  });
}

async function mockAssemblyApi(page: Page) {
  let verseId = 800;

  await page.route("**/rora/main/verses/hub", (route) => json(route, {
    joined: [],
    recommended: [],
    directory: [],
    buckets: { likelyNext: [], friendRelevant: [], trending: [] },
    hiddenRecommendations: [],
    settingsContext: { defaultVerse: "", pinnedVerses: [], favouriteVerses: [] },
  }));
  await page.route("**/rora/main/verses/likes", (route) => json(route, { likes: [] }));
  await page.route("**/verses/mine**", (route) => json(route, { owned: [] }));
  await page.route("**/verses/resolve/**", (route) => json(route, { error: "not found" }, 404));
  await page.route("**/verses/generate", async (route) => {
    const request = route.request().postDataJSON() as {
      name: string;
      slug: string;
    };
    verseId += 1;
    await new Promise((resolve) => setTimeout(resolve, 800));
    return json(route, {
      verseId,
      slug: request.slug,
      navigateTo: `/verse/${request.slug}`,
      recipeId: "editorial_journal.reader",
      recipeKey: "reader",
      recipeLabel: "Reader",
      choices: {
        recipe: {
          label: "Reader",
          reason: "The description centers writing and a calm reading rhythm.",
        },
        layout: {
          label: "Reading Room",
          summary: "A measured editorial structure keeps longer work easy to enter.",
        },
        preset: {
          label: "Quiet Ledger",
          description: "Muted surfaces and deliberate type support the requested tone.",
        },
      },
      adjustments: ["Strengthened text contrast for comfortable reading."],
      summary: {
        name: request.name,
        tagline: "A quiet home for field notes and essays.",
        scaffold: [
          { label: "Front page" },
          { label: "Works archive" },
          { label: "About the Verse" },
        ],
      },
    });
  });
}

async function openDesktopAssembly(page: Page) {
  await page.goto("/main/verses");
  await waitForAppReady(page, ".main-verses-section");
  await page.getByRole("button", { name: "Create a Verse" }).first().click();
  await expect(page.locator("[data-testid='verse-generate']")).toBeVisible();
}

test.describe("Describe-it Verse assembly overlay", () => {
  test("presents assembly language, results, and repeat assembly on desktop", async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 1440, height: 1000 });
    await mockAuthenticatedApi(page);
    await mockAssemblyApi(page);
    await openDesktopAssembly(page);

    const panel = page.locator("[data-testid='verse-generate']");
    const panelBox = await panel.boundingBox();
    expect(panelBox?.width).toBeGreaterThan(1000);
    expect(panelBox?.height).toBeGreaterThanOrEqual(860);
    expect(panelBox?.height).toBeLessThanOrEqual(870);
    expect(panelBox?.height).toBeLessThan(900);
    await expect(panel).toHaveCSS("background-color", "rgb(5, 6, 8)");

    await expect(page.getByRole("heading", { name: "Create your new verse" })).toBeVisible();
    await expect(panel.getByText("New Verse", { exact: true })).toHaveCount(0);
    await expect(panel.locator(".vg-lede")).toHaveCSS("text-align", "center");
    const subtitleWidths = await panel.evaluate((element) => ({
      subtitle: element.querySelector(".vg-lede")?.getBoundingClientRect().width || 0,
      form: element.querySelector(".vg-form")?.getBoundingClientRect().width || 0,
    }));
    expect(subtitleWidths.subtitle).toBeCloseTo(subtitleWidths.form, 0);
    await expect(panel.getByText("Appears on browser", { exact: true })).toBeVisible();
    await expect(panel.getByText("Primary assembly brief", { exact: true })).toHaveCount(0);
    await expect(panel.locator(".vg-descriptionField")).toHaveCSS("border-top-width", "0px");
    await expect(panel.locator(".vg-descriptionField textarea")).toHaveCSS("min-height", "290px");
    expect((await panel.locator(".vg-toggle").boundingBox())?.width).toBeLessThan(780);
    await expect(panel.getByRole("button", { name: "Assemble my Verse" })).toBeDisabled();
    await page.screenshot({ path: testInfo.outputPath("desktop-assembly-form.png") });

    const fields = panel.locator(".vg-row input");
    await fields.nth(0).fill("The Salt Line");
    await panel.locator("textarea").fill("A quiet archive for field notes, essays, and letters about the changing coast.");
    await expect(panel.locator(".vg-hint .is-ok")).toHaveText("Available");

    await fields.nth(0).focus();
    await expect(fields.nth(0)).toHaveCSS("border-color", "rgba(216, 58, 123, 0.1)");
    await expect(panel.locator(".vg-toggle button").first()).toHaveCSS("text-align", "center");

    await panel.getByRole("button", { name: "Assemble my Verse" }).click();
    await expect(page.getByRole("heading", { name: "Assembling your Verse" })).toBeVisible();
    await expect(panel).toContainText("Fitting the right blocks together");

    await expect(page.getByRole("heading", { name: "Your Verse is assembled!" })).toBeVisible();
    await expect(panel).toContainText("What we chose and why");
    await expect(panel).toContainText("Your starting blocks");
    await expect(panel.getByRole("button", { name: "Assemble a different version" })).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath("desktop-assembly-result.png") });

    await panel.getByRole("button", { name: "Assemble a different version" }).click();
    await expect(page.getByRole("heading", { name: "Assembling your Verse" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Your Verse is assembled!" })).toBeVisible();
    await expect(panel).toContainText("/verse/the-salt-line-2");
  });

  test("keeps browser metadata desktop-only and stacks the form on phone", async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await mockAuthenticatedApi(page);
    await mockAssemblyApi(page);

    await page.goto("/main/verses");
    await waitForAppReady(page, ".main-verses-section.is-phone-verses");
    await page.getByRole("tab", { name: "Create" }).click();

    const panel = page.locator("[data-testid='verse-generate']");
    await expect(panel).toBeVisible();
    await expect(panel).toHaveCSS("background-color", "rgb(5, 6, 8)");
    await expect(page.getByRole("heading", { name: "Create your new verse" })).toBeVisible();
    await expect(panel.getByText("Appears on browser", { exact: true })).toBeHidden();
    await expect(panel.locator(".vg-row")).toHaveCSS("grid-template-columns", "322px");
    await expect(panel.locator(".vg-toggle")).toHaveCSS("grid-template-columns", "322px");
    await expect(panel.locator(".vg-section-index")).toHaveText(["1", "2", "3"]);
    const sectionIndexStyles = await panel.locator(".vg-section-index").first().evaluate((node) => ({
      color: getComputedStyle(node).color,
      fontSize: getComputedStyle(node).fontSize,
    }));
    expect(sectionIndexStyles.color).toBe("rgb(255, 255, 255)");
    expect(Number.parseFloat(sectionIndexStyles.fontSize)).toBeGreaterThanOrEqual(16);
    const pickerLabels = await panel.locator(".vg-visual-picker > span").allTextContents();
    expect(pickerLabels).toEqual(["Hero", "Background", "Verse banner"]);
    const pickerGeometry = await panel.locator(".vg-visual-picker").evaluateAll((nodes) => nodes.map((node) => {
      const rect = node.getBoundingClientRect();
      return { top: rect.top, height: rect.height };
    }));
    expect(new Set(pickerGeometry.map((entry) => Math.round(entry.top))).size).toBe(1);

    const preview = panel.locator(".vg-visual-preview");
    const previewGeometry = await preview.evaluate((node) => {
      const rect = node.getBoundingClientRect();
      return { width: rect.width, height: rect.height };
    });
    const heroGeometry = await preview.locator(".vg-visual-preview-hero").evaluate((node) => {
      const rect = node.getBoundingClientRect();
      return { width: rect.width, height: rect.height };
    });
    expect(previewGeometry.height).toBeGreaterThan(previewGeometry.width * 1.45);
    expect(heroGeometry.width).toBeLessThan(previewGeometry.width * 0.86);
    expect(heroGeometry.height).toBeLessThan(previewGeometry.height * 0.84);
    await expect(preview.locator(".vg-visual-preview-mobile-title")).toBeVisible();
    await expect(preview.getByText("Enter Verse", { exact: true })).toBeVisible();

    const headerAlignment = await panel.locator(".vs-topbar").evaluate((node) => {
      const title = node.querySelector(".vg-title")?.getBoundingClientRect();
      const close = node.querySelector(".vs-close")?.getBoundingClientRect();
      return title && close
        ? Math.abs((title.top + title.height / 2) - (close.top + close.height / 2))
        : 999;
    });
    expect(headerAlignment).toBeLessThanOrEqual(1);
    // Full-screen on a phone: the way out is a back arrow left of the title.
    const back = panel.getByRole("button", { name: "Back" });
    await expect(back).toBeVisible();
    await expect(panel.getByRole("button", { name: "Close" })).toHaveCount(0);
    const backIsLeft = await panel.locator(".vs-topbar").evaluate((node) => {
      const title = node.querySelector(".vg-title")?.getBoundingClientRect();
      const button = node.querySelector(".vg-back")?.getBoundingClientRect();
      return Boolean(title && button && button.right <= title.left);
    });
    expect(backIsLeft).toBe(true);

    const description = panel.locator(".vg-descriptionField textarea");
    await expect(description).toHaveCSS("font-size", "16px");
    await expect(description).toHaveCSS("min-height", "250px");
    await expect(panel.getByRole("button", { name: "Assemble my Verse" })).toHaveCSS("background-color", "rgb(255, 79, 115)");
    await expect(panel.getByRole("button", { name: "Assemble my Verse" })).toHaveCSS("border-color", "rgb(255, 79, 115)");
    const placeholderStyle = await description.evaluate((node) => ({
      fontSize: getComputedStyle(node, "::placeholder").fontSize,
      lineHeight: getComputedStyle(node, "::placeholder").lineHeight,
      fitsWithoutScroll: node.scrollHeight <= node.clientHeight + 1,
    }));
    expect(placeholderStyle.fontSize).toBe("12px");
    expect(placeholderStyle.fitsWithoutScroll).toBe(true);
    await page.screenshot({ path: testInfo.outputPath("phone-assembly-form.png") });
  });
});
