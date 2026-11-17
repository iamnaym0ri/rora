import { expect, Page, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { mockAuthenticatedApi, waitForAppReady } from "./helpers";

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
      {
        key: "starter",
        label: "Starter",
        userFacingName: "Starter",
        shortDescription: "A safe day-one setup.",
        roomCount: 0,
        channelCount: 0,
        rooms: [],
      },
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
  const reader = recipe({
    key: "reader",
    userFacingName: "Reader",
    shortDescription: "A focused home for publishing and long-form work.",
    productPromise: "Readers can enter an intentional body of work and keep reading.",
    capabilities: ["promptEngine", "archive", "moderation", "analytics", "designControls", "commandPanelSetup"],
    supportSystems: support(["promptEngine", "archive", "moderation", "analytics", "designControls", "commandPanelSetup"]),
    visual: { accent: "#c2a35e", swatch: { primary: "#c2a35e", surface: "#000", rail: "#0c0d11" } },
    variants: [
      { key: "publication", label: "Publication", userFacingName: "Publication", useCase: "Long-form publishing.", bestFor: "Writers and editorial teams.", defaultMode: "standard", defaultStarter: "publication", designDefaults: { palette: "ember", surface: "black" }, visual: { accent: "#c2a35e" } },
    ],
    modes: [{ key: "standard", label: "Standard" }],
    starters: [{ key: "publication", label: "Publication", userFacingName: "Publication", shortDescription: "A first reading collection.", roomCount: 0, channelCount: 0, rooms: [] }],
    defaultVariant: "publication",
    defaultMode: "standard",
    defaultStarter: "publication",
  });

  const showcaseWall = recipe({
    key: "showcase_wall",
    userFacingName: "Showcase Wall",
    shortDescription: "A visual home for work and portfolios.",
    productPromise: "Visitors can scan, open, and understand a coherent body of work.",
    capabilities: ["archive", "featuredResponses", "moderation", "analytics", "designControls", "commandPanelSetup"],
    supportSystems: support(["archive", "featuredResponses", "moderation", "analytics", "designControls", "commandPanelSetup"]),
    visual: { accent: "#9aa6f5", swatch: { primary: "#9aa6f5", surface: "#080911", rail: "#0e1019" } },
    variants: [
      { key: "portfolio", label: "Portfolio", userFacingName: "Portfolio", useCase: "Visual work presentation.", bestFor: "Artists and makers.", defaultMode: "standard", defaultStarter: "portfolio", designDefaults: { palette: "twilight", surface: "black" }, visual: { accent: "#9aa6f5" } },
    ],
    modes: [{ key: "standard", label: "Standard" }],
    starters: [{ key: "portfolio", label: "Portfolio", userFacingName: "Portfolio", shortDescription: "A first visual collection.", roomCount: 0, channelCount: 0, rooms: [] }],
    defaultVariant: "portfolio",
    defaultMode: "standard",
    defaultStarter: "portfolio",
  });

  const channelHub = recipe({
    key: "channel_hub",
    userFacingName: "Room Network",
    shortDescription: "Rooms and channels for ongoing conversation.",
    productPromise: "A room network with announcements and member tools.",
    navigationModel: "rooms",
    shellKind: "rails",
    structureType: "multi_region",
    capabilities: ["roomsChannels", "memberDirectory", "moderation", "analytics", "designControls", "commandPanelSetup"],
    supportSystems: support(["roomsChannels", "memberDirectory", "moderation", "analytics", "designControls", "commandPanelSetup"]),
    visual: { accent: "#3dd1b3", swatch: { primary: "#3dd1b3", surface: "#0c0d11", rail: "#13141a" } },
    variants: [
      { key: "public_community", label: "Public Community", userFacingName: "Public Community", useCase: "Multi-topic public community.", bestFor: "Active communities.", defaultMode: "standard", defaultStarter: "community", designDefaults: { palette: "graphite", surface: "black" }, visual: { accent: "#3dd1b3" } },
    ],
    modes: [{ key: "standard", label: "Standard" }],
    starters: [
      {
        key: "community",
        label: "Community",
        userFacingName: "Community",
        shortDescription: "Welcome and community spaces.",
        roomCount: 2,
        channelCount: 4,
        rooms: [
          { slug: "welcome", name: "Welcome", channels: [{ name: "start-here" }, { name: "rules" }] },
          { slug: "community", name: "Community", channels: [{ name: "general" }, { name: "drops" }] },
        ],
      },
    ],
    defaultVariant: "public_community",
    defaultMode: "standard",
    defaultStarter: "community",
  });

  return {
    catalog: {
      version: "test",
      archetypes: [
        { key: "editorial_journal", userFacingName: "Editorial Journal", defaults: { styleProfile: "editorial", surface: "feed" }, recipes: [reader] },
        { key: "gallery_showcase", userFacingName: "Gallery Showcase", defaults: { styleProfile: "gallery", surface: "feed" }, recipes: [showcaseWall] },
        { key: "chat_community", userFacingName: "Chat Community", defaults: { styleProfile: "dense_command", surface: "feed" }, recipes: [channelHub] },
      ],
      designOptions: {
        palettes: [
          { key: "ember", label: "Ember", accent: "#e8a24a" },
          { key: "twilight", label: "Twilight", accent: "#9aa6f5" },
          { key: "graphite", label: "Graphite", accent: "#aab0bd" },
        ],
        surfaces: [
          { key: "black", label: "Black" },
          { key: "soft", label: "Soft" },
        ],
        densities: [
          { key: "comfortable", label: "Comfortable" },
          { key: "compact", label: "Compact" },
        ],
        typography: [
          { key: "system", label: "System" },
          { key: "editorial", label: "Editorial" },
        ],
      },
      capabilityVocabulary: SUPPORT,
    },
  };
}

function previewFixture(body: Record<string, any>) {
  const config = body.builder_config || {};
  const selected = String(config.recipe || "reader");
  const single = selected !== "channel_hub";
  const channelCount = single ? 0 : 4;
  const roomCount = single ? 0 : 2;
  return {
    ok: true,
    warnings: [],
    resolved: {
      archetype: config.archetype,
      recipe: selected,
      variant: config.variant,
      mode: config.mode,
      starter: config.recipeStarter,
    },
    summary: {
      recipe: selected,
      structureType: single ? "single_room" : "multi_region",
      softPresence: single,
      roomCount,
      channelCount,
      defaultSurface: "feed",
      navigationModel: single ? "single-room" : "rooms",
      firstRunTasks: [
        { key: "setup", label: "Finish setup" },
        { key: "invite", label: "Invite first members" },
      ],
    },
    progressBuild: {
      generated: {
        name: config.name,
        slug: config.slug,
        defaultSurface: "feed",
        roomCount,
        channelCount,
        firstRunTasks: [
          { key: "setup", label: "Finish setup" },
          { key: "invite", label: "Invite first members" },
        ],
      },
      visual: {
        designTokens: { accent: selected === "showcase_wall" ? "#9aa6f5" : selected === "channel_hub" ? "#3dd1b3" : "#c2a35e" },
      },
      userExplanation: {
        launchState: single
          ? "Launches as one shared room with the selected member loop and owner setup tasks."
          : "Launches with rooms, channels, access checks, and owner setup tasks.",
        memberExperience: selected === "showcase_wall" ? "Visitors can scan and open a coherent body of work." : "Members know where to begin on day one.",
        ownerExperience: "Owner continues setup in Command Panel.",
      },
    },
  };
}

async function mockVerseStudioApi(
  page: Page,
  createBodies: Array<Record<string, any>> = [],
  options: { retireOnCreate?: boolean } = {},
) {
  await page.route("**/rora/main/verses/hub", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        joined: [],
        recommended: [],
        directory: [],
        buckets: { likelyNext: [], friendRelevant: [], trending: [] },
        hiddenRecommendations: [],
        settingsContext: { defaultVerse: "", pinnedVerses: [], favouriteVerses: [] },
      }),
    });
  });
  await page.route("**/rora/main/verses/likes", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ likes: [] }) });
  });
  await page.route("**/verses/mine**", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ owned: [] }) });
  });
  await page.route("**/verses/builder/catalog", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(catalogFixture()) });
  });
  await page.route("**/verses/builder/compile-preview", async (route) => {
    const body = route.request().postDataJSON() as Record<string, any>;
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(previewFixture(body)) });
  });
  await page.route("**/verses/create", async (route) => {
    const body = route.request().postDataJSON() as Record<string, any>;
    createBodies.push(body);
    if (options.retireOnCreate) {
      return route.fulfill({
        status: 409,
        contentType: "application/json",
        body: JSON.stringify({
          code: "recipe_creation_retired",
          message: "This recipe is no longer available for new Verses.",
        }),
      });
    }
    await route.fulfill({
      status: 201,
      contentType: "application/json",
      body: JSON.stringify({
        message: "Verse created",
        verse: {
          verse_id: 802,
          slug: body.builder_config?.slug || "studio-proof",
          name: body.builder_config?.name || "Studio Proof",
          defaultSurface: "feed",
          navigationModel: "single-room",
          recipeKey: body.builder_config?.recipe || "reader",
        },
        recipe_instance: { id: "recipe-instance-test" },
        subAcc: { id: 9001 },
      }),
    });
  });
  await page.route("**/verses/resolve/**", async (route) => {
    await route.fulfill({ status: 404, contentType: "application/json", body: JSON.stringify({ error: "not found" }) });
  });
}

async function openVerseStudio(page: Page) {
  await page.goto("/main/verses");
  await waitForAppReady(page, ".main-shell-root");
  await page.getByRole("button", { name: "Verse Hub" }).click();
  await page.getByRole("button", { name: "Create a Verse" }).first().click();
  await expect(page.locator("[data-testid='verse-studio']")).toBeVisible({ timeout: 20000 });
}

test.describe("Verse Studio phase 5B", () => {
  test("renders the exact active recipe set and a clean launch handoff", async ({ page }, testInfo) => {
    const createBodies: Array<Record<string, any>> = [];
    await page.setViewportSize({ width: 1440, height: 900 });
    await mockAuthenticatedApi(page);
    await mockVerseStudioApi(page, createBodies);

    await openVerseStudio(page);
    await page.getByLabel("Verse name").fill("Studio Proof");
    await expect(page.locator("[data-testid='verse-studio'] .vs-field small.is-ok")).toBeVisible({ timeout: 5000 });
    await expect(page.locator("[data-testid='live-preview-panel']")).toContainText("Verse preview");
    await expect(page.locator("[data-testid='live-preview-panel']")).toContainText("Studio Proof");
    await expect(page.locator(".vs-root")).toHaveAttribute("data-recipe-key", "none");
    await page.getByRole("button", { name: /Next/i }).click();

    const studio = page.locator("[data-testid='verse-studio']");
    await expect(page.locator("[data-testid='dynamic-recipe-gallery']")).toBeVisible();
    await expect(studio).toContainText("Reader");
    await expect(studio).toContainText("Showcase Wall");
    await expect(studio).toContainText("Channel Hub");
    await expect(studio).not.toContainText("Hearth");
    await expect(studio).not.toContainText("Open Hours");
    await expect(studio).toContainText("Members");
    await expect(studio).toContainText("Owner");
    await expect(studio).toContainText("Prompt Engine");

    let text = (await studio.innerText()).toLowerCase();
    expect(text).not.toContain("aesthetic_club");
    expect(text).not.toContain("template_key");
    expect(text).not.toContain("archetype");
    expect(text).not.toContain("default surface");
    expect(text).not.toContain("0 rooms");
    expect(text).not.toContain("0 channels");

    await page.screenshot({ path: testInfo.outputPath("verse-studio-desktop-gallery.png"), fullPage: true });

    await page.getByRole("button", { name: /Showcase Wall/i }).click();
    await expect(page.locator(".vs-root")).toHaveAttribute("data-recipe-key", "showcase_wall");
    await expect.poll(async () => page.locator(".vs-root").evaluate((node) => getComputedStyle(node).getPropertyValue("--vs-accent").trim())).toBe("#9aa6f5");
    await expect(page.locator("[data-testid='live-preview-panel']")).toContainText("Visitors can scan");
    await page.screenshot({ path: testInfo.outputPath("verse-studio-showcase-wall-preview.png"), fullPage: true });

    await page.getByRole("button", { name: /Next/i }).click();
    await expect(studio).toContainText("Set the member loop");
    await page.getByRole("button", { name: /Next/i }).click();
    await expect(studio).toContainText("Safe design controls");
    const previewDevice = page.locator("[data-testid='live-preview-panel'] .vs-device").first();
    await expect(previewDevice).toHaveAttribute("data-palette", "twilight");
    await expect.poll(async () => previewDevice.evaluate((node) => getComputedStyle(node).getPropertyValue("--vs-preview-accent").trim())).toBe("#8fdcff");
    await expect.poll(async () => previewDevice.evaluate((node) => getComputedStyle(node).borderColor)).not.toContain("143, 220, 255");
    await page.getByRole("button", { name: "Palette Graphite" }).click();
    await studio.locator(".vs-designControl").filter({ hasText: "Surface" }).getByRole("button", { name: "Soft", exact: true }).click();
    await studio.locator(".vs-designControl").filter({ hasText: "Typography" }).getByRole("button", { name: "System", exact: true }).click();
    await expect(previewDevice).toHaveAttribute("data-palette", "graphite");
    await expect(previewDevice).toHaveAttribute("data-surface", "soft");
    await expect(previewDevice).toHaveAttribute("data-typography", "system");
    await expect.poll(async () => previewDevice.evaluate((node) => getComputedStyle(node).getPropertyValue("--vs-preview-accent").trim())).toBe("#050505");
    await expect.poll(async () => previewDevice.evaluate((node) => getComputedStyle(node).backgroundColor)).toBe("rgb(243, 248, 251)");
    await expect.poll(async () => previewDevice.locator(".vs-deviceBody").evaluate((node) => getComputedStyle(node).overflowY)).toBe("scroll");
    await expect.poll(async () => page.locator(".vs-workPane").evaluate((node) => {
      node.scrollTop = node.scrollHeight;
      return Math.ceil(node.scrollTop + node.clientHeight) >= node.scrollHeight;
    })).toBe(true);
    await expect.poll(async () => previewDevice.locator(".vs-deviceBody").evaluate((node) => {
      node.scrollTop = node.scrollHeight;
      return Math.ceil(node.scrollTop + node.clientHeight) >= node.scrollHeight;
    })).toBe(true);
    await page.getByRole("button", { name: /Next/i }).click();
    await expect(page.locator("[data-testid='support-systems-panel']")).toBeVisible();
    await expect(studio).toContainText("Required Rora systems");
    await page.getByRole("button", { name: /Next/i }).click();
    await expect(page.locator("[data-testid='command-panel-handoff-card']")).toContainText("Command Panel Setup");

    text = (await studio.innerText()).toLowerCase();
    expect(text).not.toContain("template_key");
    expect(text).not.toContain("aesthetic_club");
    expect(text).not.toContain("default surface");
    expect(text).not.toContain("0 rooms");
    expect(text).not.toContain("0 channels");

    await page.locator("[data-testid='verse-studio-create']").click();
    await expect.poll(() => createBodies.length).toBe(1);
    expect(createBodies[0].template_key).toBe("aesthetic_club");
    expect(createBodies[0].builder_config.recipe).toBe("showcase_wall");
    expect(createBodies[0].builder_config.defaultSurface).toBe("feed");
  });

  test("keeps live preview reachable through the mobile drawer", async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 1180, height: 820 });
    await mockAuthenticatedApi(page);
    await mockVerseStudioApi(page);

    await openVerseStudio(page);
    await page.getByLabel("Verse name").fill("Mobile Proof");
    await expect(page.locator("[data-testid='verse-studio'] .vs-field small.is-ok")).toBeVisible({ timeout: 5000 });
    await page.getByRole("button", { name: /Next/i }).click();

    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.getByRole("button", { name: "Preview", exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Preview", exact: true }).click();
    await expect(page.locator(".vs-mobileDrawer")).toBeVisible();
    await expect(page.locator(".vs-mobileDrawer [data-testid='live-preview-panel']")).toContainText("Live Preview");
    await expect(page.locator(".vs-mobileDrawer [data-testid='live-preview-panel']")).toContainText("Verse preview");
    await page.screenshot({ path: testInfo.outputPath("verse-studio-mobile-preview-drawer.png"), fullPage: true });
  });

  const creationViewports = [
    { name: "desktop-1440", width: 1440, height: 900 },
    { name: "tablet-1024", width: 1024, height: 820 },
    { name: "tablet-768", width: 768, height: 1024 },
    { name: "phone-390", width: 390, height: 844 },
    { name: "phone-320", width: 320, height: 690 },
    { name: "zoom-200", width: 720, height: 900, zoom: 2 },
  ];

  for (const viewport of creationViewports) {
    test(`shows only the three active recipes at ${viewport.name}`, async ({ page }) => {
      await page.setViewportSize(viewport.zoom
        ? { width: 1180, height: 820 }
        : { width: viewport.width, height: viewport.height });
      await mockAuthenticatedApi(page);
      await mockVerseStudioApi(page);
      if (viewport.width < 600) {
        await page.goto("/main/verses");
        await waitForAppReady(page, ".main-verses-section.is-phone-verses");
        await page.getByRole("tab", { name: "Create" }).click();
        await expect(page.locator("[data-testid='verse-studio']")).toBeVisible({ timeout: 20000 });
      } else {
        await openVerseStudio(page);
      }
      await page.getByLabel("Verse name").fill(`Active Set ${viewport.name}`);
      await expect(page.locator("[data-testid='verse-studio'] .vs-field small.is-ok")).toBeVisible({ timeout: 5000 });
      await page.getByRole("button", { name: /Next/i }).click();
      if (viewport.zoom) {
        await page.setViewportSize({ width: viewport.width, height: viewport.height });
        await page.locator("html").evaluate((node, zoom) => { node.style.zoom = String(zoom); }, viewport.zoom);
      }

      const gallery = page.locator("[data-testid='dynamic-recipe-gallery']");
      await expect(gallery.locator(".vs-recipeCard")).toHaveCount(3);
      await expect(gallery).toContainText("Channel Hub");
      await expect(gallery).toContainText("Reader");
      await expect(gallery).toContainText("Showcase Wall");
      for (const retiredName of ["Discovery Loop", "Collection Atlas", "Hearth", "Open Hours"]) {
        await expect(gallery).not.toContainText(retiredName);
      }

      const serious = (await new AxeBuilder({ page }).include("[data-testid='verse-studio']").analyze())
        .violations
        .filter((violation) => violation.impact === "serious" || violation.impact === "critical");
      expect(serious.flatMap((violation) => violation.nodes.map((node) =>
        `${violation.id}:${violation.impact}:${node.target.join(" ")}:${node.failureSummary}`))).toEqual([]);
    });
  }

  test("stale typed retirement denial returns to the active recipe choices", async ({ page }) => {
    await page.setViewportSize({ width: 1180, height: 820 });
    await mockAuthenticatedApi(page);
    await mockVerseStudioApi(page, [], { retireOnCreate: true });
    await openVerseStudio(page);
    await page.getByLabel("Verse name").fill("Stale Client Proof");
    await expect(page.locator("[data-testid='verse-studio'] .vs-field small.is-ok")).toBeVisible({ timeout: 5000 });
    await page.getByRole("button", { name: /Next/i }).click();
    await page.getByRole("button", { name: /Reader/i }).click();
    for (let step = 0; step < 4; step += 1) {
      await page.getByRole("button", { name: /Next/i }).click();
    }
    await page.locator("[data-testid='verse-studio-create']").click();
    // 2.2.19h: Verse Studio errors are 5-second Rora toasts, not a static line in the studio.
    await expect(page.locator('.rora-app-notice.is-error, .rora-confirmation-pill.is-error, .rora-app-notice-line.is-error, [role="status"]').filter({ hasText: "This recipe is no longer available for new Verses.", visible: true }).first()).toBeVisible();
    await expect(page.locator("[data-testid='dynamic-recipe-gallery']")).toBeVisible();
    await expect(page.locator("[data-testid='dynamic-recipe-gallery'] .vs-recipeCard")).toHaveCount(3);
  });
});
