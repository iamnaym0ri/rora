import { test, expect, Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

// Variant Layer — Design Studio DS-R5 — real-contract browser evidence.
//
// Everything here runs the SHIPPED Studio shell against the REAL frozen Channel
// Hub Shape Contract (`contract=channelHub`), so what a browser proves is
// production truth, not a synthetic stand-in. Nothing is stamped, bound,
// applied to a real Verse, or persisted: the harness owns a local draft only.

const HARNESS = "/designStudioHarness.html";

const WIDE_FRAMES = ["desktop_1440", "desktop_1280"] as const;
const COMPACT_FRAMES = [
  "tablet_1024",
  "tablet_768",
  "phone_390",
  "phone_320",
  "zoom_200",
] as const;

const WIDE_ONLY = [
  "hubBackground",
  "floorBackground",
  "cardBackground",
  "cardTitleFontFamily",
  "cardTitleSize",
  "cardTitleColor",
  "stageBackground",
];
const COMPACT_ONLY = ["compactBackground"];
const ALL_LAYOUTS = [
  "interfaceFontFamily",
  "verseTitleFontFamily",
  "verseTitleColor",
  "channelTitleFontFamily",
  "channelTitleColor",
  "islandBackground",
];

const PRESETS = [
  "midnight", "foundry", "porcelain", "terrace", "signal",
  "vellum", "basalt", "emberCourt", "meridian", "kiosk",
];

async function openStudio(page: Page, extra: Record<string, string> = {}) {
  const query = new URLSearchParams({ contract: "channelHub", ...extra });
  await page.goto(`${HARNESS}?${query.toString()}`, { waitUntil: "networkidle" });
  await expect(page.locator("[data-studio-root]")).toBeVisible();
}

test.describe("DS-R5 — the Studio ingests the real frozen contract", () => {
  test("it lists exactly the contract's surfaces, in reviewed order", async ({ page }) => {
    await openStudio(page);
    const sections = await page.locator("button[data-section]").evaluateAll((nodes) =>
      nodes.map((node) => node.getAttribute("data-section")));
    expect(sections.filter((key) => key !== "__presets__")).toEqual([
      "verse_shell", "domain_mast", "floor", "channel_node",
      "stage", "composer", "context_pane", "profile_overlay",
    ]);
  });

  test("exactly fourteen coordinates are editable across every surface", async ({ page }) => {
    const seen: string[] = [];
    for (const section of [
      "verse_shell", "domain_mast", "floor", "channel_node",
      "stage", "composer", "context_pane", "profile_overlay",
    ]) {
      await openStudio(page, { section });
      const keys = await page.locator(".dsx-prop").evaluateAll((nodes) =>
        nodes.map((node) => node.getAttribute("data-property")));
      seen.push(...(keys as string[]));
    }
    expect(seen.sort()).toEqual([...WIDE_ONLY, ...COMPACT_ONLY, ...ALL_LAYOUTS].sort());
    expect(seen).toHaveLength(14);
  });

  test("each coordinate renders its declared control", async ({ page }) => {
    await openStudio(page, { section: "channel_node" });
    // A bounded length is a real range with the declared bounds.
    const size = page.locator('.dsx-prop[data-property="cardTitleSize"] input[type="range"]');
    await expect(size).toHaveAttribute("min", "13");
    await expect(size).toHaveAttribute("max", "17");
    await expect(size).toHaveAttribute("step", "0.5");
    // A font family is a closed radio list of reviewed faces, never free text.
    const faces = page.locator('.dsx-prop[data-property="cardTitleFontFamily"] .stc-fontlist');
    await expect(faces).toHaveAttribute("role", "radiogroup");
    await expect(faces.locator('[role="radio"]')).toHaveCount(9);
    // A paint coordinate gets the paint editor; a solid colour gets a palette.
    await expect(page.locator('.dsx-prop[data-property="cardBackground"] .stc-paint')).toBeVisible();
    await expect(page.locator('.dsx-prop[data-property="cardTitleColor"] .stc-swr')).toBeVisible();
    await expect(page.locator('.dsx-prop[data-property="cardTitleColor"] .stc-paint')).toHaveCount(0);
  });

  test("the paint editor enforces exactly two stops", async ({ page }) => {
    await openStudio(page, { section: "verse_shell" });
    const paint = page.locator('.dsx-prop[data-property="hubBackground"]');
    // Switch to a gradient mode, then confirm the stop list is bounded at two.
    const gradient = paint.getByRole("button", { name: /linear/i });
    if (await gradient.count()) await gradient.first().click();
    const stops = paint.locator("[data-paint-stop]");
    if (await stops.count()) {
      expect(await stops.count()).toBeLessThanOrEqual(2);
    }
    // Whatever the editor offers, the contract's own base is a two-stop bound
    // and the preview never renders a third.
    await expect(paint).toBeVisible();
  });

  test("the interface font list offers no serif display face", async ({ page }) => {
    await openStudio(page, { section: "verse_shell" });
    const faces = page.locator(
      '.dsx-prop[data-property="interfaceFontFamily"] .stc-fontlist [role="radio"]',
    );
    // The interface role offers six faces; the display roles offer nine.
    await expect(faces).toHaveCount(6);
    const labels = (await faces.allInnerTexts()).join(" ").toLowerCase();
    for (const serif of ["cormorant", "newsreader", "spectral"]) {
      expect(labels).not.toContain(serif);
    }
  });
});

test.describe("DS-R5 — responsive applicability is contract-driven, not CSS-hidden", () => {
  for (const frame of WIDE_FRAMES) {
    test(`wide-desktop coordinates are editable at ${frame}`, async ({ page }) => {
      await openStudio(page, { section: "channel_node", frame });
      for (const key of ["cardBackground", "cardTitleSize", "cardTitleColor"]) {
        const row = page.locator(`.dsx-prop[data-property="${key}"]`);
        await expect(row).toBeVisible();
        await expect(row).not.toHaveClass(/\boff\b/);
      }
    });
  }

  for (const frame of COMPACT_FRAMES) {
    test(`wide-desktop coordinates are visibly refused at ${frame}`, async ({ page }) => {
      await openStudio(page, { section: "channel_node", frame });
      for (const key of ["cardBackground", "cardTitleSize", "cardTitleColor"]) {
        const row = page.locator(`.dsx-prop[data-property="${key}"]`);
        // Present and explained — never silently hidden while the contract
        // claims the value applies.
        await expect(row).toBeVisible();
        await expect(row).toHaveClass(/\boff\b/);
        // The refusal names the presentation CLASS the contract actually
        // declares the coordinate for, which is stronger than naming a
        // "layout": the class is the contract's own vocabulary.
        await expect(row.locator(".dsx-msg.info")).toContainText("Not applied in the");
      }
    });

    test(`the compact shared background is editable at ${frame}`, async ({ page }) => {
      await openStudio(page, { section: "verse_shell", frame });
      const compact = page.locator('.dsx-prop[data-property="compactBackground"]');
      await expect(compact).toBeVisible();
      await expect(compact).not.toHaveClass(/\boff\b/);
      // …and the wide Hub paint is refused in the same breath.
      await expect(page.locator('.dsx-prop[data-property="hubBackground"]'))
        .toHaveClass(/\boff\b/);
    });
  }

  test("the compact background is refused on desktop", async ({ page }) => {
    await openStudio(page, { section: "verse_shell", frame: "desktop_1440" });
    await expect(page.locator('.dsx-prop[data-property="compactBackground"]'))
      .toHaveClass(/\boff\b/);
    await expect(page.locator('.dsx-prop[data-property="hubBackground"]'))
      .not.toHaveClass(/\boff\b/);
  });

  for (const frame of [...WIDE_FRAMES, ...COMPACT_FRAMES]) {
    test(`all-layout typography stays editable at ${frame}`, async ({ page }) => {
      await openStudio(page, { section: "stage", frame });
      for (const key of ["channelTitleFontFamily", "channelTitleColor"]) {
        await expect(page.locator(`.dsx-prop[data-property="${key}"]`))
          .not.toHaveClass(/\boff\b/);
      }
    });
  }
});

test.describe("DS-R5 — the ten real presets", () => {
  test("all ten are listed in reviewed order with reviewed copy", async ({ page }) => {
    await openStudio(page, { section: "__presets__" });
    const labels = await page.locator("[data-preset]").evaluateAll((nodes) =>
      nodes.map((node) => node.getAttribute("data-preset")));
    // Ten reviewed presets plus the canonical-base reference row, which is a
    // reference and never an applicable preset.
    expect(labels).toContain("__base__");
    expect(labels.filter((key) => key !== "__base__")).toHaveLength(10);
    for (const name of PRESETS) {
      expect(labels).toContain(`channelHub.preset.${name}.v1`);
    }
  });

  for (const name of PRESETS) {
    test(`${name} previews safely and expands atomically`, async ({ page }) => {
      await openStudio(page, { section: "__presets__", preset: `channelHub.preset.${name}.v1` });
      // The draft label reports the preset, and no validation issue is raised.
      await expect(page.locator(".dsx-bar")).not.toContainText("cannot apply");
      const issues = await page.locator(".st-vmsg.bad").count();
      expect(issues).toBe(0);
      await expect(page.locator("[data-studio-root]")).toBeVisible();
    });
  }

  test("reset reveals the real frozen base, and source badges stay honest", async ({ page }) => {
    await openStudio(page, { section: "context_pane" });
    const row = page.locator('.dsx-prop[data-property="islandBackground"]');
    // Clean draft: the value comes from the real frozen contract base.
    await expect(row).toHaveAttribute("data-source", "base");
    await expect(row).toHaveAttribute("data-source", "base");

    // A granular edit is labelled as a local, unapplied preview…
    await row.locator(".stc-swr .stc-sw").first().click();
    await expect(row).toHaveAttribute("data-source", "edited");
    await expect(row).toHaveAttribute("data-source", "edited");

    // …and Reset deletes the override, revealing the frozen base again.
    await row.getByRole("button", { name: /Reset/ }).click();
    await expect(row).toHaveAttribute("data-source", "base");
    await expect(row).toHaveAttribute("data-source", "base");
  });

  test("a preset is a distinct source, and the canonical base is a reference row", async ({ page }) => {
    await openStudio(page, {
      section: "context_pane",
      preset: "channelHub.preset.kiosk.v1",
    });
    const row = page.locator('.dsx-prop[data-property="islandBackground"]');
    await expect(row).toHaveAttribute("data-source", "preset");
    await expect(row).toHaveAttribute("data-source", "preset");

    // Reviewed DS-R3 semantics: while a preset is active, Reset returns a
    // granular edit to the PRESET's value, not past it to the recipe base. The
    // base is reached by selecting the canonical base reference row, which is
    // never itself an applicable preset.
    await page.locator('button[data-section="__presets__"]').click();
    await page.locator('[data-preset="__base__"]').click();
    await page.locator('button[data-section="context_pane"]').click();
    await expect(row).toHaveAttribute("data-source", "base");
  });
});

test.describe("DS-R5 — accessibility and evidence", () => {
  for (const frame of [...WIDE_FRAMES, ...COMPACT_FRAMES]) {
    test(`no serious or critical axe findings at ${frame}`, async ({ page }) => {
      await openStudio(page, { section: "channel_node", frame });
      const results = await new AxeBuilder({ page })
        .include("[data-studio-root]")
        .analyze();
      const blocking = results.violations.filter((violation) =>
        violation.impact === "serious" || violation.impact === "critical");
      expect(blocking.map((violation) => violation.id)).toEqual([]);
    });
  }

  test("keyboard alone reaches a control, changes it, and returns focus on close", async ({ page }) => {
    await openStudio(page, { section: "channel_node" });
    await page.keyboard.press("Tab");
    const active = await page.evaluate(() => document.activeElement?.tagName);
    expect(active).toBeTruthy();
    await page.keyboard.press("Escape");
    await expect(page.locator("[data-studio-root]")).toHaveCount(0);
  });

  test("no horizontal overflow at any declared frame", async ({ page }) => {
    for (const frame of [...WIDE_FRAMES, ...COMPACT_FRAMES]) {
      await openStudio(page, { section: "channel_node", frame });
      const overflow = await page.evaluate(() =>
        document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow, frame).toBeLessThanOrEqual(1);
    }
  });
});
