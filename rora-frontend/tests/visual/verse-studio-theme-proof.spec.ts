// PHASE 5B.1 — Theme realignment screenshot proof.
// Walks the certified Phase 5B flow and captures each surface required by the
// realignment spec so the premium-dark / single-accent / no-gradient result is
// provable. Logic is untouched; this only drives the UI and screenshots it.
import { expect, Page, test } from "@playwright/test";
import { mockAuthenticatedApi, waitForAppReady } from "./helpers";

const PROOF_DIR = "../docs/reports/platform-reconstruction";

const SUPPORT = {
  promptEngine: { key: "promptEngine", label: "Prompt Engine", description: "A small prompt members answer.", category: "core" },
  ambientMood: { key: "ambientMood", label: "Ambient Mood", description: "A felt room mood.", category: "core" },
  presenceTraces: { key: "presenceTraces", label: "Presence & Traces", description: "Light presence signals.", category: "core" },
  dropsPins: { key: "dropsPins", label: "Drops & Pins", description: "Pinned room focus.", category: "core" },
  cadence: { key: "cadence", label: "Cadence", description: "Recurring ritual rhythm.", category: "core" },
  scheduler: { key: "scheduler", label: "Scheduler", description: "Ritual windows.", category: "core" },
  archive: { key: "archive", label: "Archive", description: "Closed ritual memory.", category: "core" },
  streaks: { key: "streaks", label: "Streaks", description: "Soft participation chips.", category: "engagement" },
  featuredResponses: { key: "featuredResponses", label: "Featured Responses", description: "Highlighted answers.", category: "engagement" },
  roomsChannels: { key: "roomsChannels", label: "Rooms & Channels", description: "Named spaces and topics.", category: "structure" },
  memberDirectory: { key: "memberDirectory", label: "Members", description: "Member directory.", category: "community" },
  moderation: { key: "moderation", label: "Moderation", description: "Reports and review.", category: "safety" },
  analytics: { key: "analytics", label: "Analytics", description: "Owner activity signals.", category: "insight" },
  designControls: { key: "designControls", label: "Design Controls", description: "Safe design controls.", category: "design" },
  commandPanelSetup: { key: "commandPanelSetup", label: "Command Panel Setup", description: "Owner setup checklist.", category: "owner" },
};

const DESIGN_CONTROLS = {
  palette: { kind: "enum", allowed: ["ember", "twilight", "graphite"] },
  surface: { kind: "enum", allowed: ["black", "soft"] },
  density: { kind: "enum", allowed: ["comfortable", "compact"] },
  typography: { kind: "enum", allowed: ["system", "editorial"] },
};

function support(keys: string[]) {
  return keys.map((key) => SUPPORT[key as keyof typeof SUPPORT]).filter(Boolean);
}

function recipe(overrides: Record<string, unknown>) {
  const key = String(overrides.key);
  return {
    key,
    label: key,
    userFacingName: key.replace(/_/g, " ").replace(/\b\w/g, (m) => m.toUpperCase()),
    shortDescription: "A catalog-backed place.",
    productPromise: "Members understand what to do on day one.",
    coreBehaviors: ["Members enter", "Members respond", "Members return"],
    bestFor: "Focused groups.",
    notFor: "Unclear communities.",
    defaultSurfaceKey: "feed",
    navigationModel: "single-room",
    shellKind: "lounge",
    structureType: "single_room",
    capabilities: ["promptEngine", "designControls", "commandPanelSetup"],
    supportSystems: support(["promptEngine", "designControls", "commandPanelSetup"]),
    variants: [
      {
        key: "default",
        label: "Default",
        userFacingName: "Default",
        useCase: "A safe starting shape.",
        bestFor: "Testing fallback rendering.",
        defaultMode: "standard",
        defaultStarter: "starter",
        designDefaults: { palette: "ember", surface: "black", density: "comfortable" },
        visual: { accent: "#ec3c8a", swatch: { primary: "#ec3c8a", surface: "#050507", rail: "#111" } },
      },
    ],
    modes: [{ key: "standard", label: "Standard" }],
    starters: [
      { key: "starter", label: "Starter", userFacingName: "Starter", shortDescription: "A safe day-one setup.", roomCount: 0, channelCount: 0, rooms: [] },
    ],
    designControls: DESIGN_CONTROLS,
    designPresets: [
      {
        key: "calm",
        label: "Calm",
        description: "Quiet launch look.",
        bestFor: "Low-pressure places.",
        designProfile: { palette: "ember", surface: "black", density: "comfortable" },
        previewTokens: { accent: "#ec3c8a", bgBase: "#050507", bgRail: "#0d0d12" },
      },
    ],
    visual: { accent: "#ec3c8a", swatch: { primary: "#ec3c8a", surface: "#050507", rail: "#111" } },
    ...overrides,
  };
}

function catalogFixture() {
  const hearth = recipe({
    key: "hearth",
    userFacingName: "Hearth",
    shortDescription: "A warm room with mood, prompt, and presence.",
    productPromise: "A single inhabited room with mood and traces.",
    capabilities: ["promptEngine", "ambientMood", "presenceTraces", "dropsPins", "moderation", "analytics", "designControls", "commandPanelSetup"],
    supportSystems: support(["promptEngine", "ambientMood", "presenceTraces", "dropsPins", "moderation", "analytics", "designControls", "commandPanelSetup"]),
    visual: { accent: "#e8a24a", swatch: { primary: "#e8a24a", surface: "#000", rail: "#0c0d11" } },
    variants: [
      { key: "cozy", label: "Cozy", userFacingName: "Cozy", useCase: "Warm always-on room.", bestFor: "Small groups.", defaultMode: "intimate", defaultStarter: "cozy_hearth", designDefaults: { palette: "ember", surface: "black" }, visual: { accent: "#e8a24a" } },
    ],
    modes: [{ key: "intimate", label: "Intimate" }],
    starters: [{ key: "cozy_hearth", label: "Cozy Hearth", userFacingName: "Cozy Hearth", shortDescription: "Mood, prompt, and first trace.", roomCount: 0, channelCount: 0, rooms: [] }],
    defaultVariant: "cozy",
    defaultMode: "intimate",
    defaultStarter: "cozy_hearth",
  });

  const openHours = recipe({
    key: "open_hours",
    userFacingName: "Open Hours",
    shortDescription: "A scheduled ritual room.",
    productPromise: "A live ritual with cadence, responses, archive, and streaks.",
    capabilities: ["promptEngine", "cadence", "scheduler", "archive", "streaks", "featuredResponses", "moderation", "analytics", "designControls", "commandPanelSetup"],
    supportSystems: support(["promptEngine", "cadence", "scheduler", "archive", "streaks", "featuredResponses", "moderation", "analytics", "designControls", "commandPanelSetup"]),
    visual: { accent: "#9aa6f5", swatch: { primary: "#9aa6f5", surface: "#080911", rail: "#0e1019" } },
    variants: [
      { key: "daily_ritual", label: "Daily Ritual", userFacingName: "Daily Ritual", useCase: "Daily check-in rhythm.", bestFor: "Daily rituals.", defaultMode: "club", defaultStarter: "daily_room", designDefaults: { palette: "twilight", surface: "black" }, visual: { accent: "#9aa6f5" } },
    ],
    modes: [{ key: "club", label: "Club" }, { key: "broadcast", label: "Broadcast" }],
    starters: [{ key: "daily_room", label: "Daily Room", userFacingName: "Daily Room", shortDescription: "First live ritual.", roomCount: 0, channelCount: 0, rooms: [] }],
    defaultVariant: "daily_ritual",
    defaultMode: "club",
    defaultStarter: "daily_room",
  });

  const future = recipe({
    key: "future_glow_room",
    userFacingName: "Future Glow Room",
    shortDescription: "A future recipe with only generic capability metadata.",
    productPromise: "A prompt-led ritual preview generated from capabilities.",
    capabilities: ["promptEngine", "cadence", "commandPanelSetup"],
    supportSystems: support(["promptEngine", "cadence", "commandPanelSetup"]),
  });

  return {
    catalog: {
      version: "test",
      archetypes: [
        { key: "hybrid_club", userFacingName: "Mixed Club", defaults: { styleProfile: "social_dark", surface: "feed" }, recipes: [hearth, openHours, future] },
      ],
      designOptions: {
        palettes: [
          { key: "ember", label: "Ember", accent: "#e8a24a" },
          { key: "twilight", label: "Twilight", accent: "#9aa6f5" },
          { key: "graphite", label: "Graphite", accent: "#aab0bd" },
        ],
        surfaces: [{ key: "black", label: "Black" }, { key: "soft", label: "Soft" }],
        densities: [{ key: "comfortable", label: "Comfortable" }, { key: "compact", label: "Compact" }],
        typography: [{ key: "system", label: "System" }, { key: "editorial", label: "Editorial" }],
      },
      capabilityVocabulary: SUPPORT,
    },
  };
}

function previewFixture(body: Record<string, any>) {
  const config = body.builder_config || {};
  const selected = String(config.recipe || "hearth");
  return {
    ok: true,
    warnings: [],
    resolved: { archetype: config.archetype, recipe: selected, variant: config.variant, mode: config.mode, starter: config.recipeStarter },
    summary: {
      recipe: selected,
      structureType: "single_room",
      softPresence: true,
      roomCount: 0,
      channelCount: 0,
      defaultSurface: "feed",
      navigationModel: "single-room",
      firstRunTasks: [{ key: "setup", label: "Finish setup" }, { key: "invite", label: "Invite first members" }],
    },
    progressBuild: {
      generated: {
        name: config.name,
        slug: config.slug,
        defaultSurface: "feed",
        roomCount: 0,
        channelCount: 0,
        firstRunTasks: [{ key: "setup", label: "Finish setup" }, { key: "invite", label: "Invite first members" }],
      },
      visual: { designTokens: { accent: selected === "open_hours" ? "#9aa6f5" : "#e8a24a" } },
      userExplanation: {
        launchState: "Launches as one shared room with the selected member loop and owner setup tasks.",
        memberExperience: "Members know where to begin on day one.",
        ownerExperience: "Owner continues setup in Command Panel.",
      },
    },
  };
}

async function mockApi(page: Page) {
  await page.route("**/rora/main/verses/hub", (route) => route.fulfill({
    status: 200, contentType: "application/json",
    body: JSON.stringify({ joined: [], recommended: [], directory: [], buckets: { likelyNext: [], friendRelevant: [], trending: [] }, hiddenRecommendations: [], settingsContext: { defaultVerse: "", pinnedVerses: [], favouriteVerses: [] } }),
  }));
  await page.route("**/rora/main/verses/likes", (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ likes: [] }) }));
  await page.route("**/verses/mine**", (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ owned: [] }) }));
  await page.route("**/verses/builder/catalog", (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(catalogFixture()) }));
  await page.route("**/verses/builder/compile-preview", (route) => {
    const body = route.request().postDataJSON() as Record<string, any>;
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(previewFixture(body)) });
  });
  await page.route("**/verses/resolve/**", (route) => route.fulfill({ status: 404, contentType: "application/json", body: JSON.stringify({ error: "not found" }) }));
}

async function openStudio(page: Page) {
  await page.goto("/app");
  await waitForAppReady(page, ".main-shell-root");
  await page.getByRole("button", { name: "Verse Hub" }).click();
  await page.getByRole("button", { name: "Create a Verse" }).first().click();
  await expect(page.locator("[data-testid='verse-studio']")).toBeVisible({ timeout: 20000 });
  await page.getByLabel("Verse name").fill("Ember House");
  await expect(page.locator("[data-testid='verse-studio'] .vs-field small.is-ok")).toBeVisible({ timeout: 5000 });
}

test.describe("Verse Studio 5B.1 theme proof", () => {
  test("captures premium-dark surfaces across desktop flow", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await mockAuthenticatedApi(page);
    await mockApi(page);
    await openStudio(page);

    const studio = page.locator("[data-testid='verse-studio']");
    const preview = page.locator("[data-testid='live-preview-panel']");

    // Step 2 — recipe gallery, Hearth selected.
    await page.getByRole("button", { name: /Next/i }).click();
    await expect(page.locator("[data-testid='dynamic-recipe-gallery']")).toBeVisible();
    await page.locator(".vs-recipeCard[data-recipe-key='hearth']").click();
    await page.screenshot({ path: `${PROOF_DIR}/verse-studio-hearth-selected.png`, fullPage: true });

    // Live preview — member then owner view.
    await preview.getByRole("button", { name: "Preview member view" }).click();
    await page.screenshot({ path: `${PROOF_DIR}/verse-studio-preview-member.png`, fullPage: true });
    await preview.getByRole("button", { name: "Preview owner view" }).click();
    await expect(preview).toContainText("Owner actions");
    await page.screenshot({ path: `${PROOF_DIR}/verse-studio-preview-owner.png`, fullPage: true });

    // Step 3 — behavior.
    await page.getByRole("button", { name: /Next/i }).click();
    await expect(studio).toContainText("Set the room's energy");

    // Step 4 — look & feel.
    await page.getByRole("button", { name: /Next/i }).click();
    await expect(studio).toContainText("Safe design controls");
    const hearthPreviewBody = preview.locator(".vs-deviceBody").first();
    await expect.poll(async () => hearthPreviewBody.evaluate((node) => node.scrollHeight > node.clientHeight)).toBe(true);
    await expect.poll(async () => hearthPreviewBody.evaluate((node) => {
      node.scrollTop = node.scrollHeight;
      return Math.ceil(node.scrollTop + node.clientHeight) >= node.scrollHeight;
    })).toBe(true);
    await hearthPreviewBody.evaluate((node) => { node.scrollTop = 0; });
    await page.screenshot({ path: `${PROOF_DIR}/verse-studio-look-and-feel.png`, fullPage: true });

    // Step 5 — access & safety / support systems.
    await page.getByRole("button", { name: /Next/i }).click();
    await expect(page.locator("[data-testid='support-systems-panel']")).toBeVisible();
    await page.screenshot({ path: `${PROOF_DIR}/verse-studio-support-systems.png`, fullPage: true });

    // Step 6 — launch review.
    await page.getByRole("button", { name: /Next/i }).click();
    await expect(page.locator("[data-testid='command-panel-handoff-card']")).toBeVisible();
    await page.screenshot({ path: `${PROOF_DIR}/verse-studio-launch-review.png`, fullPage: true });
  });

  test("captures mobile recipe selection", async ({ page }) => {
    // Open + advance at desktop width where "Create a Verse" is reliably
    // clickable, then resize to 620px. 620 stays above the main-shell phone
    // breakpoint (<=599.98px) so the verses section never swaps to the mobile hub
    // and the studio instance is not remounted (step persists at 2) — yet 620 is
    // <=980px, so the studio's mobile CSS layout (mobile step bar, single column,
    // fixed footer) applies. No remount boundary is crossed → deterministic.
    await page.setViewportSize({ width: 1180, height: 820 });
    await mockAuthenticatedApi(page);
    await mockApi(page);
    await openStudio(page);

    const studio = page.locator("[data-testid='verse-studio']");
    await page.getByRole("button", { name: /Next/i }).click();
    await expect(page.locator("[data-testid='dynamic-recipe-gallery']")).toBeVisible();

    await page.setViewportSize({ width: 620, height: 880 });
    await expect(studio.locator(".vs-mobileStep")).toBeVisible();
    await expect(studio.locator(".vs-mobileStep")).toContainText("Choose the kind");
    // Viewport (not fullPage) — the studio is a fixed portal overlay.
    await page.screenshot({ path: `${PROOF_DIR}/verse-studio-mobile-recipe-selection.png` });
  });
});
