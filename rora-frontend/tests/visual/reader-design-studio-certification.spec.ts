import { fileURLToPath } from "node:url";
import { test, expect, Locator, Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import fs from "node:fs";
import path from "node:path";

// Reader's real frozen successor inside the shipped generic Studio shell.
// The harness is read-only/test-only: it binds no Verse and its persistence
// adapter is an in-memory fixture. Production authority is certified by the
// paired Node ingestion suite.

const HARNESS = "/designStudioHarness.html";
const SPEC_DIR = path.dirname(fileURLToPath(import.meta.url));
const EVIDENCE_DIR = path.resolve(
  SPEC_DIR,
  "../../test-results/recipe-era/self-verse-variant-layer/reader/reader-design-studio-certification-evidence",
);
fs.mkdirSync(EVIDENCE_DIR, { recursive: true });

const SURFACES = [
  "reader_shell", "top_mast", "archive_identity", "topic_rail",
  "curator_card", "featured_work", "works", "discussion",
];
const COORDINATES = [
  "readerBackground", "interfaceFontFamily", "mastBackground", "verseTitleColor",
  "displayNameFontFamily", "displayNameColor", "displayNameScale", "railBackground",
  "cardBackground", "curatorNameFontFamily", "workTitleFontFamily", "discussionBackground",
];
const FRAMES = [
  "desktop_1440", "desktop_1280", "tablet_1024", "tablet_768",
  "phone_390", "phone_320", "zoom_200",
];
const PRESETS = [
  "ivoryDossier", "scholarlySlate", "independentPress",
  "fieldNotes", "highLegibility", "emberStudy",
];

async function openStudio(page: Page, extra: Record<string, string> = {}) {
  const query = new URLSearchParams({ contract: "reader", ...extra });
  await page.goto(`${HARNESS}?${query.toString()}`, { waitUntil: "networkidle" });
  await expect(page.locator("[data-studio-root]")).toBeVisible();
}

const row = (page: Page, property: string) =>
  page.locator(`.dsx-prop[data-property="${property}"]`);
const specimen = (page: Page, surface: string) =>
  page.locator(`[data-specimen="${surface}"]`).first();
const css = (locator: Locator, property: string) =>
  locator.evaluate((node, key) => getComputedStyle(node).getPropertyValue(String(key)).trim(), property);

async function setHex(page: Page, property: string, value: string) {
  await row(page, property).getByLabel("Hex value", { exact: true }).fill(value);
  await expect(row(page, property)).toHaveAttribute("data-source", "edited");
}

async function setFont(page: Page, property: string, key: string) {
  await row(page, property).locator(`[data-font="${key}"]`).click();
  await expect(row(page, property)).toHaveAttribute("data-source", "edited");
}

test.describe("Reader — exact Studio ingestion", () => {
  test("eight real surfaces appear in frozen reading order", async ({ page }) => {
    await openStudio(page);
    const sections = await page.locator("button[data-section]").evaluateAll((nodes) =>
      nodes.map((node) => node.getAttribute("data-section"))
        .filter((key) => key !== "__presets__"));
    expect(sections).toEqual(SURFACES);
  });

  test("exactly twelve coordinates are editable on seven surfaces", async ({ page }) => {
    const seen: string[] = [];
    const mutable: string[] = [];
    await openStudio(page, { section: SURFACES[0] });
    for (const surface of SURFACES) {
      if (surface !== SURFACES[0]) {
        await page.locator(`button[data-section="${surface}"]`).click();
      }
      const properties = await page.locator(".dsx-prop").evaluateAll((nodes) =>
        nodes.map((node) => node.getAttribute("data-property")).filter(Boolean) as string[]);
      seen.push(...properties);
      if (properties.length > 0) mutable.push(surface);
    }
    expect(seen.sort()).toEqual([...COORDINATES].sort());
    expect(seen).toHaveLength(12);
    expect(mutable).toEqual(SURFACES.filter((surface) => surface !== "featured_work"));
  });

  test("the controls expose the frozen bounds and reviewed font sets", async ({ page }) => {
    await openStudio(page, { section: "archive_identity" });
    const scale = row(page, "displayNameScale").locator('input[type="range"]');
    await expect(scale).toHaveAttribute("min", "0.55");
    await expect(scale).toHaveAttribute("max", "1");
    await expect(scale).toHaveAttribute("step", "0.01");
    await expect(row(page, "displayNameFontFamily").locator('[role="radio"]')).toHaveCount(11);

    await openStudio(page, { section: "reader_shell" });
    await expect(row(page, "interfaceFontFamily").locator('[role="radio"]')).toHaveCount(8);
    await expect(row(page, "interfaceFontFamily").locator('[data-font="pacifico"]')).toHaveCount(0);

    await openStudio(page, { section: "works" });
    await expect(row(page, "workTitleFontFamily").locator('[role="radio"]')).toHaveCount(8);

    await openStudio(page, { section: "curator_card" });
    const paintModes = row(page, "cardBackground").getByRole("radiogroup", { name: "Paint mode" });
    await expect(paintModes.getByRole("radio")).toHaveCount(2);
    await expect(paintModes.getByRole("radio", { name: "RADIAL" })).toHaveCount(0);
  });

  for (const frame of FRAMES) {
    test(`all twelve coordinates are visibly editable at ${frame}`, async ({ page }) => {
      await openStudio(page, { section: SURFACES[0], frame });
      for (const surface of SURFACES) {
        if (surface !== SURFACES[0]) {
          await page.locator(`button[data-section="${surface}"]`).click();
        }
        const properties = page.locator(".dsx-prop");
        const count = await properties.count();
        for (let index = 0; index < count; index += 1) {
          await expect(properties.nth(index), `${frame}: ${surface}`).not.toHaveClass(/\boff\b/);
        }
      }
    });
  }
});

test.describe("Reader — every local edit changes its real preview", () => {
  test("Reader background", async ({ page }) => {
    await openStudio(page, { section: "reader_shell" });
    const target = specimen(page, "reader_shell");
    const before = await css(target, "background-color");
    await setHex(page, "readerBackground", "#1B2029");
    expect(await css(target, "background-color")).not.toBe(before);
  });

  test("interface font", async ({ page }) => {
    await openStudio(page, { section: "reader_shell" });
    const target = specimen(page, "reader_shell");
    const before = await css(target, "font-family");
    await setFont(page, "interfaceFontFamily", "spaceMono");
    expect(await css(target, "font-family")).not.toBe(before);
  });

  test("mast background", async ({ page }) => {
    await openStudio(page, { section: "top_mast" });
    const target = specimen(page, "top_mast");
    const before = await css(target, "background-color");
    await setHex(page, "mastBackground", "#2B3A4B");
    expect(await css(target, "background-color")).not.toBe(before);
  });

  test("Verse title colour", async ({ page }) => {
    await openStudio(page, { section: "top_mast" });
    const target = specimen(page, "top_mast").getByText("The Ink Archive", { exact: true });
    const before = await css(target, "color");
    await setHex(page, "verseTitleColor", "#FFFFFF");
    expect(await css(target, "color")).not.toBe(before);
  });

  test("archive-name font", async ({ page }) => {
    await openStudio(page, { section: "archive_identity" });
    const target = specimen(page, "archive_identity").getByText("Marginalia", { exact: true });
    const before = await css(target, "font-family");
    await setFont(page, "displayNameFontFamily", "pacifico");
    expect(await css(target, "font-family")).not.toBe(before);
  });

  test("archive-name colour", async ({ page }) => {
    await openStudio(page, { section: "archive_identity" });
    const target = specimen(page, "archive_identity").getByText("Marginalia", { exact: true });
    const before = await css(target, "color");
    await setHex(page, "displayNameColor", "#FFFFFF");
    expect(await css(target, "color")).not.toBe(before);
  });

  test("archive-name scale", async ({ page }) => {
    await openStudio(page, { section: "archive_identity" });
    const target = specimen(page, "archive_identity").getByText("Marginalia", { exact: true });
    const before = await css(target, "font-size");
    await row(page, "displayNameScale").locator('input[type="range"]').fill("0.6");
    await expect(row(page, "displayNameScale")).toHaveAttribute("data-source", "edited");
    expect(await css(target, "font-size")).not.toBe(before);
  });

  test("topic-rail background", async ({ page }) => {
    await openStudio(page, { section: "topic_rail" });
    const target = specimen(page, "topic_rail");
    const before = await css(target, "background-color");
    await setHex(page, "railBackground", "#2B3A4B");
    expect(await css(target, "background-color")).not.toBe(before);
  });

  test("curator-card paint", async ({ page }) => {
    await openStudio(page, { section: "curator_card" });
    const target = specimen(page, "curator_card");
    const before = await css(target, "background-color");
    await row(page, "cardBackground").getByLabel("Surface colour").fill("#1B2029");
    await expect(row(page, "cardBackground")).toHaveAttribute("data-source", "edited");
    expect(await css(target, "background-color")).not.toBe(before);
  });

  test("curator-name font", async ({ page }) => {
    await openStudio(page, { section: "curator_card" });
    const target = specimen(page, "curator_card").getByText("E. Marchetti", { exact: true });
    const before = await css(target, "font-family");
    await setFont(page, "curatorNameFontFamily", "pacifico");
    expect(await css(target, "font-family")).not.toBe(before);
  });

  test("work-title font", async ({ page }) => {
    await openStudio(page, { section: "works" });
    const target = specimen(page, "works").getByText("Open Methods in Quiet Systems", { exact: true });
    const before = await css(target, "font-family");
    await setFont(page, "workTitleFontFamily", "spaceGrotesk");
    expect(await css(target, "font-family")).not.toBe(before);
  });

  test("discussion background", async ({ page }) => {
    await openStudio(page, { section: "discussion" });
    const target = specimen(page, "discussion");
    const before = await css(target, "background-color");
    await setHex(page, "discussionBackground", "#2B3A4B");
    expect(await css(target, "background-color")).not.toBe(before);
  });
});

test.describe("Reader — presets, accessibility and fixture dormancy", () => {
  test("six frozen presets plus the canonical-base reference are present", async ({ page }) => {
    await openStudio(page, { section: "__presets__" });
    const keys = await page.locator("[data-preset]").evaluateAll((nodes) =>
      nodes.map((node) => node.getAttribute("data-preset")));
    expect(keys).toContain("__base__");
    expect(keys.filter((key) => key !== "__base__")).toHaveLength(6);
    for (const preset of PRESETS) expect(keys).toContain(`reader.preset.${preset}.v1`);
  });

  for (const preset of PRESETS) {
    test(`${preset} expands into a safe local preview`, async ({ page }) => {
      await openStudio(page, {
        section: "__presets__",
        preset: `reader.preset.${preset}.v1`,
      });
      await expect(page.locator("[data-studio-root]")).toBeVisible();
      await expect(page.locator(".st-vmsg.bad")).toHaveCount(0);
      await expect(page.locator(`button[data-preset="reader.preset.${preset}.v1"]`))
        .toHaveAttribute("aria-pressed", "true");
    });
  }

  test("fixture Apply stays local and never activates production refresh", async ({ page }) => {
    await openStudio(page, { section: "discussion", persistence: "success" });
    await setHex(page, "discussionBackground", "#2B3A4B");
    await page.locator(".dsx-bar .dsx-btn.primary").click();
    await page.getByRole("button", { name: "Confirm and apply" }).click();
    await expect(page.locator("[data-studio-root]")).toBeVisible();
    const log = await page.evaluate(() => (window as any).__designStudioR3Log());
    expect(log.persistenceCalls[0]).toBe("dry-run");
    expect(log.persistenceCalls.filter((entry: string) => entry.startsWith("apply:"))).toHaveLength(1);
    expect(log.persistenceCalls.at(-1)).toBe("applied:accepted");
    expect(page.url()).toContain("contract=reader");
  });

  for (const [frame, viewport] of [
    ["desktop_1440", { width: 1440, height: 900 }],
    ["tablet_768", { width: 768, height: 900 }],
    ["phone_390", { width: 390, height: 844 }],
    ["zoom_200", { width: 720, height: 880 }],
  ] as const) {
    test(`accessible, overflow-safe Studio and evidence at ${frame}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await openStudio(page, {
        section: "__presets__",
        frame,
        preset: "reader.preset.ivoryDossier.v1",
      });
      const axe = await new AxeBuilder({ page }).include("[data-studio-root]").analyze();
      expect(axe.violations.filter((violation) =>
        violation.impact === "serious" || violation.impact === "critical")
        .map((violation) => violation.id)).toEqual([]);
      const overflow = await page.evaluate(() =>
        document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow).toBeLessThanOrEqual(1);
      await page.screenshot({
        path: path.join(EVIDENCE_DIR, `${frame}.png`),
        fullPage: true,
      });
    });
  }
});
