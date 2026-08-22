// PHASE 4 commands/setup/resource-pack — Discovery Loop recipe provider.
//
// Discovery Loop (media_social.discovery_loop — "The Signal Room") is a
// full-bleed, self-contained recipe surface (discoveryLoopBlock.jsx) that renders
// every owner/viewer workflow INLINE — the media composer, the six transparent
// broadcast lanes (Discover / Featured / Fresh / Prompt / Signals / Tags), the
// media detail, the resource shelf, and the setup strip all live as in-surface
// views, not verseNav action sheets. So, exactly like the Reader / Showcase /
// Collection Atlas providers, this bridges those surface actions through a single
// honest intent — `DISCOVERY_LOOP_RUNTIME_ACTION` — which verseNav.jsx forwards to
// the mounted loop as a `rora:discovery-loop-action` window event. The block
// listens for that event, switches its own lane/view (or triggers a safe existing
// path), and simply no-ops when the loop isn't mounted (wrong route).
//
// Only the ELEVEN actions the block actually handles are exposed
// (new-media-post / open-discover / open-featured / open-fresh / open-prompts /
// open-signals / feature-media / open-media-library / view-setup / share-loop /
// import-starter-kit). Nothing here fabricates a toast-only success, an action
// with no runtime handler, or a FAKE ADAPTIVE/PERSONALIZATION command. There is
// deliberately NO "for you", "personalize", "tune algorithm", "find similar",
// "vector search", or "recommend" command — the loop is transparent by contract
// and those belong (if ever) after the Phase 4A/4B signal + vector foundations.
//
// `open-media-library` and `import-starter-kit` reuse the GLOBAL Resource Core
// flow (the block maps them to the Command Panel Resources browse / import-pack
// path). Actual resource CRUD (add link / add text / upload / import) stays in the
// global Resource Core provider (resourceCommands.js) and is NOT duplicated here.
//
// Role gating follows the shared model in commandNormalize.filterByRole: the owner
// workflow (new media post / view setup / import starter kit) declares "owner";
// feature-media declares "mod" (mirrors the backend manager-gate on
// featured/pinned + Reader's feature-work); open-media-library declares "member"
// (visible-resource audience); and the lane/share commands are safe for members
// and visitors with route access. No parallel permission system is invented.

import { COMMAND_SOURCE } from "../commandTypes.js";
import { GROUP_KEYS } from "../commandGroups.js";
import { VERSE_CAPABILITY } from "../verseAuthority.js";

// Loop actions handled by discoveryLoopBlock via the window-event bridge. Every
// `action` value here MUST match a case in the block's `rora:discovery-loop-action`
// handler — keep this list in lockstep with that switch (no fake actions).
const LOOP = (action, extra = {}) => ({
  intent: "DISCOVERY_LOOP_RUNTIME_ACTION",
  payload: { action, recipe: "discovery_loop", source: "command-panel", ...extra },
});

export function buildCommands(ctx) {
  const out = [];
  const caps = ctx?.capabilities || {};

  // ── Owner workflow — post new media ──────────────────────────────────────
  out.push({
    id: "discovery-loop:new-media-post",
    label: "New media post",
    description: "Open the Discovery Loop composer to post media, a caption, tags, a prompt, and sources.",
    group: GROUP_KEYS.RECIPE,
    keywords: ["new", "media", "post", "add", "compose", "upload", "image", "video", "loop"],
    ...LOOP("new-media-post"),
    enabled: true,
    requiredRole: "owner",
    requiredCapability: VERSE_CAPABILITY.CONTENT_PUBLISH,
    source: COMMAND_SOURCE.RECIPE,
    priority: 10,
    telemetryKey: "command.discovery_loop.new_media_post",
  });

  // ── Broadcast lanes (everyone with route access) ─────────────────────────
  // Every lane is a transparent, non-personalized ordering of VISIBLE facts.
  out.push({
    id: "discovery-loop:open-discover",
    label: "Open Discover",
    description: "Return to the Discover lane — owner picks first, then the strongest visible signals, then fresh.",
    group: GROUP_KEYS.RECIPE,
    keywords: ["discover", "home", "browse", "loop", "lane", "tune"],
    ...LOOP("open-discover"),
    enabled: true,
    source: COMMAND_SOURCE.RECIPE,
    priority: 20,
    telemetryKey: "command.discovery_loop.open_discover",
  });
  out.push({
    id: "discovery-loop:open-featured",
    label: "Open Featured",
    description: "Show only the posts the owner featured or pinned.",
    group: GROUP_KEYS.RECIPE,
    keywords: ["featured", "pinned", "owner", "picks", "lane"],
    ...LOOP("open-featured"),
    enabled: true,
    source: COMMAND_SOURCE.RECIPE,
    priority: 30,
    telemetryKey: "command.discovery_loop.open_featured",
  });
  out.push({
    id: "discovery-loop:open-fresh",
    label: "Open Fresh",
    description: "Show the newest posts first.",
    group: GROUP_KEYS.RECIPE,
    keywords: ["fresh", "new", "newest", "recent", "latest", "lane"],
    ...LOOP("open-fresh"),
    enabled: true,
    source: COMMAND_SOURCE.RECIPE,
    priority: 40,
    telemetryKey: "command.discovery_loop.open_fresh",
  });
  out.push({
    id: "discovery-loop:open-prompts",
    label: "Open Prompts",
    description: "Show the posts tied to a prompt or drop.",
    group: GROUP_KEYS.RECIPE,
    keywords: ["prompt", "prompts", "drop", "drops", "challenge", "lane"],
    ...LOOP("open-prompts"),
    enabled: true,
    source: COMMAND_SOURCE.RECIPE,
    priority: 50,
    telemetryKey: "command.discovery_loop.open_prompts",
  });
  out.push({
    id: "discovery-loop:open-signals",
    label: "Open Signals",
    description: "Order the loop by visible likes, comments, saves, shares and views.",
    group: GROUP_KEYS.RECIPE,
    keywords: ["signals", "activity", "engagement", "visible", "counts", "lane"],
    ...LOOP("open-signals"),
    enabled: true,
    source: COMMAND_SOURCE.RECIPE,
    priority: 60,
    telemetryKey: "command.discovery_loop.open_signals",
  });

  // ── Owner/mod workflow — feature the active media (safe) ──────────────────
  // The block only features a post that is currently active in the (gated) loop
  // detail; with no active post it opens the Featured lane + owner guidance. It
  // never features a removed/quarantined/inaccessible post — see §7 of the report.
  out.push({
    id: "discovery-loop:feature-media",
    label: "Feature media",
    description: "Feature the media post you have open, or open the Featured lane to pick one.",
    group: GROUP_KEYS.RECIPE,
    keywords: ["feature", "pin", "highlight", "spotlight", "owner", "pick"],
    ...LOOP("feature-media"),
    enabled: true,
    requiredRole: "mod",
    requiredCapability: VERSE_CAPABILITY.RECIPE_CONFIGURE,
    source: COMMAND_SOURCE.RECIPE,
    priority: 70,
    telemetryKey: "command.discovery_loop.feature_media",
  });

  // ── Media library (member+, reuses Resource Core) ─────────────────────────
  // The block bridges this to the Command Panel Resources browse flow — the media
  // references area is the Verse Library. Actual resource CRUD stays global.
  if (caps.resources !== false) {
    out.push({
      id: "discovery-loop:open-media-library",
      label: "Open media library",
      description: "Open the loop's references — guides, credit notes, and source links in the Verse Library.",
      group: GROUP_KEYS.RESOURCES,
      keywords: ["media", "library", "resources", "references", "sources", "guides", "credits"],
      ...LOOP("open-media-library"),
      enabled: true,
      requiredRole: "member",
      requiredCapability: VERSE_CAPABILITY.RESOURCES_VIEW,
      source: COMMAND_SOURCE.RECIPE,
      priority: 80,
      telemetryKey: "command.discovery_loop.open_media_library",
    });
  }

  // ── Share (everyone) ─────────────────────────────────────────────────────
  // Copies the verse-level /feed link if public/allowed. Per-post share stays a
  // detail action.
  out.push({
    id: "discovery-loop:share-loop",
    label: "Share loop",
    description: "Copy a link to this loop's feed to invite people in.",
    group: GROUP_KEYS.NAVIGATION,
    keywords: ["share", "link", "copy", "invite", "loop", "feed", "url"],
    ...LOOP("share-loop"),
    enabled: true,
    source: COMMAND_SOURCE.RECIPE,
    priority: 90,
    telemetryKey: "command.discovery_loop.share_loop",
  });

  // ── Setup (owner-only) ───────────────────────────────────────────────────
  if (caps.setup !== false) {
    out.push({
      id: "discovery-loop:view-setup",
      label: "View setup",
      description: "Open the first-run checklist for building your Discovery Loop.",
      group: GROUP_KEYS.SETUP,
      keywords: ["setup", "onboarding", "checklist", "tasks", "first run", "start", "build"],
      ...LOOP("view-setup"),
      enabled: true,
      requiredRole: "owner",
      requiredCapability: VERSE_CAPABILITY.SETTINGS_MANAGE,
      source: COMMAND_SOURCE.RECIPE,
      priority: 10,
      telemetryKey: "command.discovery_loop.view_setup",
    });
  }

  // ── Import starter kit (owner-only, reuses Resource Core pack import) ──────
  // The block maps this to the Command Panel Resources import-pack flow, an honest
  // reuse of the existing Cross-Verse Resource Pack system (no bespoke path). The
  // `discovery-loop-starter-kit` official pack is the one an owner picks there.
  if (caps.resources !== false) {
    out.push({
      id: "discovery-loop:import-starter-kit",
      label: "Import starter kit",
      description: "Import the Discovery Loop starter kit — a posting guide, prompt ideas, a source checklist, and Signal Room rules.",
      group: GROUP_KEYS.RESOURCES,
      keywords: ["import", "starter", "kit", "pack", "template", "guide", "prompts", "rules", "official"],
      ...LOOP("import-starter-kit"),
      enabled: true,
      requiredRole: "owner",
      requiredCapability: VERSE_CAPABILITY.SETTINGS_MANAGE,
      source: COMMAND_SOURCE.RECIPE,
      priority: 85,
      telemetryKey: "command.discovery_loop.import_starter_kit",
    });
  }

  return out;
}
