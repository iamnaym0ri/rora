import { fileURLToPath } from "node:url";
import { test, expect, Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import fs from "node:fs";
import path from "node:path";

// Variant Layer — Design Studio DS-R3 — visual evidence and accessibility.
//
// Captures the required natural-scale evidence catalogue and runs axe over
// representative desktop and phone frames. Screenshots are taken at the real
// viewport with no scaling, so what the owner reviews is what a person would
// see. Everything is fixture-only.

const HARNESS = "/designStudioHarness.html";
const SPEC_DIR = path.dirname(fileURLToPath(import.meta.url));
// The realignment replaced the presentation these boards captured, so it writes
// its own catalogue rather than overwriting the accepted DS-R3 set. The old
// directory stays on disk as the historical record of the design this replaced.
const EVIDENCE_DIR = path.resolve(
  SPEC_DIR,
  "../../test-results/recipe-era/self-verse-variant-layer/design-studio/production-realignment-evidence-2026-08-03",
);
fs.mkdirSync(EVIDENCE_DIR, { recursive: true });

type Scene = {
  file: string;
  title: string;
  query: Record<string, string>;
  viewport: { width: number; height: number };
  contract: string;
  surface: string;
  target: string;
  draft: string;
  note?: string;
  drive?: (page: Page) => Promise<void>;
};

const DESKTOP = { width: 1440, height: 900 };
const DESKTOP_SMALL = { width: 1280, height: 860 };
const TABLET_LARGE = { width: 1024, height: 820 };
const TABLET = { width: 768, height: 900 };
const PHONE = { width: 390, height: 780 };
const PHONE_SMALL = { width: 320, height: 720 };
const ZOOM = { width: 720, height: 880 };

const row = (page: Page, key: string) => page.locator(`.dsx-prop[data-property="${key}"]`);

const SCENES: Scene[] = [
  {
    file: "01-desktop-presets.png",
    title: "Preset browser — ten frozen presets plus the canonical base reference",
    query: {},
    viewport: DESKTOP,
    contract: "switchboard",
    surface: "Presets",
    target: "—",
    draft: "Recipe default",
  },
  {
    file: "02-desktop-canonical-base.png",
    title: "Canonical base selected — reference, explicitly not an eleventh preset",
    query: {},
    viewport: DESKTOP,
    contract: "switchboard",
    surface: "Presets",
    target: "—",
    draft: "Recipe default",
    drive: async (page) => {
      await page.locator('[data-preset="switchboard.preset.midnight.v1"]').click();
      await page.locator('[data-preset="__base__"]').click();
    },
  },
  {
    file: "03-desktop-channel-cards-solid.png",
    title: "Channel cards — solid paint edited at the surface layer",
    query: { section: "channel_node" },
    viewport: DESKTOP,
    contract: "switchboard",
    surface: "Channel cards",
    target: "All channel cards on this surface",
    draft: "Custom · local preview",
    drive: async (page) => {
      await page.locator(".dsx-targetsel").selectOption({ index: 1 });
      await row(page, "nodeBackground").locator(".stc-hex input").fill("#1B2333");
    },
  },
  {
    file: "04-desktop-linear-paint.png",
    title: "Linear gradient editor — stop rail, numeric twins, angle dial",
    query: { section: "floor" },
    viewport: DESKTOP,
    contract: "switchboard",
    surface: "Floor",
    target: "All floor in this Verse",
    draft: "Custom · local preview",
    drive: async (page) => {
      const paint = row(page, "floorSurface");
      await paint.locator('.stc-seg button:has-text("LINEAR")').click();
      await paint.locator('.stc-mini:has-text("+ STOP")').click();
      await paint.locator('input[aria-label*="angle" i]').fill("155");
    },
  },
  {
    file: "05-desktop-radial-paint.png",
    title: "Radial gradient editor — shape, focal grid and exact percentages",
    query: { section: "floor" },
    viewport: DESKTOP,
    contract: "switchboard",
    surface: "Floor",
    target: "All floor in this Verse",
    draft: "Custom · local preview",
    drive: async (page) => {
      const paint = row(page, "floorSurface");
      await paint.locator('.stc-seg button:has-text("RADIAL")').click();
      await paint.locator(".stc-focal button").nth(1).click();
    },
  },
  {
    file: "06-desktop-typography.png",
    title: "Typography — approved font registry with live specimens",
    query: { section: "domain_mast", preset: "switchboard.preset.vellum.v1" },
    viewport: DESKTOP,
    contract: "switchboard",
    surface: "Domain mast",
    target: "All domain mast in this Verse",
    draft: "Vellum · local preview",
  },
  {
    file: "07-desktop-inheritance-reset.png",
    title: "Inheritance — an entity value over a preset, with Reset available",
    query: {
      section: "channel_node",
      preset: "switchboard.preset.midnight.v1",
      target: "entity:channel_node:channel:channel-lounge",
    },
    viewport: DESKTOP,
    contract: "switchboard",
    surface: "Channel cards",
    target: "This channel · lounge",
    draft: "Midnight · modified",
    drive: async (page) => {
      await row(page, "nodeRadius").locator('input[type="range"]').fill("4");
    },
  },
  {
    file: "08-desktop-target-selector.png",
    title: "Target selector — four contract-derived scopes, broadest first",
    query: { section: "channel_node" },
    viewport: DESKTOP,
    contract: "switchboard",
    surface: "Channel cards",
    target: "All channel cards in this Verse",
    draft: "Recipe default",
  },
  {
    file: "09-desktop-preset-selected.png",
    title: "Preset selected — rows read PRESET · MIDNIGHT",
    query: { section: "channel_node", preset: "switchboard.preset.midnight.v1" },
    viewport: DESKTOP,
    contract: "switchboard",
    surface: "Channel cards",
    target: "All channel cards in this Verse",
    draft: "Midnight · local preview",
  },
  {
    file: "10-desktop-preset-modified.png",
    title: "Preset modified — only the deviating row reads EDITED · PREVIEW",
    query: { section: "channel_node", preset: "switchboard.preset.midnight.v1" },
    viewport: DESKTOP,
    contract: "switchboard",
    surface: "Channel cards",
    target: "All channel cards in this Verse",
    draft: "Midnight · modified",
    drive: async (page) => {
      await row(page, "nodeRadius").locator('input[type="range"]').fill("3");
    },
  },
  {
    file: "11-desktop-compare.png",
    title: "Compare — recipe base beside the local draft, same specimen",
    query: { section: "channel_node", preset: "switchboard.preset.terrace.v1", compare: "1" },
    viewport: DESKTOP,
    contract: "switchboard",
    surface: "Channel cards",
    target: "All channel cards in this Verse",
    draft: "Terrace · local preview",
  },
  {
    file: "12-desktop-invalid-value.png",
    title: "Invalid value — refused at the field, no operation emitted",
    query: { section: "channel_node" },
    viewport: DESKTOP,
    contract: "switchboard",
    surface: "Channel cards",
    target: "All channel cards in this Verse",
    draft: "Recipe default",
    drive: async (page) => {
      await row(page, "nodeRadius").locator(".stc-num input").fill("99");
      await row(page, "nodeBackground").locator(".stc-hex input").fill("#ZZ12");
    },
  },
  {
    file: "13-desktop-contrast-failure.png",
    title: "Whole-field contrast failure — a ramp whose endpoints both pass",
    query: { section: "floor" },
    viewport: DESKTOP,
    contract: "switchboard",
    surface: "Floor",
    target: "All floor in this Verse",
    draft: "Custom · 1 check failing",
    drive: async (page) => {
      const paint = row(page, "floorSurface");
      await paint.locator('.stc-seg button:has-text("LINEAR")').click();
      await paint.locator(".stc-hex input").first().fill("#000000");
      await paint.locator(".stc-stop").nth(1).click();
      await paint.locator(".stc-hex input").first().fill("#FFFFFF");
      await row(page, "roomHeadingColor").locator(".stc-hex input").fill("#767676");
    },
  },
  {
    file: "14-desktop-unknown-control.png",
    title: "Unknown control key — one row degrades, its neighbours keep editing",
    query: { section: "channel_node", fault: "unknownControl" },
    viewport: DESKTOP,
    contract: "switchboard",
    surface: "Channel cards",
    target: "All channel cards in this Verse",
    draft: "Recipe default",
    note: "This Studio build's registry lacks shadow.preset.v1; the contract stays valid.",
  },
  {
    file: "15-desktop-unsupported-preview.png",
    title: "Unsupported preview — calm explanation, controls unaffected",
    query: { section: "verse_shell", fault: "missingPreview" },
    viewport: DESKTOP,
    contract: "switchboard",
    surface: "Verse",
    target: "All verse in this Verse",
    draft: "Recipe default",
  },
  {
    file: "16-desktop-preview-loader-failure.png",
    title: "Preview loader unavailable — retry offered, shell intact",
    query: { section: "channel_node", fault: "loaderFailure" },
    viewport: DESKTOP,
    contract: "switchboard",
    surface: "Channel cards",
    target: "All channel cards in this Verse",
    draft: "Recipe default",
  },
  {
    file: "17-desktop-resource-unavailable.png",
    title: "Resource image — honestly unavailable, no imitation picker",
    query: { contract: "resource" },
    viewport: DESKTOP,
    contract: "resource proof",
    surface: "Note card",
    target: "Entire Verse",
    draft: "Recipe default",
  },
  {
    file: "18-desktop-minimal-recipe.png",
    title: "Minimal recipe — one surface, four properties, no Presets row",
    query: { contract: "minimal" },
    viewport: DESKTOP,
    contract: "minimal",
    surface: "Note card",
    target: "Entire Verse",
    draft: "Recipe default",
  },
  {
    file: "19-desktop-dirty-close-dialog.png",
    title: "Dirty close — the discard dialog states what is actually true",
    query: { section: "channel_node", preset: "switchboard.preset.signal.v1" },
    viewport: DESKTOP,
    contract: "switchboard",
    surface: "Channel cards",
    target: "All channel cards in this Verse",
    draft: "Signal · local preview",
    drive: async (page) => {
      await row(page, "nodeRadius").locator('input[type="range"]').fill("2");
      await page.locator('button[aria-label="Close Design Studio"]').click();
    },
  },
  {
    file: "20-desktop-keyboard-focus.png",
    title: "Keyboard focus — the ember focus ring on the design map",
    query: { section: "channel_node" },
    viewport: DESKTOP,
    contract: "switchboard",
    surface: "Channel cards",
    target: "All channel cards in this Verse",
    draft: "Recipe default",
    drive: async (page) => {
      await page.locator('button[data-section="channel_node"]').focus();
    },
  },
  {
    file: "21-desktop-1280.png",
    title: "Desktop 1280 — same composition, tighter inspector columns",
    query: { section: "channel_node", preset: "switchboard.preset.foundry.v1" },
    viewport: DESKTOP_SMALL,
    contract: "switchboard",
    surface: "Channel cards",
    target: "All channel cards in this Verse",
    draft: "Foundry · local preview",
  },
  {
    file: "22-tablet-1024.png",
    title: "Tablet 1024 — split plate: stage beside a full-height inspector",
    query: { section: "channel_node", preset: "switchboard.preset.meridian.v1" },
    viewport: TABLET_LARGE,
    contract: "switchboard",
    surface: "Channel cards",
    target: "All channel cards in this Verse",
    draft: "Meridian · local preview",
  },
  {
    file: "23-tablet-768-rail.png",
    title: "Tablet 768 — stack plate: fitted stage over a scrolling inspector",
    query: { section: "channel_node", preset: "switchboard.preset.foundry.v1" },
    viewport: TABLET,
    contract: "switchboard",
    surface: "Channel cards",
    target: "All channel cards in this Verse",
    draft: "Foundry · local preview",
  },
  {
    file: "24-phone-390-sections.png",
    title: "Phone 390 — the design map as a modal sheet, with dirty dots",
    query: { preset: "switchboard.preset.terrace.v1", task: "preview" },
    viewport: PHONE,
    contract: "switchboard",
    surface: "Design map",
    target: "—",
    draft: "Terrace · local preview",
    // The map is a sheet on a flow plate, unmounted until it is asked for.
    drive: async (page) => {
      await page.locator("[data-design-map-trigger]").click();
      await page.locator("[data-design-map-sheet]").waitFor();
    },
  },
  {
    file: "25-phone-390-inspector.png",
    title: "Phone 390 — the Edit task owns the pane, preview one tap away",
    query: { section: "channel_node", preset: "switchboard.preset.terrace.v1", task: "edit" },
    viewport: PHONE,
    contract: "switchboard",
    surface: "Channel cards",
    target: "All channel cards in this Verse",
    draft: "Terrace · local preview",
  },
  {
    file: "26-phone-390-gradient.png",
    title: "Phone 390 gradient editor — 28px rail, 22px handles, full capability",
    query: { section: "floor", preset: "switchboard.preset.emberCourt.v1", task: "edit" },
    viewport: PHONE,
    contract: "switchboard",
    surface: "Floor",
    target: "All floor in this Verse",
    draft: "Ember Court · modified",
    drive: async (page) => {
      const paint = row(page, "floorSurface");
      await paint.locator('.stc-seg button:has-text("LINEAR")').click();
      await paint.locator('.stc-mini:has-text("+ STOP")').click();
    },
  },
  {
    file: "27-phone-320.png",
    title: "Phone 320 — narrowest supported width, no horizontal overflow",
    query: { section: "channel_node", preset: "switchboard.preset.kiosk.v1", task: "edit" },
    viewport: PHONE_SMALL,
    contract: "switchboard",
    surface: "Channel cards",
    target: "All channel cards in this Verse",
    draft: "Kiosk · local preview",
  },
  {
    file: "28-zoom-200.png",
    title: "200% zoom equivalent — map behind a menu, nothing horizontal",
    query: { section: "channel_node", preset: "switchboard.preset.basalt.v1" },
    viewport: ZOOM,
    contract: "switchboard",
    surface: "Channel cards",
    target: "All channel cards in this Verse",
    draft: "Basalt · local preview",
  },
  {
    file: "29-zoom-200-menu-open.png",
    title: "200% zoom — the design map overlay open",
    query: { section: "channel_node" },
    viewport: ZOOM,
    contract: "switchboard",
    surface: "Channel cards",
    target: "All channel cards in this Verse",
    draft: "Recipe default",
    drive: async (page) => {
      await page.locator('button[aria-label="Open design map"]').click();
    },
  },
  {
    file: "30-desktop-light-preset.png",
    title: "Light preset on neutral chrome — the bench never tints the specimen",
    query: { section: "channel_node", preset: "switchboard.preset.porcelain.v1" },
    viewport: DESKTOP,
    contract: "switchboard",
    surface: "Channel cards",
    target: "All channel cards in this Verse",
    draft: "Porcelain · local preview",
  },
  {
    file: "31-desktop-profile-card.png",
    title: "Recipe-owned profile surface — only declared values are editable",
    query: { section: "profile_card", preset: "switchboard.preset.emberCourt.v1" },
    viewport: DESKTOP,
    contract: "switchboard",
    surface: "Profile card",
    target: "All profile card in this Verse",
    draft: "Ember Court · local preview",
  },
  {
    file: "32-desktop-preview-states.png",
    title: "Declared preview states — unread selected from the preview envelope",
    query: { section: "channel_node", state: "unread", preset: "switchboard.preset.signal.v1" },
    viewport: DESKTOP,
    contract: "switchboard",
    surface: "Channel cards",
    target: "All channel cards in this Verse",
    draft: "Signal · local preview",
  },
  {
    file: "33-desktop-reduced-motion.png",
    title: "Reduced motion — transitions stripped, layout identical",
    query: { section: "channel_node", preset: "switchboard.preset.midnight.v1" },
    viewport: DESKTOP,
    contract: "switchboard",
    surface: "Channel cards",
    target: "All channel cards in this Verse",
    draft: "Midnight · local preview",
    note: "Captured with prefers-reduced-motion: reduce.",
  },
];

test.describe("DS-R3 visual evidence", () => {
  for (const [index, item] of SCENES.entries()) {
    test(`evidence ${item.file}`, async ({ page }) => {
      if (item.file.includes("reduced-motion")) {
        await page.emulateMedia({ reducedMotion: "reduce" });
      }
      await page.setViewportSize(item.viewport);
      await page.goto(`${HARNESS}?${new URLSearchParams(item.query).toString()}`, {
        waitUntil: "networkidle",
      });
      await expect(page.locator("[data-studio-root]")).toBeVisible();
      await page.waitForTimeout(500);
      if (item.drive) await item.drive(page);
      await page.waitForTimeout(400);
      const overflow = await page.evaluate(() =>
        document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow, `${item.file} must not scroll horizontally`).toBeLessThanOrEqual(2);
      await page.screenshot({ path: path.join(EVIDENCE_DIR, item.file) });
      expect(index).toBeGreaterThanOrEqual(0);
    });
  }

  test("evidence index", async () => {
    const lines = [
      "# Design Studio DS-R3 — visual evidence",
      "",
      "Natural-scale captures of the dormant, fixture-only Design Studio overlay.",
      "Every frame is the real component tree on `designStudioHarness.html`, which is",
      "not a Vite build input. No production route, live Verse, account, Resource or",
      "network call is involved anywhere in this catalogue.",
      "",
      "Reproduce any frame with:",
      "",
      "```",
      "cd rora-frontend && npm run dev",
      "# then open the URL in the Scene column",
      "```",
      "",
      "| # | File | Scene | Viewport | Contract | Surface | Target | Draft state | Notes |",
      "| - | ---- | ----- | -------- | -------- | ------- | ------ | ----------- | ----- |",
    ];
    SCENES.forEach((item, index) => {
      const url = `/designStudioHarness.html?${new URLSearchParams(item.query).toString()}`;
      lines.push([
        "",
        String(index + 1),
        `\`${item.file}\``,
        `${item.title}<br>\`${url}\``,
        `${item.viewport.width}×${item.viewport.height}`,
        item.contract,
        item.surface,
        item.target,
        item.draft,
        item.note || (item.drive ? "Driven interactively before capture." : "—"),
        "",
      ].join(" | ").trim());
    });
    lines.push(
      "",
      "## Known limitations",
      "",
      "- Every contract here is synthetic and `testOnly`. The real Channel Hub Shape",
      "  Contract is deliberately not registered, so the switchboard proof contract",
      "  mirrors its twenty-nine mutable coordinates under a synthetic identity.",
      "- Scope targets are one synthetic room and one synthetic channel supplied by",
      "  the fixture target authority. The DS-R4 server target path is certified",
      "  separately and no real recipe adapter is active.",
      "- `APPLY TO VERSE · AUTHORITY REQUIRED` is inert in this isolated fixture;",
      "  authenticated DS-R4 review/Apply states are certified in their own harness mode.",
      "",
    );
    fs.writeFileSync(path.join(EVIDENCE_DIR, "INDEX.md"), `${lines.join("\n")}\n`);
    expect(fs.existsSync(path.join(EVIDENCE_DIR, "INDEX.md"))).toBe(true);
  });
});

test.describe("accessibility", () => {
  const scan = async (page: Page) => new AxeBuilder({ page })
    .include("[data-studio-root]")
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();

  test("desktop presets and inspector pass axe", async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    await page.goto(HARNESS, { waitUntil: "networkidle" });
    await expect(page.locator("[data-studio-root]")).toBeVisible();
    const presets = await scan(page);
    expect(presets.violations.map((entry) => `${entry.id}:${entry.impact}`)).toEqual([]);

    await page.locator('button[data-section="channel_node"]').click();
    await page.waitForTimeout(400);
    const inspector = await scan(page);
    expect(inspector.violations.map((entry) => `${entry.id}:${entry.impact}`)).toEqual([]);
  });

  test("the paint editor passes axe in every mode", async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    await page.goto(`${HARNESS}?section=floor`, { waitUntil: "networkidle" });
    const paint = row(page, "floorSurface");
    for (const mode of ["LINEAR", "RADIAL", "SOLID"]) {
      await paint.locator(`.stc-seg button:has-text("${mode}")`).click();
      await page.waitForTimeout(250);
      const result = await scan(page);
      expect(
        result.violations.map((entry) => `${mode}:${entry.id}`),
        `axe violations in ${mode} mode`,
      ).toEqual([]);
    }
  });

  test("the phone flow passes axe on the map sheet and both tasks", async ({ page }) => {
    await page.setViewportSize(PHONE);
    await page.goto(HARNESS, { waitUntil: "networkidle" });
    await expect(page.locator('[data-studio-root][data-mode="flow"]')).toBeVisible();
    const preview = await scan(page);
    expect(preview.violations.map((entry) => entry.id)).toEqual([]);

    // The design map is a modal sheet on a flow plate, so it is its own scan.
    await page.locator("[data-design-map-trigger]").click();
    await expect(page.locator("[data-design-map-sheet]")).toBeVisible();
    const sheet = await scan(page);
    expect(sheet.violations.map((entry) => entry.id)).toEqual([]);

    await page.locator('button[data-section="channel_node"]').click();
    await page.getByRole("tab", { name: "Edit" }).click();
    await page.waitForTimeout(400);
    const edit = await scan(page);
    expect(edit.violations.map((entry) => entry.id)).toEqual([]);
  });

  test("the discard dialog passes axe and is announced as a dialog", async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    await page.goto(`${HARNESS}?section=channel_node`, { waitUntil: "networkidle" });
    await row(page, "nodeRadius").locator('input[type="range"]').fill("18");
    await page.locator('button[aria-label="Close Design Studio"]').click();
    await expect(page.locator('[role="alertdialog"]')).toHaveAttribute("aria-modal", "true");
    const result = await scan(page);
    expect(result.violations.map((entry) => entry.id)).toEqual([]);
  });

  test("landmarks, headings and live regions are present", async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    await page.goto(`${HARNESS}?section=channel_node`, { waitUntil: "networkidle" });
    await expect(page.locator('nav[aria-label="Design map"]')).toBeVisible();
    await expect(page.locator('section[aria-label="Preview"]')).toBeVisible();
    await expect(page.locator('aside[aria-label="Channel cards properties"]')).toBeVisible();
    await expect(page.locator("h1")).toHaveText("Design Studio");
    await expect(page.locator(".dsx-insphead h2")).toHaveText("Channel cards");
    // The property-concern heading specifically, not the design map's own
    // group label, which shares the class.
    await expect(page.locator(".dsx-propgroup .dsx-grp").first()).toBeVisible();
    await expect(page.locator('.dsx-pill[aria-live="polite"]')).toBeVisible();
    await expect(page.locator('.dsx-bar [aria-live="polite"]')).toBeVisible();
  });

  test("state is never carried by colour alone", async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    await page.goto(`${HARNESS}?section=channel_node`, { waitUntil: "networkidle" });
    await row(page, "nodeRadius").locator('input[type="range"]').fill("18");
    // Dirty carries a dot AND a described count; source carries words.
    const description = await page.locator("#dsx-rail-desc-channel_node").textContent();
    expect(description).toContain("1 local change");
    await expect(row(page, "nodeRadius")).toHaveAttribute("data-source", "edited");
    // Selection carries aria-current, not only an accent bar.
    await expect(page.locator('button[data-section="channel_node"]'))
      .toHaveAttribute("aria-current", "true");
  });
});
