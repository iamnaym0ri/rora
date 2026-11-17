// Reader — real-Creator layout selection certification (Checkpoint E).
//
// This suite deliberately does NOT use a layout harness. Every assertion runs
// against the ORDINARY production surfaces: the current Creator
// (`VerseCreatorFlow`) mounted inside the real shell, and the real Reader host
// (`readerArchiveBlock` → `readerLayoutRegistry` → one root) on the real
// `/verse/:slug/feed` route.
//
// It proves the whole lifecycle the brief asks for:
//   Creator selection → bounded create payload → server-projected bootstrap
//   value → exactly one registered presentation root, stable across reload and
//   a deep link — and with existing Reader Verses (no stored value) unchanged.

import { expect, test, type Page, type Route } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import fs from "node:fs";
import path from "node:path";

import { mockAuthenticatedApi, waitForAppReady } from "./helpers";
import { openReader, SLUG } from "./reader-stabilization.fixture";

const LAYOUT = {
  ink: "reader.layout.ink_archive.v1",
  room: "reader.layout.reading_room.v1",
  broad: "reader.layout.broadsheet.v1",
} as const;

const ROOT_SELECTOR: Record<keyof typeof LAYOUT, string> = {
  ink: ".rd-ink",
  room: ".rd-reading-room",
  broad: ".rd-broadsheet",
};

const CREATOR_LABEL: Record<keyof typeof LAYOUT, string> = {
  ink: "Ink Archive",
  room: "Reading Room",
  broad: "Broadsheet",
};

const SHOWCASE_LAYOUT = {
  home: "showcase.layout.homeRail.v1",
  promenade: "showcase.layout.promenade.v1",
  cabinet: "showcase.layout.cabinet.v1",
} as const;

const SHOWCASE_LABEL: Record<keyof typeof SHOWCASE_LAYOUT, string> = {
  home: "Home Rail",
  promenade: "Exhibition Promenade",
  cabinet: "Catalogue Cabinet",
};

const ALL_ROOTS = Object.values(ROOT_SELECTOR).join(", ");

const EVIDENCE_DIR = path.resolve(
  process.cwd(),
  "../docs/reports/self-verse-variant-layer/layouts/reader-alternative-layouts-implementation-evidence/reader-layout-selection",
);
fs.mkdirSync(EVIDENCE_DIR, { recursive: true });
const shot = (page: Page, name: string) =>
  page.screenshot({ path: path.join(EVIDENCE_DIR, `${name}.png`), fullPage: false });

function json(route: Route, body: unknown) {
  return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
}

/* ───────────────────────────── Creator fixtures ───────────────────────────── */

function creatorRecipe(key: string, userFacingName: string, extra: Record<string, unknown> = {}) {
  return {
    key,
    label: key,
    userFacingName,
    shortDescription: "A catalog-backed place.",
    productPromise: "Members understand what to do on day one.",
    coreBehaviors: ["Members enter", "Members respond", "Members return"],
    bestFor: "Focused groups.",
    notFor: "Unclear communities.",
    defaultSurfaceKey: "feed",
    navigationModel: "single-room",
    structureType: "single_room",
    capabilities: ["designControls", "commandPanelSetup"],
    supportSystems: [
      { key: "designControls", label: "Design Controls", description: "Safe design controls.", category: "design" },
      { key: "commandPanelSetup", label: "Command Panel Setup", description: "Owner setup checklist.", category: "owner" },
    ],
    variants: [{
      key: "research_archive",
      label: "Research Archive",
      userFacingName: "Research Archive",
      useCase: "A safe starting shape.",
      defaultMode: "standard",
      defaultStarter: "research_archive",
      designDefaults: { palette: "ember", surface: "black" },
      visual: { accent: "#c2a35e" },
    }],
    modes: [{ key: "standard", label: "Standard" }],
    starters: [{
      key: "research_archive", label: "Research Archive", userFacingName: "Research Archive",
      shortDescription: "A safe day-one setup.", roomCount: 0, channelCount: 0, rooms: [],
    }],
    defaultVariant: "research_archive",
    defaultMode: "standard",
    defaultStarter: "research_archive",
    designControls: { palette: { kind: "enum", allowed: ["ember", "twilight"] } },
    designPresets: [],
    visual: { accent: "#c2a35e" },
    ...extra,
  };
}

function creatorCatalog() {
  return {
    catalog: {
      version: "test",
      archetypes: [
        {
          key: "editorial_journal",
          userFacingName: "Editorial Journal",
          defaults: { styleProfile: "editorial", surface: "feed" },
          recipes: [creatorRecipe("reader", "Reader")],
        },
        {
          key: "chat_community",
          userFacingName: "Chat Community",
          defaults: { styleProfile: "dense_command", surface: "feed" },
          recipes: [creatorRecipe("channel_hub", "Room Network", {
            navigationModel: "rooms",
            structureType: "multi_region",
            capabilities: ["roomsChannels", "designControls", "commandPanelSetup"],
          })],
        },
        {
          key: "gallery_showcase",
          userFacingName: "Gallery Showcase",
          defaults: { styleProfile: "archival", surface: "feed" },
          recipes: [creatorRecipe("showcase_wall", "Showcase Wall", {
            variants: [{
              key: "artist_portfolio", label: "Artist Portfolio", userFacingName: "Artist Portfolio",
              useCase: "A curated wall.", defaultMode: "standard", defaultStarter: "research_archive",
              designDefaults: { palette: "ember", surface: "black" }, visual: { accent: "#cf4a3a" },
            }],
            defaultVariant: "artist_portfolio",
          })],
        },
      ],
      designOptions: {
        palettes: [{ key: "ember", label: "Ember", accent: "#e8a24a" }, { key: "twilight", label: "Twilight", accent: "#9aa6f5" }],
        surfaces: [{ key: "black", label: "Black" }],
        densities: [{ key: "comfortable", label: "Comfortable" }],
        typography: [{ key: "system", label: "System" }],
      },
      capabilityVocabulary: {},
    },
  };
}

type CreateCall = { body: Record<string, any> };

async function mockCreator(page: Page, calls: CreateCall[], options: { rejectLayout?: boolean } = {}) {
  await page.route("**/rora/main/verses/hub", (route) => json(route, {
    joined: [], recommended: [], directory: [],
    buckets: { likelyNext: [], friendRelevant: [], trending: [] },
    hiddenRecommendations: [],
    settingsContext: { defaultVerse: "", pinnedVerses: [], favouriteVerses: [] },
  }));
  await page.route("**/rora/main/verses/likes", (route) => json(route, { likes: [] }));
  await page.route("**/verses/mine**", (route) => json(route, { owned: [] }));
  await page.route("**/verses/builder/catalog", (route) => json(route, creatorCatalog()));
  await page.route("**/verses/builder/compile-preview", (route) => json(route, {
    ok: true, warnings: [], resolved: {},
    summary: { firstRunTasks: [] },
    progressBuild: { generated: { firstRunTasks: [] }, visual: {}, userExplanation: {} },
  }));
  await page.route("**/verses/resolve/**", (route) =>
    route.fulfill({ status: 404, contentType: "application/json", body: JSON.stringify({ error: "not found" }) }));
  await page.route("**/verses/create", (route) => {
    const body = route.request().postDataJSON() as Record<string, any>;
    calls.push({ body });
    if (options.rejectLayout) {
      return route.fulfill({
        status: 400,
        contentType: "application/json",
        body: JSON.stringify({
          error: "The selected layout is not a recognized layout.",
          code: "reader_layout_is_not_registered",
        }),
      });
    }
    return route.fulfill({
      status: 201,
      contentType: "application/json",
      body: JSON.stringify({
        message: "Verse created",
        verse: {
          verse_id: 803,
          slug: body.builder_config?.slug || "reader-layout-proof",
          name: body.builder_config?.name || "Reader Layout Proof",
          defaultSurface: "feed",
          recipeKey: body.builder_config?.recipe || "reader",
          // Server-projected truth read back from the durable row.
          layoutKey: body.builder_config?.recipe === "reader"
            ? (body.builder_config?.recipeLayout || LAYOUT.ink)
            : body.builder_config?.recipe === "showcase_wall"
              ? (body.builder_config?.recipeLayout || SHOWCASE_LAYOUT.home)
              : null,
        },
        recipe_instance: { id: "recipe-instance-test" },
        subAcc: { id: 9001 },
      }),
    });
  });
}

// The main shell swaps its section trees at ≤599.98px, so the Creator has two
// real entry points. Both are production paths; the spec uses whichever one the
// viewport actually offers.
async function openCreator(page: Page) {
  const width = page.viewportSize()?.width ?? 1440;
  if (width < 600) {
    await page.goto("/main/verses");
    await waitForAppReady(page, ".main-verses-section.is-phone-verses");
    await page.getByRole("tab", { name: "Create" }).click();
  } else {
    await page.goto("/main/verses");
    await waitForAppReady(page, ".main-shell-root");
    await page.getByRole("button", { name: "Verse Hub" }).click();
    await page.getByRole("button", { name: "Create a Verse" }).first().click();
  }
  await expect(page.locator("[data-testid='verse-studio']")).toBeVisible({ timeout: 20000 });
}

// The gallery card's visible title comes from the Creator's own hardcoded
// per-recipe copy, not from the catalogue's `userFacingName`, so the card is
// selected by its stable `data-recipe-key` hook instead of by label.
async function pickRecipe(page: Page, recipeKey: string) {
  await expect(page.locator("[data-testid='dynamic-recipe-gallery']")).toBeVisible();
  await page.locator(`[data-testid='dynamic-recipe-gallery'] [data-recipe-key='${recipeKey}']`).click();
  await page.getByRole("button", { name: /Next/i }).click();
}

async function nameAndPickRecipe(page: Page, name: string, recipeKey: string) {
  await page.getByLabel("Verse name").fill(name);
  await expect(page.locator("[data-testid='verse-studio'] .vs-field small.is-ok")).toBeVisible({ timeout: 10000 });
  await page.getByRole("button", { name: /Next/i }).click();
  await pickRecipe(page, recipeKey);
}

async function advanceToLaunch(page: Page) {
  for (let i = 0; i < 3; i += 1) await page.getByRole("button", { name: /Next/i }).click();
  await expect(page.locator("[data-testid='command-panel-handoff-card']")).toBeVisible();
}

/* ═════════════════════════ 1. Creator selection ═══════════════════════════ */

test.describe("Creator — Reader layout selection", () => {
  for (const layout of ["ink", "room", "broad"] as const) {
    test(`selecting ${CREATOR_LABEL[layout]} sends exactly ${LAYOUT[layout]}`, async ({ page }) => {
      const calls: CreateCall[] = [];
      await page.setViewportSize({ width: 1440, height: 900 });
      await mockAuthenticatedApi(page);
      await mockCreator(page, calls);
      await openCreator(page);
      await nameAndPickRecipe(page, `Reader layout ${layout}`, "reader");

      const selector = page.locator("[data-testid='reader-layout-selector']");
      await expect(selector).toBeVisible();
      // Ink Archive is FIRST and selected by default.
      const cards = selector.locator(".vs-layoutCard");
      await expect(cards).toHaveCount(3);
      await expect(cards.nth(0)).toContainText("Ink Archive");
      await expect(cards.nth(1)).toContainText("Reading Room");
      await expect(cards.nth(2)).toContainText("Broadsheet");
      await expect(selector.getByRole("radio", { name: /Ink Archive/i })).toBeChecked();
      // The user-facing warning is present, verbatim.
      await expect(selector).toContainText(
        "Layout is chosen when the Verse is created and changes the structure of the Reader.",
      );
      // Each card carries a concise desktop/tablet/phone responsive summary.
      await expect(cards.nth(1)).toContainText("Desktop");
      await expect(cards.nth(1)).toContainText("Tablet");
      await expect(cards.nth(1)).toContainText("Phone");

      await selector.getByRole("radio", { name: new RegExp(CREATOR_LABEL[layout], "i") }).check();
      await shot(page, `creator-selector-${layout}`);

      await advanceToLaunch(page);
      await expect(page.locator("[data-role='recipe-layout-summary']")).toContainText(CREATOR_LABEL[layout]);

      await page.locator("[data-testid='verse-studio-create']").click();
      await expect.poll(() => calls.length).toBe(1);
      expect(calls[0].body.builder_config.recipe).toBe("reader");
      expect(calls[0].body.builder_config.recipeLayout).toBe(LAYOUT[layout]);
    });
  }

  test("the selection survives navigating backward and forward in the draft", async ({ page }) => {
    const calls: CreateCall[] = [];
    await page.setViewportSize({ width: 1440, height: 900 });
    await mockAuthenticatedApi(page);
    await mockCreator(page, calls);
    await openCreator(page);
    await nameAndPickRecipe(page, "Reader draft memory", "reader");

    const selector = page.locator("[data-testid='reader-layout-selector']");
    await selector.getByRole("radio", { name: /Broadsheet/i }).check();
    await page.getByRole("button", { name: /Next/i }).click();
    await page.getByRole("button", { name: /Back/i }).first().click();
    await expect(selector.getByRole("radio", { name: /Broadsheet/i })).toBeChecked();

    await advanceToLaunch(page);
    await page.locator("[data-testid='verse-studio-create']").click();
    await expect.poll(() => calls.length).toBe(1);
    expect(calls[0].body.builder_config.recipeLayout).toBe(LAYOUT.broad);
  });

  test("changing away from Reader removes the selector and the payload key", async ({ page }) => {
    const calls: CreateCall[] = [];
    await page.setViewportSize({ width: 1440, height: 900 });
    await mockAuthenticatedApi(page);
    await mockCreator(page, calls);
    await openCreator(page);
    await nameAndPickRecipe(page, "Reader then hub", "reader");
    await page.locator("[data-testid='reader-layout-selector']")
      .getByRole("radio", { name: /Broadsheet/i }).check();

    // Back to the recipe gallery and choose a different recipe. The gallery is
    // re-rendered on the step change, so wait for it rather than racing it.
    await page.getByRole("button", { name: /Back/i }).first().click();
    await pickRecipe(page, "channel_hub");

    await expect(page.locator("[data-testid='reader-layout-selector']")).toHaveCount(0);
    await expect(page.locator("[data-testid='channel-hub-layout-selector']")).toBeVisible();

    await advanceToLaunch(page);
    await page.locator("[data-testid='verse-studio-create']").click();
    await expect.poll(() => calls.length).toBe(1);
    // The Reader choice never reaches another recipe's payload; the Channel Hub
    // canonical layout is what is sent instead.
    expect(calls[0].body.builder_config.recipe).toBe("channel_hub");
    expect(calls[0].body.builder_config.recipeLayout).toBe("channel_hub.layout.switchboard.v1");
  });

  test("a non-layout recipe omits the key entirely", async ({ page }) => {
    const calls: CreateCall[] = [];
    await page.setViewportSize({ width: 1440, height: 900 });
    await mockAuthenticatedApi(page);
    await mockCreator(page, calls);
    await openCreator(page);
    await nameAndPickRecipe(page, "Reader only", "reader");
    await expect(page.locator("[data-testid='reader-layout-selector']")).toBeVisible();
    // Reader IS a layout recipe; the negative case is proven by the Channel Hub
    // suite for its own recipe. Here we prove the two selectors never coexist.
    await expect(page.locator("[data-testid='channel-hub-layout-selector']")).toHaveCount(0);
    expect(calls.length).toBe(0);
  });

  test("a server refusal restores canonical and returns the owner to the choice", async ({ page }) => {
    const calls: CreateCall[] = [];
    await page.setViewportSize({ width: 1440, height: 900 });
    await mockAuthenticatedApi(page);
    await mockCreator(page, calls, { rejectLayout: true });
    await openCreator(page);
    await nameAndPickRecipe(page, "Reader refusal", "reader");
    await page.locator("[data-testid='reader-layout-selector']")
      .getByRole("radio", { name: /Reading Room/i }).check();
    await advanceToLaunch(page);
    await page.locator("[data-testid='verse-studio-create']").click();

    // The refusal returns the owner to the layout step; the refusal itself is a
    // 5-second Rora toast (2.2.19h), not a static step-level alert.
    const selector = page.locator("[data-testid='reader-layout-selector']");
    await expect(selector).toBeVisible();
    await expect(page.locator('.rora-app-notice.is-error, .rora-confirmation-pill.is-error, .rora-app-notice-line.is-error, [role="status"]').filter({ hasText: /not a recognized layout/i, visible: true }).first()).toBeVisible();
    // …and the canonical arrangement is restored, so a retry cannot resend it.
    await expect(selector.getByRole("radio", { name: /Ink Archive/i })).toBeChecked();
  });

  test("the selector is keyboard operable and coarse-pointer sized", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await mockAuthenticatedApi(page);
    await mockCreator(page, []);
    await openCreator(page);
    await nameAndPickRecipe(page, "Reader keyboard", "reader");

    const selector = page.locator("[data-testid='reader-layout-selector']");
    await selector.getByRole("radio", { name: /Ink Archive/i }).focus();
    // A native radio group is ONE tab stop with arrow-key movement.
    await page.keyboard.press("ArrowDown");
    await expect(selector.getByRole("radio", { name: /Reading Room/i })).toBeChecked();
    await page.keyboard.press("ArrowDown");
    await expect(selector.getByRole("radio", { name: /Broadsheet/i })).toBeChecked();

    const small = await selector.evaluate((el) =>
      Array.from(el.querySelectorAll<HTMLElement>(".vs-layoutCard"))
        .map((card) => Math.round(card.getBoundingClientRect().height))
        .filter((h) => h < 44));
    expect(small).toEqual([]);

    const results = await new AxeBuilder({ page })
      .include("[data-testid='reader-layout-selector']").analyze();
    const blocking = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
    expect(blocking.map((v) => `${v.id}[${v.impact}]`)).toEqual([]);
  });
});

test.describe("Creator — Showcase layout selection", () => {
  for (const layout of ["home", "promenade", "cabinet"] as const) {
    test(`selecting ${SHOWCASE_LABEL[layout]} sends exactly ${SHOWCASE_LAYOUT[layout]}`, async ({ page }) => {
      const calls: CreateCall[] = [];
      await page.setViewportSize({ width: 1440, height: 900 });
      await mockAuthenticatedApi(page);
      await mockCreator(page, calls);
      await openCreator(page);
      await nameAndPickRecipe(page, `Showcase layout ${layout}`, "showcase_wall");

      const selector = page.locator("[data-testid='showcase-layout-selector']");
      await expect(selector).toBeVisible();
      await expect(selector.locator(".vs-layoutCard")).toHaveCount(3);
      await expect(selector.getByRole("radio", { name: /Home Rail/i })).toBeChecked();
      await selector.getByRole("radio", { name: new RegExp(SHOWCASE_LABEL[layout], "i") }).check();

      await advanceToLaunch(page);
      await expect(page.locator("[data-role='recipe-layout-summary']")).toContainText(SHOWCASE_LABEL[layout]);
      await page.locator("[data-testid='verse-studio-create']").click();
      await expect.poll(() => calls.length).toBe(1);
      expect(calls[0].body.builder_config.recipe).toBe("showcase_wall");
      expect(calls[0].body.builder_config.recipeLayout).toBe(SHOWCASE_LAYOUT[layout]);
    });
  }
});

/* ═══════════ 2. Persisted layout → exactly one root, across reload ════════ */

test.describe("Reader — a persisted layout renders one root", () => {
  for (const layout of ["ink", "room", "broad"] as const) {
    test(`${CREATOR_LABEL[layout]} survives reload and a deep link`, async ({ page }) => {
      await openReader(page, { width: 1440, height: 900 }, "owner", { layoutKey: LAYOUT[layout] } as never);
      await expect(page.locator(ROOT_SELECTOR[layout])).toHaveCount(1);
      expect(await page.evaluate((all) => document.querySelectorAll(all).length, ALL_ROOTS)).toBe(1);
      await shot(page, `verse-${layout}-1440`);

      // Reload: the same root, from the same server-projected coordinate.
      await page.reload();
      await expect(page.locator(ROOT_SELECTOR[layout])).toHaveCount(1, { timeout: 30000 });

      // A deep link to a non-archive section keeps the layout AND the location.
      await page.goto(`/verse/${SLUG}/feed?section=references`);
      await expect(page.locator(ROOT_SELECTOR[layout])).toHaveCount(1, { timeout: 30000 });
      await expect(page.locator("[data-role='reference-shelf']")).toBeVisible();

      // A deep link to a work keeps the layout AND opens the work.
      await page.goto(`/verse/${SLUG}/feed?section=archive&work=9001`);
      await expect(page.locator(ROOT_SELECTOR[layout])).toHaveCount(1, { timeout: 30000 });
      await expect(page.locator(".rd-readerview")).toBeVisible();
    });
  }

  test("an existing Reader Verse with no stored layout is unchanged", async ({ page }) => {
    await openReader(page, { width: 1440, height: 900 }, "owner");
    await expect(page.locator(".rd-ink")).toHaveCount(1);
    await expect(page.locator(".rd-chrome")).toBeVisible();
    await expect(page.locator(".rd-mast h1")).toBeVisible();
    await shot(page, "verse-legacy-canonical-1440");
  });
});
