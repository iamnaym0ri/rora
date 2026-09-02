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
    await expect(panel).toHaveCSS("background-color", "rgb(8, 9, 11)");

    await expect(page.getByRole("heading", { name: "Create your new Verse!" })).toBeVisible();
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
    await expect(panel).toHaveCSS("background-color", "rgb(8, 9, 11)");
    await expect(page.getByRole("heading", { name: "Create your new Verse!" })).toBeVisible();
    await expect(panel.getByText("Appears on browser", { exact: true })).toBeHidden();
    await expect(panel.locator(".vg-row")).toHaveCSS("grid-template-columns", "322px");
    await expect(panel.locator(".vg-toggle")).toHaveCSS("grid-template-columns", "322px");
    await page.screenshot({ path: testInfo.outputPath("phone-assembly-form.png") });
  });
});
