import { expect, test } from "@playwright/test";
import { mkdirSync } from "node:fs";
import {
  mockAuthenticatedApi,
  stabilizeForScreenshot,
} from "./helpers";

const VIEWPORT = { width: 1440, height: 900 };
const EVIDENCE_DIR = "./test-results/recipe-era/self-verse-rebuild/phase-10/screenshots";
const PHASE11_EVIDENCE_DIR = "./test-results/recipe-era/self-verse-rebuild/phase-11/screenshots";

function evidencePath(name: string) {
  mkdirSync(EVIDENCE_DIR, { recursive: true });
  return `${EVIDENCE_DIR}/${name}`;
}

function phase11EvidencePath(name: string) {
  mkdirSync(PHASE11_EVIDENCE_DIR, { recursive: true });
  return `${PHASE11_EVIDENCE_DIR}/${name}`;
}

function svgDataUri(background: string, accent: string, label: string) {
  const safeLabel = String(label || "").slice(0, 24);
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 760">
      <defs>
        <linearGradient id="g" x1="0" x2="1" y1="0" y2="1">
          <stop offset="0%" stop-color="${background}" />
          <stop offset="100%" stop-color="${accent}" />
        </linearGradient>
      </defs>
      <rect width="1200" height="760" fill="url(#g)" />
      <rect x="92" y="90" width="1016" height="580" rx="34" fill="rgba(0,0,0,0.24)" />
      <circle cx="960" cy="170" r="96" fill="rgba(255,255,255,0.14)" />
      <circle cx="220" cy="540" r="142" fill="rgba(255,255,255,0.10)" />
      <text x="600" y="410" text-anchor="middle" fill="#ffffff" font-size="72" font-family="Arial">${safeLabel}</text>
    </svg>
  `.trim();

  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

const ROOM_ROWS = [
  { id: 31, name: "main", topic: "Main gathering room", is_private: false, status: "active", sort_index: 0 },
  { id: 32, name: "backstage", topic: "Owner and moderators", is_private: true, status: "active", sort_index: 1 },
];

const BEHAVIORS = [
  { id: "feed.sort", kind: "policy", policy: { defaultSort: "trending", allowedSorts: ["trending", "latest"] } },
  { id: "feed.contentEmphasis", kind: "policy", policy: { mode: "mixed", imageWeight: "medium", textWeight: "medium" } },
  { id: "feed.discoveryPosture", kind: "policy", policy: { posture: "member_first", externalDiscovery: false } },
  { id: "board.ordering", kind: "policy", policy: { defaultOrder: "recent_activity", allowManualPinning: true } },
  { id: "community.conversationPosture", kind: "policy", policy: { defaultPace: "threaded", allowFastRooms: true } },
  { id: "member.onboardingPosture", kind: "policy", policy: { firstRunSurface: "feed", invitePrompt: true } },
  { id: "verse.errorRecovery", kind: "policy", policy: { fallbackSurface: "feed", showOwnerContact: true } },
  { id: "verse.ownerGuidance", kind: "policy", policy: { showControlHints: true, guidanceLevel: "balanced" } },
  { id: "verse.integrityPosture", kind: "policy", policy: { enforceInviteBoundary: true, requirePlatformFloor: true } },
  { id: "navigation.drawer", kind: "policy", policy: { promoteTypes: ["settings", "inbox", "profile", "exit"] } },
  { id: "chat.presence", kind: "policy", policy: { pollMs: 4000, heartbeatMs: 30000 } },
  { id: "verse.healthPosture", kind: "policy", policy: { telemetryFloor: "rora_managed" } },
  { id: "verse.maintenancePosture", kind: "policy", policy: { upgradeMode: "owner_approval" } },
  { id: "verse.growthPosture", kind: "policy", policy: { recommendationRequiresApproval: true } },
];

const SUPPORT_SERVICES = [
  {
    id: "platform_safety_floor",
    label: "Platform safety floor",
    implementationStatus: "partial",
    serviceState: "enabled",
    roraAuthority: "required",
    ownerInteraction: "view_only",
    attached: true,
  },
  {
    id: "content_delivery",
    label: "Content delivery",
    implementationStatus: "active",
    serviceState: "enabled",
    roraAuthority: "required",
    ownerInteraction: "locked",
    attached: true,
  },
  {
    id: "moderation_pipeline",
    label: "Moderation pipeline",
    implementationStatus: "active",
    serviceState: "enabled",
    roraAuthority: "owner_mutable_within_bounds",
    ownerInteraction: "toggle",
    attached: true,
  },
  {
    id: "search_index",
    label: "Search index",
    implementationStatus: "partial",
    serviceState: "disabled",
    roraAuthority: "approve_required",
    ownerInteraction: "request",
    attached: false,
  },
  {
    id: "recommendation_engine",
    label: "Recommendation engine",
    implementationStatus: "partial",
    serviceState: "enabled",
    roraAuthority: "approve_required",
    ownerInteraction: "request",
    attached: true,
  },
  {
    id: "federation_feed",
    label: "Federation feed",
    implementationStatus: "future",
    serviceState: "future",
    roraAuthority: "platform_managed",
    ownerInteraction: "view_only",
    attached: false,
  },
];

const ARCHETYPE_CASES = [
  {
    id: 801,
    slug: "phase10b-hybrid",
    title: "Phase 10B Hybrid Club",
    tagline: "A broad social domain with feed, rooms, and boards.",
    archetype: "hybrid_club",
    styleProfile: "social_dark",
    defaultSurface: "feed",
    palette: "dusk",
    accent: "#7c5cbf",
  },
  {
    id: 802,
    slug: "phase10b-media",
    title: "Phase 10B Media Social",
    tagline: "Image-led programming with discovery energy.",
    archetype: "media_social",
    styleProfile: "visual_high_contrast",
    defaultSurface: "feed",
    palette: "bloom",
    accent: "#c75c8a",
  },
  {
    id: 803,
    slug: "phase10b-boards",
    title: "Phase 10B Boards",
    tagline: "Structured collections and member curation.",
    archetype: "boards_collections",
    styleProfile: "catalog_dense",
    defaultSurface: "board",
    palette: "forest",
    accent: "#4ec78a",
  },
  {
    id: 804,
    slug: "phase10b-chat",
    title: "Phase 10B Chat Community",
    tagline: "Conversation-first rooms with visible presence.",
    archetype: "chat_community",
    styleProfile: "dense_command",
    defaultSurface: "messages",
    palette: "slate",
    accent: "#7c8fa0",
  },
  {
    id: 805,
    slug: "phase10b-editorial",
    title: "Phase 10B Editorial Journal",
    tagline: "Calm longform publishing with owner control.",
    archetype: "editorial_journal",
    styleProfile: "reader_calm",
    defaultSurface: "feed",
    palette: "ash",
    accent: "#888888",
  },
  {
    id: 806,
    slug: "phase10b-gallery",
    title: "Phase 10B Gallery",
    tagline: "Showcase-first visual domain with support truth.",
    archetype: "gallery_showcase",
    styleProfile: "gallery_light",
    defaultSurface: "feed",
    palette: "midnight",
    accent: "#5c6cbf",
  },
];

const PREDEFINED_CASE = {
  id: 901,
  slug: "aesthetics",
  templateKey: "aesthetics",
  title: "Aesthetics Verse",
  tagline: "Predefined route remains sealed from self-verse adaptation.",
  archetype: null,
  styleProfile: null,
  defaultSurface: "feed",
  palette: "bloom",
  accent: "#c75c8a",
};

const PREDEFINED_TECH_COMPAT_CASE = {
  id: 902,
  slug: "phase10b-tech-predefined",
  templateKey: "tech",
  title: "Tech Verse",
  tagline: "No-manifest predefined-compatible payload remains sealed.",
  archetype: null,
  styleProfile: null,
  defaultSurface: "feed",
  palette: "midnight",
  accent: "#5c6cbf",
};

function buildSupportAttachment() {
  return {
    contractVersion: "10B-a3",
    services: SUPPORT_SERVICES,
    counts: {
      total: SUPPORT_SERVICES.length,
      attached: SUPPORT_SERVICES.filter((service) => service.attached).length,
      detached: SUPPORT_SERVICES.filter((service) => !service.attached).length,
      future: SUPPORT_SERVICES.filter((service) => service.implementationStatus === "future").length,
    },
  };
}

function buildRoutePayload(row: Record<string, any>, predefined = false) {
  return {
    id: predefined ? row.slug : row.id,
    layout: { type: "grid", gap: "14px", padding: "18px", leftWidth: "260px", rightWidth: "320px" },
    regions: { center: {} },
    features: [
      {
        type: "verseIdentity",
        order: 0,
        region: "center",
        props: {
          ui: {
            title: row.title,
            tagline: row.tagline,
            heroType: "palette",
            heroValue: row.palette,
            accentColor: row.accent,
          },
          data: {
            verseId: predefined ? null : row.id,
            verseType: predefined ? "aesthetics" : "self_verse",
          },
        },
      },
    ],
  };
}

function buildManifest(row: Record<string, any>) {
  return {
    manifestVersion: "2",
    kind: "self-verse",
    family: "aesthetic_club",
    verseType: "self_verse",
    identity: {
      slug: row.slug,
      name: row.title,
      tone: "expressive",
    },
    privacy: "invite_only",
    runtime: {
      archetype: row.archetype,
      styleProfile: row.styleProfile,
      defaultSurface: row.defaultSurface,
      feedFamily: "text_image",
      feedLayoutFamily: row.archetype === "boards_collections" ? "board_grid" : "masonry",
      feedFocusMode: row.archetype === "editorial_journal" ? "reader" : "gallery",
      layoutPreset: "three_region",
      useDrawer: row.archetype === "chat_community",
      navbarPreset: row.archetype === "chat_community" ? "control" : "standard",
      blockMode: "self_verse",
      regionPolicy: {
        shape: "three_region",
        regions: [{ id: "center", role: "primary-content", priority: "primary", density: "normal" }],
        acceptedBlockRoles: ["identity", "feed", "messages", "board"],
        sharedDataHints: ["supportAttachment", "behaviors"],
      },
    },
    capabilities: {
      boards: true,
      chatRoom: row.archetype === "chat_community" || row.archetype === "hybrid_club",
      discoveryRail: row.archetype !== "editorial_journal",
      gathering: false,
    },
    surfaces: ["feed", "messages", "board", "profile", "settings"],
    behaviors: BEHAVIORS,
  };
}

function buildEnterPayload(row: Record<string, any>, predefined = false) {
  const surfaces = ["feed", "messages", "board", "profile", "settings"];
  const routes = Object.fromEntries(surfaces.map((surface) => [surface, buildRoutePayload(row, predefined)]));
  const manifest = predefined ? null : buildManifest(row);

  return {
    verse: {
      id: row.id,
      slug: row.slug,
      key: row.slug,
      template_key: predefined ? (row.templateKey || row.slug) : "aesthetic_club",
      is_predefined: predefined,
      status: "active",
      visibility: predefined ? "public" : "invite_only",
      owner_user_id: predefined ? null : 1001,
      member_count: predefined ? 928 : 24,
      governance: predefined ? null : {
        ads: "never",
        roraCanIndex: false,
        roraCanRecommend: true,
        specUpgrades: "owner_approval",
        moderation: { roraAssist: "on" },
      },
      builder_config: predefined ? null : {
        name: row.title,
        slug: row.slug,
        tagline: row.tagline,
        description: row.tagline,
        archetype: row.archetype,
        styleProfile: row.styleProfile,
        defaultSurface: row.defaultSurface,
        layoutPreset: "three_region",
        useDrawer: row.archetype === "chat_community",
        features: {
          boards: true,
          chat_room: row.archetype === "chat_community" || row.archetype === "hybrid_club",
          discovery_rail: row.archetype !== "editorial_journal",
          gathering: false,
        },
      },
      routes,
      rooms: predefined ? [] : ROOM_ROWS,
    },
    manifest,
    supportAttachment: predefined ? null : buildSupportAttachment(),
    subAcc: {
      id: predefined ? 9100 : 9000 + row.id,
      versetype: predefined ? (row.templateKey || row.slug) : "self_verse",
      username: "visual_user",
      user_id: 1001,
      membership: predefined ? undefined : { role: "owner" },
    },
  };
}

async function installMainVersesOverrides(page: any) {
  await page.route("**/rora/main/verses/metadata", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ metadata: {} }),
    });
  });

  await page.route("**/rora/main/verses/likes", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ likes: [] }),
    });
  });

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
}

async function installRuntimeMock(page: any, row: Record<string, any>, predefined = false) {
  await page.route(`**/verses/resolve/${row.slug}`, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ verseId: row.id }),
    });
  });

  await page.route(`**/verses/enter/${row.id}`, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(buildEnterPayload(row, predefined)),
    });
  });

  await page.route(`**/verses/${row.id}/rooms`, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ rooms: predefined ? [] : ROOM_ROWS }),
    });
  });
}

test("phase10b preview exposes product, behavior, and support truth", async ({ page }) => {
  await page.setViewportSize(VIEWPORT);
  await mockAuthenticatedApi(page, { usePinnedWorkbenchFixture: true });
  await installMainVersesOverrides(page);
  await page.route("**/verses/preview/phase10b-preview", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        verse: {
          verse_id: 777,
          slug: "phase10b-preview",
          name: "Phase 10B Gallery Lab",
          template_key: "aesthetic_club",
          is_predefined: false,
          visibility: "invite_only",
        },
        showcase: {
          title: "Phase 10B Gallery Lab",
          tagline: "A self-verse preview with declared product truth.",
          description: "Preview now exposes structure, behavior posture, support attachment, and owner-control boundaries before entry.",
          heroImageUrl: svgDataUri("#101424", "#5c6cbf", "Preview"),
          backgroundImageUrl: svgDataUri("#081019", "#2d7cff", "Preview"),
          stats: [
            { id: "members", label: "Members", value: "24" },
            { id: "rooms", label: "Rooms", value: "2" },
            { id: "support", label: "Support", value: "4 active" },
            { id: "behaviors", label: "Behaviors", value: "14" },
          ],
        },
        stats: { memberCount: 24, roomCount: 2, likeCount: 41, lastActivityAt: "2026-05-04T00:00:00.000Z" },
        viewer: { authenticated: true, cta: "enter" },
        product: {
          blockMode: "self_verse",
          verseTypeLiteral: "self_verse",
          archetype: "gallery_showcase",
          styleProfile: "gallery_light",
          defaultSurface: "feed",
          capabilities: { boards: true, chatRoom: false, discoveryRail: true, gathering: false },
          surfaces: ["feed", "board", "profile", "settings"],
          regionPolicy: { shape: "three_region", layout: "three_region" },
          behaviors: BEHAVIORS,
          supportAttachment: buildSupportAttachment(),
        },
      }),
    });
  });

  await page.goto("/main/phase10b-preview/preview");
  await expect(page.getByText("Rora support")).toBeVisible({ timeout: 120000 });
  await expect(page.getByText("Behavior posture", { exact: true })).toBeVisible();
  await expect(page.getByText("Domain structure", { exact: true })).toBeVisible();
  await stabilizeForScreenshot(page);
  await page.screenshot({
    path: evidencePath("phase10b-preview-product-truth.png"),
    fullPage: true,
    animations: "disabled",
  });
});

test("phase10b creator exposes behavior and support posture before creation", async ({ page }) => {
  await page.setViewportSize(VIEWPORT);
  await mockAuthenticatedApi(page, { usePinnedWorkbenchFixture: true });
  await installMainVersesOverrides(page);
  await page.route("**/verses/resolve/phase-ten-lab", async (route) => {
    await route.fulfill({
      status: 404,
      contentType: "application/json",
      body: JSON.stringify({ error: "not found" }),
    });
  });

  await page.goto("/main/verses");
  await page.getByRole("button", { name: "Create a Verse" }).first().click();
  await page.getByPlaceholder("Name your domain").fill("Phase Ten Lab");
  await page.getByPlaceholder("your-slug").fill("phase-ten-lab");
  await page.getByPlaceholder("One line that tells people what this domain is.").fill("A product-truth creator pass.");

  await page.getByRole("button", { name: "Next" }).click();
  await expect(page.getByRole("heading", { name: "What does it feel like?" })).toBeVisible();
  await page.getByRole("button", { name: "Next" }).click();
  await expect(page.getByRole("heading", { name: "What structure does the domain need?" })).toBeVisible();
  await expect(page.getByText("Behavior outcome")).toBeVisible();
  await expect(page.getByText("Owner controls later")).toBeVisible();
  await stabilizeForScreenshot(page);
  await page.screenshot({
    path: evidencePath("phase10b-creator-structure-truth.png"),
    fullPage: true,
    animations: "disabled",
  });

  await page.getByRole("button", { name: "Next" }).click();
  await expect(page.getByRole("heading", { name: "Who can enter, and where do people gather?" })).toBeVisible();
  await expect(page.getByText("Required support")).toBeVisible();
  await expect(page.getByText("Requestable support")).toBeVisible();
  await stabilizeForScreenshot(page);
  await page.screenshot({
    path: evidencePath("phase10b-creator-support-truth.png"),
    fullPage: true,
    animations: "disabled",
  });

  await page.getByRole("button", { name: "Review" }).click();
  await expect(page.getByRole("heading", { name: "Review your domain" })).toBeVisible();
  await expect(page.getByText("Generated world")).toBeVisible();
  await expect(page.getByText("Support posture")).toBeVisible();
  await stabilizeForScreenshot(page);
  await page.screenshot({
    path: evidencePath("phase10b-creator-review-truth.png"),
    fullPage: true,
    animations: "disabled",
  });
});

for (const row of ARCHETYPE_CASES) {
  test(`phase10b runtime archetype renders self-verse block mode: ${row.archetype}`, async ({ page }) => {
    await page.setViewportSize(VIEWPORT);
    await mockAuthenticatedApi(page);
    await installRuntimeMock(page, row);

    await page.goto(`/verse/${row.slug}/${row.defaultSurface}`);
    await expect(page.locator(".v-identity-title")).toContainText(row.title, { timeout: 120000 });
    await expect(page.locator("[data-block-mode='self_verse']").first()).toBeVisible();
    await expect(page.getByRole("button", { name: "Manage verse" })).toBeVisible();
    await stabilizeForScreenshot(page);
    await page.screenshot({
      path: evidencePath(`phase10b-runtime-${row.archetype}.png`),
      fullPage: true,
      animations: "disabled",
    });
    await page.screenshot({
      path: phase11EvidencePath(`phase11b-runtime-${row.archetype}.png`),
      fullPage: true,
      animations: "disabled",
    });
  });
}

test("phase10b predefined route remains sealed as predefined block mode", async ({ page }) => {
  await page.setViewportSize(VIEWPORT);
  await mockAuthenticatedApi(page);
  await installRuntimeMock(page, PREDEFINED_CASE, true);

  await page.goto("/verse/aesthetics/feed");
  await expect(page.locator(".v-identity-title")).toContainText("Aesthetics Verse", { timeout: 120000 });
  await expect(page.locator("[data-block-mode='predefined']").first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Manage verse" })).toHaveCount(0);
  await stabilizeForScreenshot(page);
  await page.screenshot({
    path: evidencePath("phase10b-predefined-sealed-route.png"),
    fullPage: true,
    animations: "disabled",
  });
  await page.screenshot({
    path: phase11EvidencePath("phase11b-predefined-sealed-route.png"),
    fullPage: true,
    animations: "disabled",
  });
});

test("phase10b non-aesthetics predefined-compatible payload remains sealed", async ({ page }) => {
  await page.setViewportSize(VIEWPORT);
  await mockAuthenticatedApi(page);
  await installRuntimeMock(page, PREDEFINED_TECH_COMPAT_CASE, true);

  await page.goto("/verse/phase10b-tech-predefined/feed");
  await expect(page.locator(".v-identity-title")).toContainText("Tech Verse", { timeout: 120000 });
  await expect(page.locator("[data-block-mode='predefined']").first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Manage verse" })).toHaveCount(0);
  await stabilizeForScreenshot(page);
  await page.screenshot({
    path: evidencePath("phase10b-predefined-tech-compatible-route.png"),
    fullPage: true,
    animations: "disabled",
  });
  await page.screenshot({
    path: phase11EvidencePath("phase11b-predefined-tech-compatible-route.png"),
    fullPage: true,
    animations: "disabled",
  });
});
