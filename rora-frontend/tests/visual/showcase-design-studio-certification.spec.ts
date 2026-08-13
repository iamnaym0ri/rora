import { test, expect, Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const HARNESS = "/designStudioHarness.html";
const SURFACES = [
  "showcase_shell", "home_rail", "rail_sections", "wall_canvas", "verse_identity",
  "featuring_heading", "works_heading", "work_plate", "work_detail_story",
  "series", "artist", "studio_materials", "composer", "work_discussion", "composition",
];
const COORDINATES = [
  "interfaceFontFamily", "railBackground", "railTitleFontFamily", "sectionBackground",
  "sectionTitleFontFamily", "sectionTitleColor", "wallBackground", "verseTitleFontFamily",
  "verseTitleColor", "worksTitleFontFamily", "worksTitleColor",
  "featuringTitleFontFamily", "featuringTitleColor",
];
const PRESETS = [
  "nocturneGallery", "whiteCube", "vermilionSalon", "cobaltRoom",
  "paperArchive", "mossAtelier", "inkMonochrome", "lilacExhibition",
];

async function openStudio(page: Page, extra: Record<string, string> = {}) {
  const query = new URLSearchParams({ contract: "showcase", ...extra });
  await page.goto(`${HARNESS}?${query.toString()}`, { waitUntil: "networkidle" });
  await expect(page.locator("[data-studio-root]")).toBeVisible();
}

test.describe("Showcase — exact Design Studio browser ingestion", () => {
  test("fifteen surfaces and exactly thirteen Verse-only coordinates materialize in order", async ({ page }) => {
    await openStudio(page);
    const sections = await page.locator("button[data-section]").evaluateAll((nodes) =>
      nodes.map((node) => node.getAttribute("data-section")).filter((key) => key !== "__presets__"));
    expect(sections).toEqual(SURFACES);

    const seen: string[] = [];
    for (const surface of SURFACES) {
      await page.locator(`button[data-section="${surface}"]`).click();
      seen.push(...await page.locator(".dsx-prop").evaluateAll((nodes) =>
        nodes.map((node) => node.getAttribute("data-property")).filter(Boolean) as string[]));
    }
    expect(seen.sort()).toEqual([...COORDINATES].sort());
    expect(seen).toHaveLength(13);
  });

  test("all surface previews are real, deterministic, and lazily selected", async ({ page }) => {
    await openStudio(page, { section: "home_rail" });
    await expect(page.locator('[data-showcase-preview-surface="home_rail"]')).toBeVisible();
    let log = await page.evaluate(() => (window as any).__designStudioR3Log());
    expect([...new Set(log.previewLoaders)]).toEqual(["loader.showcase.preview.home_rail.v1"]);

    await page.locator('button[data-section="work_discussion"]').click();
    await expect(page.locator('[data-showcase-preview-surface="work_discussion"]')).toBeVisible();
    log = await page.evaluate(() => (window as any).__designStudioR3Log());
    expect([...new Set(log.previewLoaders)]).toEqual([
      "loader.showcase.preview.home_rail.v1",
      "loader.showcase.preview.work_discussion.v1",
    ]);
  });

  test("arbitrary hex and approved typography update the intended specimens", async ({ page }) => {
    await openStudio(page, { section: "home_rail" });
    const rail = page.locator('[data-showcase-preview-surface="home_rail"]');
    await page.locator('.dsx-prop[data-property="railBackground"] input[aria-label="Hex value"]').fill("#3B1012");
    await expect(rail).toHaveCSS("background-color", "rgb(59, 16, 18)");
    await page.locator('.dsx-prop[data-property="railTitleFontFamily"] [data-font="spaceGrotesk"]').click();
    await expect(rail.getByRole("heading", { name: "Home Rail" })).toHaveCSS("font-family", /Space Grotesk/);

    await page.locator('button[data-section="works_heading"]').click();
    const works = page.locator('[data-showcase-preview-surface="works_heading"]');
    await page.locator('.dsx-prop[data-property="worksTitleColor"] input[aria-label="Hex value"]').fill("#F2F6FF");
    await expect(works.getByRole("heading", { name: "Works" })).toHaveCSS("color", "rgb(242, 246, 255)");
  });

  test("eight presets plus canonical base render as safe local previews", async ({ page }) => {
    await openStudio(page, { section: "__presets__" });
    const keys = await page.locator("[data-preset]").evaluateAll((nodes) =>
      nodes.map((node) => node.getAttribute("data-preset")));
    expect(keys).toContain("__base__");
    expect(keys.filter((key) => key !== "__base__")).toHaveLength(8);
    for (const name of PRESETS) {
      const key = `showcase.preset.${name}.v1`;
      expect(keys).toContain(key);
      await page.locator(`button[data-preset="${key}"]`).click();
      await expect(page.locator(`button[data-preset="${key}"]`)).toHaveAttribute("aria-pressed", "true");
      await expect(page.locator(".st-vmsg.bad")).toHaveCount(0);
    }
  });

  for (const [frame, viewport] of [
    ["desktop_1440", { width: 1440, height: 900 }],
    ["phone_390", { width: 390, height: 844 }],
    ["zoom_200", { width: 720, height: 880 }],
  ] as const) {
    test(`composition is accessible and overflow-safe at ${frame}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await openStudio(page, {
        section: "__presets__",
        frame,
        preset: "showcase.preset.paperArchive.v1",
      });
      await expect(page.locator('[data-specimen="showcase_composition"]')).toBeVisible();
      const axe = await new AxeBuilder({ page }).include("[data-studio-root]").analyze();
      expect(axe.violations.filter((violation) =>
        violation.impact === "serious" || violation.impact === "critical")
        .map((violation) => violation.id)).toEqual([]);
      const overflow = await page.evaluate(() =>
        document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow).toBeLessThanOrEqual(1);
    });
  }
});
