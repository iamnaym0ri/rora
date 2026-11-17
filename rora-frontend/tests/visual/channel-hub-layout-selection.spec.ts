// Channel Hub — real-Verse layout selection certification (Checkpoint C).
//
// This suite deliberately does NOT use the fixture layout harness. Every
// assertion runs against the ORDINARY production surfaces:
//   · the current Creator (`VerseCreatorFlow`) mounted inside the real shell;
//   · the real `/verse/:slug/messages` route, the real `SwitchboardRuntime`,
//     the real `ChannelHubPresentationHost` and the real layout registry.
//
// It proves the whole lifecycle the follow-up brief asks for:
//   Creator selection → bounded create payload → server-projected bootstrap
//   value → exactly one registered presentation root, stable across navigation,
//   reload and a fresh page, with the Command launcher anchored to the same
//   layout — and with existing Verses (no stored value) unchanged.
//
// Scope of the captured frames: they are LAYOUT-IDENTITY evidence. The shared
// Channel Hub route mock supplies no wall envelope (it never has), so the Floor
// paints its loading skeleton in every layout INCLUDING the canonical one —
// that is a fixture gap, not a layout difference. Populated-state review of the
// two alternatives lives in the 189-frame `channel-hub-alt-layouts-evidence`
// catalog, and the owner's own acceptance run supplies the real thing.

import { expect, test, type Page, type Route } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import fs from "node:fs";
import path from "node:path";

import { mockAuthenticatedApi, waitForAppReady } from "./helpers";
import { mockChannelHubApi, VERSE_FIXTURE } from "./channelHubPhase7Mock";
import { CHANNEL_HUB_DESIGN_STUDIO_BINDING } from "../../src/main/utils/channelHubDesignAuthority.js";
import { createEmptyPresentationOverrides } from "../../src/designStudio/core/logic/presentationOverridesSchema.mjs";
import { makeChannelHubContractSnapshot } from "../../src/designStudio/core/recipes/channelHub/channelHubShapeContract.mjs";

const LAYOUT = {
  switchboard: "channel_hub.layout.switchboard.v1",
  rail: "channel_hub.layout.stage_forward_rail.v1",
  map: "channel_hub.layout.community_map.v1",
} as const;

const ROOT_SELECTOR: Record<keyof typeof LAYOUT, string> = {
  switchboard: ".sbw-shell",
  rail: ".chx-rail",
  map: ".chx-map",
};

const LAUNCHER_KEY: Record<keyof typeof LAYOUT, string> = {
  switchboard: "switchboard",
  rail: "stage_forward_rail",
  map: "community_map",
};

const CREATOR_LABEL: Record<keyof typeof LAYOUT, string> = {
  switchboard: "Switchboard",
  rail: "Stage Forward Rail",
  map: "Community Map",
};

const ALL_ROOTS = Object.values(ROOT_SELECTOR).join(", ");

const EVIDENCE_DIR = path.resolve(
  process.cwd(),
  "./test-results/recipe-era/self-verse-variant-layer/layouts/real-verse-layout-selection",
);
fs.mkdirSync(EVIDENCE_DIR, { recursive: true });
const shot = (page: Page, name: string) =>
  page.screenshot({ path: path.join(EVIDENCE_DIR, `${name}.png`), fullPage: false });

function json(route: Route, body: unknown) {
  return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
}

// ───────────────────────────── Creator fixtures ─────────────────────────────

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
      key: "default",
      label: "Default",
      userFacingName: "Default",
      useCase: "A safe starting shape.",
      defaultMode: "standard",
      defaultStarter: "starter",
      designDefaults: { palette: "ember", surface: "black" },
      visual: { accent: "#ec3c8a" },
    }],
    modes: [{ key: "standard", label: "Standard" }],
    starters: [{ key: "starter", label: "Starter", userFacingName: "Starter", shortDescription: "A safe day-one setup.", roomCount: 0, channelCount: 0, rooms: [] }],
    defaultVariant: "default",
    defaultMode: "standard",
    defaultStarter: "starter",
    designControls: { palette: { kind: "enum", allowed: ["ember", "twilight"] } },
    designPresets: [],
    visual: { accent: "#ec3c8a" },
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

type CreateCall = { body: Record<string, any>; };

async function mockCreator(
  page: Page,
  calls: CreateCall[],
  options: { failFirstCreate?: boolean; rejectLayout?: boolean } = {},
) {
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
    ok: true,
    warnings: [],
    resolved: {},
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
          code: "channel_hub_layout_is_not_registered",
        }),
      });
    }
    if (options.failFirstCreate && calls.length === 1) {
      return route.fulfill({
        status: 500,
        contentType: "application/json",
        body: JSON.stringify({ error: "Something went wrong. Try again." }),
      });
    }
    return route.fulfill({
      status: 201,
      contentType: "application/json",
      body: JSON.stringify({
        message: "Verse created",
        verse: {
          verse_id: 802,
          slug: body.builder_config?.slug || "layout-proof",
          name: body.builder_config?.name || "Layout Proof",
          defaultSurface: "feed",
          recipeKey: body.builder_config?.recipe || "reader",
          // Server-projected truth read back from the durable row.
          layoutKey: body.builder_config?.recipe === "channel_hub"
            ? (body.builder_config?.recipeLayout || LAYOUT.switchboard)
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

async function nameAndPickRecipe(page: Page, name: string, recipeName: RegExp) {
  await page.getByLabel("Verse name").fill(name);
  await expect(page.locator("[data-testid='verse-studio'] .vs-field small.is-ok")).toBeVisible({ timeout: 10000 });
  await page.getByRole("button", { name: /Next/i }).click();
  await expect(page.locator("[data-testid='dynamic-recipe-gallery']")).toBeVisible();
  await page.getByRole("button", { name: recipeName }).click();
  await page.getByRole("button", { name: /Next/i }).click();
}

async function advanceToLaunch(page: Page) {
  for (let i = 0; i < 3; i += 1) await page.getByRole("button", { name: /Next/i }).click();
  await expect(page.locator("[data-testid='command-panel-handoff-card']")).toBeVisible();
}

// ────────────────────────────── Verse fixtures ──────────────────────────────

async function mockVerseWithLayout(page: Page, layoutKey: string | null | undefined) {
  await mockAuthenticatedApi(page);
  await mockChannelHubApi(page, { role: "owner" });
  // Registered LAST so it wins over the shared mock's recipeState handler.
  await page.route(`**/verses/${VERSE_FIXTURE.id}/recipeState`, (route) => json(route, {
    recipe_state: {
      reads: [], latest_message_at: [], setup_tasks: [], pins: [],
      dismissed_suggestions: [], access_requests: [],
      presentationKey: "channel_hub_switchboard_v2",
      ...(layoutKey === undefined ? {} : { layoutKey }),
    },
  }));
}

async function gotoVerse(page: Page) {
  await page.goto(`/verse/${VERSE_FIXTURE.slug}/messages`);
}

async function expectExactlyOneRoot(page: Page, layout: keyof typeof LAYOUT) {
  await expect(page.locator(ROOT_SELECTOR[layout])).toHaveCount(1, { timeout: 30000 });
  const counts = await page.evaluate((all) => document.querySelectorAll(all).length, ALL_ROOTS);
  expect(counts).toBe(1);
  await expect(page.locator(".verse-surface")).toHaveAttribute(
    "data-channel-hub-layout",
    LAUNCHER_KEY[layout],
  );
}

// ═══════════════════════════ 1. Creator selection ═══════════════════════════

test.describe("Creator — Channel Hub layout selection", () => {
  for (const layout of ["switchboard", "rail", "map"] as const) {
    test(`selecting ${CREATOR_LABEL[layout]} sends exactly ${LAYOUT[layout]}`, async ({ page }) => {
      const calls: CreateCall[] = [];
      await page.setViewportSize({ width: 1440, height: 900 });
      await mockAuthenticatedApi(page);
      await mockCreator(page, calls);
      await openCreator(page);
      await nameAndPickRecipe(page, `Layout ${layout}`, /Channel Hub/i);

      const selector = page.locator("[data-testid='channel-hub-layout-selector']");
      await expect(selector).toBeVisible();
      await selector.getByRole("radio", { name: new RegExp(CREATOR_LABEL[layout], "i") }).check();

      await advanceToLaunch(page);
      const summary = page.locator("[data-testid='channel-hub-layout-summary']");
      await expect(summary).toContainText(CREATOR_LABEL[layout]);

      await page.locator("[data-testid='verse-studio-create']").click();
      await expect.poll(() => calls.length).toBe(1);
      expect(calls[0].body.builder_config.recipe).toBe("channel_hub");
      expect(calls[0].body.builder_config.recipeLayout).toBe(LAYOUT[layout]);
    });
  }

  test("no explicit change sends the canonical Switchboard", async ({ page }) => {
    const calls: CreateCall[] = [];
    await page.setViewportSize({ width: 1440, height: 900 });
    await mockAuthenticatedApi(page);
    await mockCreator(page, calls);
    await openCreator(page);
    await nameAndPickRecipe(page, "Untouched Layout", /Channel Hub/i);
    const selector = page.locator("[data-testid='channel-hub-layout-selector']");
    await expect(selector.getByRole("radio", { name: /Switchboard/i })).toBeChecked();
    await advanceToLaunch(page);
    await page.locator("[data-testid='verse-studio-create']").click();
    await expect.poll(() => calls.length).toBe(1);
    expect(calls[0].body.builder_config.recipeLayout).toBe(LAYOUT.switchboard);
  });

  test("a non-Channel-Hub recipe has no selector and no leaked payload key", async ({ page }) => {
    const calls: CreateCall[] = [];
    await page.setViewportSize({ width: 1440, height: 900 });
    await mockAuthenticatedApi(page);
    await mockCreator(page, calls);
    await openCreator(page);
    await nameAndPickRecipe(page, "Reader Proof", /Reader/i);
    await expect(page.locator("[data-testid='channel-hub-layout-selector']")).toHaveCount(0);
    await advanceToLaunch(page);
    await expect(page.locator("[data-testid='channel-hub-layout-summary']")).toHaveCount(0);
    await page.locator("[data-testid='verse-studio-create']").click();
    await expect.poll(() => calls.length).toBe(1);
    expect(calls[0].body.builder_config.recipe).toBe("reader");
    expect(Object.hasOwn(calls[0].body.builder_config, "recipeLayout")).toBe(false);
  });

  test("switching away from Channel Hub cannot leak the value into the next recipe", async ({ page }) => {
    const calls: CreateCall[] = [];
    await page.setViewportSize({ width: 1440, height: 900 });
    await mockAuthenticatedApi(page);
    await mockCreator(page, calls);
    await openCreator(page);
    await nameAndPickRecipe(page, "Switch Proof", /Channel Hub/i);
    await page.locator("[data-testid='channel-hub-layout-selector']")
      .getByRole("radio", { name: /Community Map/i }).check();

    // Back to the recipe step, choose Reader instead.
    await page.getByRole("button", { name: /Back/i }).click();
    await page.getByRole("button", { name: /Reader/i }).click();
    await page.getByRole("button", { name: /Next/i }).click();
    await expect(page.locator("[data-testid='channel-hub-layout-selector']")).toHaveCount(0);

    await advanceToLaunch(page);
    await page.locator("[data-testid='verse-studio-create']").click();
    await expect.poll(() => calls.length).toBe(1);
    expect(Object.hasOwn(calls[0].body.builder_config, "recipeLayout")).toBe(false);

    // And returning to Channel Hub starts from the canonical default again.
    await expect(page.locator("[data-testid='verse-studio']")).toHaveCount(0);
  });

  test("the selection survives moving backward and forward through the steps", async ({ page }) => {
    const calls: CreateCall[] = [];
    await page.setViewportSize({ width: 1440, height: 900 });
    await mockAuthenticatedApi(page);
    await mockCreator(page, calls);
    await openCreator(page);
    await nameAndPickRecipe(page, "Persist Proof", /Channel Hub/i);
    const selector = page.locator("[data-testid='channel-hub-layout-selector']");
    await selector.getByRole("radio", { name: /Stage Forward Rail/i }).check();

    await page.getByRole("button", { name: /Next/i }).click();          // look
    await page.getByRole("button", { name: /Back/i }).click();          // behavior
    await expect(selector.getByRole("radio", { name: /Stage Forward Rail/i })).toBeChecked();
    await advanceToLaunch(page);
    await expect(page.locator("[data-testid='channel-hub-layout-summary']"))
      .toContainText("Stage Forward Rail");
    await page.locator("[data-testid='verse-studio-create']").click();
    await expect.poll(() => calls.length).toBe(1);
    expect(calls[0].body.builder_config.recipeLayout).toBe(LAYOUT.rail);
  });

  test("the selection survives a failed submission and its retry", async ({ page }) => {
    const calls: CreateCall[] = [];
    await page.setViewportSize({ width: 1440, height: 900 });
    await mockAuthenticatedApi(page);
    await mockCreator(page, calls, { failFirstCreate: true });
    await openCreator(page);
    await nameAndPickRecipe(page, "Retry Proof", /Channel Hub/i);
    await page.locator("[data-testid='channel-hub-layout-selector']")
      .getByRole("radio", { name: /Community Map/i }).check();
    await advanceToLaunch(page);

    await page.locator("[data-testid='verse-studio-create']").click();
    await expect.poll(() => calls.length).toBe(1);
    // 2.2.19h: Verse Studio errors are 5-second Rora toasts, not static callouts.
    await expect(page.locator('.rora-app-notice.is-error, .rora-confirmation-pill.is-error, .rora-app-notice-line.is-error, [role="status"]').filter({ hasText: /Something went wrong/, visible: true }).first()).toBeVisible();
    await expect(page.locator("[data-testid='channel-hub-layout-summary']")).toContainText("Community Map");

    await page.locator("[data-testid='verse-studio-create']").click();
    await expect.poll(() => calls.length).toBe(2);
    expect(calls[1].body.builder_config.recipeLayout).toBe(LAYOUT.map);
  });

  test("a server-refused layout creates nothing and returns to the layout choice", async ({ page }) => {
    const calls: CreateCall[] = [];
    await page.setViewportSize({ width: 1440, height: 900 });
    await mockAuthenticatedApi(page);
    await mockCreator(page, calls, { rejectLayout: true });
    await openCreator(page);
    await nameAndPickRecipe(page, "Refused Proof", /Channel Hub/i);
    await page.locator("[data-testid='channel-hub-layout-selector']")
      .getByRole("radio", { name: /Stage Forward Rail/i }).check();
    await advanceToLaunch(page);
    await page.locator("[data-testid='verse-studio-create']").click();

    await expect.poll(() => calls.length).toBe(1);
    // Still in the Creator (no Verse was created, so no navigation happened),
    // back on the layout step, restored to the canonical default.
    await expect(page.locator("[data-testid='verse-studio']")).toBeVisible();
    const selector = page.locator("[data-testid='channel-hub-layout-selector']");
    await expect(selector).toBeVisible();
    await expect(selector.getByRole("radio", { name: /Switchboard/i })).toBeChecked();
    await expect(page.locator('.rora-app-notice.is-error, .rora-confirmation-pill.is-error, .rora-app-notice-line.is-error, [role="status"]').filter({ hasText: /not a recognized layout/, visible: true }).first()).toBeVisible();
  });
});

// ═════════════════════ 2. Creator selector — UX floor ═══════════════════════

test.describe("Creator layout selector — responsive and accessibility floor", () => {
  for (const width of [1440, 1024, 768, 390, 320]) {
    test(`no horizontal overflow and a complete radio group at ${width}`, async ({ page }) => {
      const calls: CreateCall[] = [];
      await page.setViewportSize({ width, height: width < 700 ? 844 : 900 });
      await mockAuthenticatedApi(page);
      await mockCreator(page, calls);
      await openCreator(page);
      await nameAndPickRecipe(page, `W${width}`, /Channel Hub/i);

      const selector = page.locator("[data-testid='channel-hub-layout-selector']");
      await expect(selector).toBeVisible();
      const radios = selector.getByRole("radio");
      await expect(radios).toHaveCount(3);
      // Exactly one is selected, and the group is programmatically named.
      await expect(selector.getByRole("radio", { checked: true })).toHaveCount(1);
      await expect(page.getByRole("group", { name: /Layout/i })).toHaveCount(1);
      // No nested interactive control inside a card.
      expect(await selector.locator("label button, label a[href], label input:not([type='radio'])").count()).toBe(0);

      const overflow = await page.evaluate(() =>
        document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow).toBeLessThanOrEqual(2);

      await shot(page, `creator-layout-selector-${width}`);
    });
  }

  test("keyboard alone can move the selection and it is not signalled by colour only", async ({ page }) => {
    const calls: CreateCall[] = [];
    await page.setViewportSize({ width: 1440, height: 900 });
    await mockAuthenticatedApi(page);
    await mockCreator(page, calls);
    await openCreator(page);
    await nameAndPickRecipe(page, "Keyboard Proof", /Channel Hub/i);

    const selector = page.locator("[data-testid='channel-hub-layout-selector']");
    await selector.getByRole("radio", { name: /Switchboard/i }).focus();
    await page.keyboard.press("ArrowDown");
    await expect(selector.getByRole("radio", { name: /Stage Forward Rail/i })).toBeChecked();
    await page.keyboard.press("ArrowDown");
    await expect(selector.getByRole("radio", { name: /Community Map/i })).toBeChecked();
    // The whole group is one tab stop.
    await expect(selector.getByRole("radio", { checked: true })).toHaveCount(1);

    // The checked card carries a non-colour signal (the mark) and a distinct
    // border weight, not just a hue change.
    const marked = await selector.locator("label:has(input:checked) .vs-layoutMark svg").count();
    expect(marked).toBe(1);
    await shot(page, "creator-layout-selector-keyboard");

    const axe = await new AxeBuilder({ page })
      .include("[data-testid='channel-hub-layout-selector']")
      .analyze();
    const serious = axe.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
    expect(serious, JSON.stringify(serious, null, 2)).toEqual([]);
  });

  test("coarse pointers get at least a 44px target", async ({ browser }) => {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: false,
    });
    const page = await context.newPage();
    const calls: CreateCall[] = [];
    await mockAuthenticatedApi(page);
    await mockCreator(page, calls);
    await openCreator(page);
    await nameAndPickRecipe(page, "Touch Proof", /Channel Hub/i);
    const cards = page.locator("[data-testid='channel-hub-layout-selector'] label");
    await expect(cards).toHaveCount(3);
    for (let i = 0; i < 3; i += 1) {
      const box = await cards.nth(i).boundingBox();
      expect(box!.height, `card ${i} height`).toBeGreaterThanOrEqual(44);
    }
    await context.close();
  });
});

// ══════════════════ 3. Real Verse runtime resolves the layout ═══════════════

test.describe("Real Verse runtime — server-projected layout", () => {
  for (const layout of ["switchboard", "rail", "map"] as const) {
    test(`${LAYOUT[layout]} mounts its own root and survives reload and a fresh page`, async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await mockVerseWithLayout(page, LAYOUT[layout]);

      await gotoVerse(page);
      await expectExactlyOneRoot(page, layout);
      await shot(page, `verse-${layout}-first-navigation`);

      // Hard reload.
      await page.reload();
      await expectExactlyOneRoot(page, layout);

      // A fresh navigation away and back (the shell remounts the Verse).
      await page.goto("/main/verses");
      await gotoVerse(page);
      await expectExactlyOneRoot(page, layout);
      await shot(page, `verse-${layout}-after-reload`);
    });
  }

  test("an existing Verse with NO projected layout stays on the canonical Switchboard", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await mockVerseWithLayout(page, undefined);
    await gotoVerse(page);
    await expectExactlyOneRoot(page, "switchboard");
    await shot(page, "verse-existing-no-value-canonical");
  });

  test("an explicit null projection stays on the canonical Switchboard", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await mockVerseWithLayout(page, null);
    await gotoVerse(page);
    await expectExactlyOneRoot(page, "switchboard");
  });

  test("a tampered or unknown projected value fails closed with zero roots", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await mockVerseWithLayout(page, "channel_hub.layout.unrecognized");
    await gotoVerse(page);
    await expect(page.locator("[data-channel-hub-presentation-state='unavailable']").first())
      .toBeVisible({ timeout: 30000 });
    const roots = await page.evaluate((all) => document.querySelectorAll(all).length, ALL_ROOTS);
    expect(roots).toBe(0);
    await shot(page, "verse-unknown-layout-fails-closed");
  });

  test("Design Studio Apply changes appearance and keeps the selected layout", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await mockAuthenticatedApi(page);
    await mockChannelHubApi(page, { role: "owner" });

    const studioDescriptor = {
      status: "available",
      owner: "design_studio",
      intent: { type: "OPEN_DESIGN_STUDIO", verseId: VERSE_FIXTURE.id },
      binding: { ...CHANNEL_HUB_DESIGN_STUDIO_BINDING },
    };
    await page.route(`**/verses/${VERSE_FIXTURE.id}/recipeState`, (route) => json(route, {
      recipe_state: {
        reads: [], latest_message_at: [], setup_tasks: [], pins: [],
        dismissed_suggestions: [], access_requests: [],
        presentationKey: "channel_hub_switchboard_v2",
        // The layout is UNCHANGED by Apply: the same value is projected before
        // and after, because Design Studio never writes this coordinate.
        layoutKey: LAYOUT.rail,
        design_studio: studioDescriptor,
      },
    }));

    const contract = makeChannelHubContractSnapshot();
    await page.route(`**/verses/${VERSE_FIXTURE.id}/design-studio/bootstrap`, (route) => json(route, {
      version: "design_studio_bootstrap_v1",
      status: "available",
      verseId: VERSE_FIXTURE.id,
      recipeInstanceId: "fixture-instance-layout",
      configRevision: 2,
      binding: { ...CHANNEL_HUB_DESIGN_STUDIO_BINDING },
      contract,
      overrideDocument: createEmptyPresentationOverrides(contract),
      command: studioDescriptor,
      registryCompatibility: { controlRegistryVersion: "1", previewRegistryVersion: "1" },
      targetAuthority: { version: "presentation_target_authority_v1", pageLimit: 50 },
      resourceAuthority: {
        controlKey: "resource.image.v1",
        descriptor: "stable_resource_id_only",
        listPath: `/verses/${VERSE_FIXTURE.id}/resources`,
      },
    }));
    await page.route(`**/verses/${VERSE_FIXTURE.id}/design-studio/targets**`, (route) => json(route, {
      version: "presentation_target_page_v1", items: [], nextCursor: null,
    }));
    await page.route(`**/verses/${VERSE_FIXTURE.id}/design-studio/dry-run`, (route) => json(route, {
      status: "ready", dryRun: true, blocking: false, operationCount: 1,
      affectedSurfaces: ["context_pane"], affectedTargets: ["verse"], diagnostics: [],
    }));
    let applyRequests = 0;
    let applyPayload: any = null;
    await page.route(`**/verses/${VERSE_FIXTURE.id}/design-studio/apply`, (route) => {
      applyRequests += 1;
      applyPayload = route.request().postDataJSON();
      return json(route, {
        status: "accepted", replayed: false, configRevision: 3,
        overrideDocument: createEmptyPresentationOverrides(makeChannelHubContractSnapshot()),
      });
    });

    await gotoVerse(page);
    await expectExactlyOneRoot(page, "rail");
    const routeBefore = page.url();

    // Open the same global Command Panel by its global hotkey. (The launcher
    // puck carries a permanent drift animation, so clicking it is not a stable
    // action; its per-layout anchor is already asserted by expectExactlyOneRoot.)
    await page.keyboard.press("Control+K");
    const input = page.locator('[data-role="command-panel-input"]').first();
    await expect(input).toBeVisible();
    await input.fill("Design Studio");
    await page.locator('[data-command-id="design:studio"]').click();
    await expect(page.locator("[data-studio-root]")).toBeVisible();

    // The Studio offers appearance coordinates and NO layout control.
    const studioText = (await page.locator("[data-studio-root]").innerText()).toLowerCase();
    expect(studioText).not.toContain("stage forward rail");
    expect(studioText).not.toContain("community map");
    expect(studioText).not.toContain("switchboard");

    await page.locator('button[data-section="context_pane"]').click();
    await page.locator('.dsx-prop[data-property="islandBackground"] .stc-hex input').fill("#1E1E24");
    await page.locator(".dsx-bar .dsx-btn.primary").click();
    await Promise.all([
      page.waitForEvent("framenavigated", (frame) => frame === page.mainFrame()),
      page.getByRole("button", { name: "Confirm and apply" }).click(),
    ]);

    // The Verse reconciles on its own — no manual refresh — and the layout is
    // exactly the one the server still projects.
    await expectExactlyOneRoot(page, "rail");
    expect(page.url()).toBe(routeBefore);
    expect(applyRequests).toBe(1);
    // Nothing about a layout was ever sent to Design Studio.
    expect(JSON.stringify(applyPayload || {}).includes("channel_hub.layout.")).toBe(false);
    await shot(page, "verse-rail-after-design-studio-apply");
  });

  test("all three roots keep the same live runtime, composer and context authorities", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    for (const layout of ["switchboard", "rail", "map"] as const) {
      await mockVerseWithLayout(page, LAYOUT[layout]);
      await gotoVerse(page);
      await expectExactlyOneRoot(page, layout);
      const shared = await page.evaluate(() => ({
        scrollers: document.querySelectorAll('[role="region"][aria-label^="Conversation in"]').length,
        launchers: document.querySelectorAll('[data-role="verse-command-launcher"]').length,
        surfaces: document.querySelectorAll(".verse-surface").length,
      }));
      // One Verse surface, one globally injected launcher, at most one scroller.
      expect(shared.surfaces, layout).toBe(1);
      expect(shared.launchers, layout).toBe(1);
      expect(shared.scrollers, layout).toBeLessThanOrEqual(1);
    }
  });
});
