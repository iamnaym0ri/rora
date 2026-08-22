// PHASE 4 commands/setup/resource-pack — Collection Atlas recipe provider.
//
// Collection Atlas (boards_collections.collection_atlas — "The Field Table") is a
// full-bleed, self-contained recipe surface (collectionAtlasBlock.jsx) that
// renders every owner workflow INLINE — logging an entry, the atlas / section-map
// / source-cabinet views, sharing the atlas, and the setup strip all live as
// in-surface views, not verseNav action sheets. So, exactly like the Reader and
// Showcase providers, this bridges those surface actions through a single honest
// intent — `COLLECTION_ATLAS_RUNTIME_ACTION` — which verseNav.jsx forwards to the
// mounted atlas as a `rora:collection-atlas-action` window event. The block
// already listens for that event and switches its own view; if the atlas isn't
// mounted (wrong route) the event simply no-ops.
//
// Only the EIGHT actions the block actually handles are exposed
// (new-entry / open-atlas / open-sections / open-sources / add-source /
// manage-sections / share-atlas / view-setup) — nothing here fabricates a
// toast-only success or an action with no runtime handler. `add-source` reuses
// the Resource Core flow: the block maps it to the Command Panel Resources
// "create" path (openAddSource → OPEN_COMMAND_PANEL resources). Actual resource
// management (library / add-link / add-text / upload / import starter kit) stays
// in the global Resource Core provider (resourceCommands.js) and is NOT
// duplicated here.
//
// Role gating follows the shared model in commandNormalize.filterByRole: the
// owner-workflow commands (new entry / manage sections / setup) declare a
// requiredRole "owner"; add-source declares "mod" (like the Resource Core add
// commands); open-sources declares "member" (visible-resource audience); and the
// open/share commands are safe for members and visitors. No parallel permission
// system is invented.

import { COMMAND_SOURCE } from "../commandTypes.js";
import { GROUP_KEYS } from "../commandGroups.js";
import { VERSE_CAPABILITY } from "../verseAuthority.js";

// Atlas actions handled by collectionAtlasBlock via the window-event bridge. Every
// `action` value here MUST match a case in the block's `rora:collection-atlas-action`
// handler — keep this list in lockstep with that switch (no fake actions).
const ATLAS = (action, extra = {}) => ({
  intent: "COLLECTION_ATLAS_RUNTIME_ACTION",
  payload: { action, recipe: "collection_atlas", source: "command-panel", ...extra },
});

export function buildCommands(ctx) {
  const out = [];
  const caps = ctx?.capabilities || {};

  // ── Owner workflow — log a new atlas entry ───────────────────────────────
  out.push({
    id: "collection-atlas:new-entry",
    label: "Log a new entry",
    description: "Open the field-log composer to add a new entry — reference, note, link, or capture.",
    group: GROUP_KEYS.RECIPE,
    keywords: ["new", "entry", "add", "log", "compose", "collect", "reference", "note", "capture"],
    ...ATLAS("new-entry"),
    enabled: true,
    requiredRole: "owner",
    requiredCapability: VERSE_CAPABILITY.CONTENT_PUBLISH,
    source: COMMAND_SOURCE.RECIPE,
    priority: 10,
    telemetryKey: "command.collection_atlas.new_entry",
  });

  // ── Navigate the atlas (everyone — visitor/member safe) ──────────────────
  out.push({
    id: "collection-atlas:open-atlas",
    label: "Open the atlas",
    description: "Return to the atlas worktable — the keystone, pinned lane, and index plates.",
    group: GROUP_KEYS.RECIPE,
    keywords: ["atlas", "home", "worktable", "board", "plates", "browse", "view"],
    ...ATLAS("open-atlas"),
    enabled: true,
    source: COMMAND_SOURCE.RECIPE,
    priority: 20,
    telemetryKey: "command.collection_atlas.open_atlas",
  });
  out.push({
    id: "collection-atlas:open-sections",
    label: "Open the section map",
    description: "Jump to the section map — the atlas's regions charted as a legend.",
    group: GROUP_KEYS.RECIPE,
    keywords: ["sections", "regions", "map", "legend", "areas", "groups"],
    ...ATLAS("open-sections"),
    enabled: true,
    source: COMMAND_SOURCE.RECIPE,
    priority: 30,
    telemetryKey: "command.collection_atlas.open_sections",
  });
  out.push({
    id: "collection-atlas:open-sources",
    label: "Open the source cabinet",
    description: "Jump to the source cabinet — the links, notes, and files backing this atlas.",
    group: GROUP_KEYS.RECIPE,
    keywords: ["sources", "cabinet", "library", "references", "links", "notes", "files", "materials"],
    ...ATLAS("open-sources"),
    enabled: true,
    requiredRole: "member",
    requiredCapability: VERSE_CAPABILITY.RESOURCES_VIEW,
    source: COMMAND_SOURCE.RECIPE,
    priority: 40,
    telemetryKey: "command.collection_atlas.open_sources",
  });

  // ── Owner workflow — manage sections ─────────────────────────────────────
  out.push({
    id: "collection-atlas:manage-sections",
    label: "Manage sections",
    description: "Review the atlas's regions and how entries are filed by section label.",
    group: GROUP_KEYS.RECIPE,
    keywords: ["sections", "regions", "manage", "organize", "filter", "labels"],
    ...ATLAS("manage-sections"),
    enabled: true,
    requiredRole: "owner",
    requiredCapability: VERSE_CAPABILITY.SETTINGS_MANAGE,
    source: COMMAND_SOURCE.RECIPE,
    priority: 45,
    telemetryKey: "command.collection_atlas.manage_sections",
  });

  // ── Owner workflow — add a source (reuses Resource Core) ──────────────────
  // The block maps `add-source` to the Command Panel Resources "create" flow, so
  // this is an honest reuse of the existing Resource Core path (no new scope).
  if (caps.resources !== false) {
    out.push({
      id: "collection-atlas:add-source",
      label: "Add a source",
      description: "Add a link, note, or file to this atlas's source cabinet (opens the resource library).",
      group: GROUP_KEYS.RESOURCES,
      keywords: ["add", "source", "resource", "link", "note", "file", "reference", "material"],
      ...ATLAS("add-source"),
      enabled: true,
      requiredRole: "mod",
      requiredCapability: VERSE_CAPABILITY.RESOURCES_MANAGE,
      source: COMMAND_SOURCE.RECIPE,
      priority: 50,
      telemetryKey: "command.collection_atlas.add_source",
    });
  }

  // ── Share (everyone) ─────────────────────────────────────────────────────
  out.push({
    id: "collection-atlas:share-atlas",
    label: "Share this atlas",
    description: "Copy a link to this atlas to invite visitors.",
    group: GROUP_KEYS.NAVIGATION,
    keywords: ["share", "link", "copy", "invite", "atlas", "url"],
    ...ATLAS("share-atlas"),
    enabled: true,
    source: COMMAND_SOURCE.RECIPE,
    priority: 60,
    telemetryKey: "command.collection_atlas.share_atlas",
  });

  // ── Setup (owner-only) ───────────────────────────────────────────────────
  if (caps.setup !== false) {
    out.push({
      id: "collection-atlas:view-setup",
      label: "Open setup checklist",
      description: "Reveal the first-run steps for building your Collection Atlas.",
      group: GROUP_KEYS.SETUP,
      keywords: ["setup", "onboarding", "checklist", "tasks", "first run", "start", "build"],
      ...ATLAS("view-setup"),
      enabled: true,
      requiredRole: "owner",
      requiredCapability: VERSE_CAPABILITY.SETTINGS_MANAGE,
      source: COMMAND_SOURCE.RECIPE,
      priority: 10,
      telemetryKey: "command.collection_atlas.view_setup",
    });
  }

  return out;
}
