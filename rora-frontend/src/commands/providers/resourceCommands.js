// VERSE RESOURCES — R2 Command Panel provider.
//
// Resource management is a Command Panel section, not a recipe runtime shelf.
// Every command routes back into the panel focused on the Resources section;
// the section owns list/create/edit/archive/delete/association actions and the
// backend remains the authority for final permissions.

import { COMMAND_SOURCE, COMMAND_STATUS } from "../commandTypes.js";
import { GROUP_KEYS } from "../commandGroups.js";
import { VERSE_CAPABILITY, resolveVerseActor } from "../verseAuthority.js";

const RESOURCE_PANEL_INTENT = "OPEN_COMMAND_PANEL";

// PHASE 1 — the divergence this file WAS.
//
// The list here used to be nine roles wide and included `co-host`, `host` and
// `steward`, which `verseResourcePermissions.RESOURCE_MANAGER_ROLES` has never
// contained. 35 resource rows across all seven recipes were therefore emitted
// ENABLED for three roles the server guarantees a 403 for. The client now asks
// the same module the server asks.

const panelPayload = (resourceAction = null) => ({
  initialSection: "resources",
  ...(resourceAction ? { resourceAction } : {}),
});

export function buildCommands(ctx) {
  if (ctx?.capabilities?.resources === false) return [];

  const isSelfVerse = ctx?.isSelfVerse === true || !!ctx?.recipeKey;
  if (!isSelfVerse) return [];

  // The composition core resolves the actor once; a provider reached directly by
  // a test or a legacy caller resolves the same way from whatever it was given.
  const actor = ctx?.actor || resolveVerseActor({ role: ctx?.role ?? null });

  // Outsiders get nothing — that predates this phase and is right: a visitor is
  // not educated by a dimmed resource library. An INSIDER who cannot currently
  // reach resources (an owner whose membership row drifted, whose Resource Core
  // context has no ownership fallback) still gets the rows, disabled, with the
  // real reason — `filterByRole` reads the declared capability and decides.
  if (!actor.isInsider) return [];

  const out = [
    {
      id: "resources:open-library",
      label: "Open resource library",
      description: "Manage shared Verse materials: links, text notes, and files (private signed-access or public).",
      group: GROUP_KEYS.RESOURCES,
      keywords: ["resources", "library", "materials", "files", "links", "notes"],
      intent: RESOURCE_PANEL_INTENT,
      payload: panelPayload(),
      enabled: true,
      source: COMMAND_SOURCE.GLOBAL,
      priority: 10,
      telemetryKey: "command.resources.open_library",
    },
    {
      id: "resources:search",
      label: "Search resources",
      description: "Open the resource library with the search field ready.",
      group: GROUP_KEYS.RESOURCES,
      keywords: ["resources", "search", "find", "filter"],
      intent: RESOURCE_PANEL_INTENT,
      payload: panelPayload("search"),
      enabled: true,
      source: COMMAND_SOURCE.GLOBAL,
      priority: 15,
      telemetryKey: "command.resources.search",
    },
    {
      id: "resources:storage-note",
      label: "Review resource storage note",
      description: "How file storage works: members/owners-only files are private signed-access; public files use a permanent URL.",
      group: GROUP_KEYS.RESOURCES,
      keywords: ["resources", "storage", "public", "private", "signed", "privacy", "warning"],
      intent: RESOURCE_PANEL_INTENT,
      payload: panelPayload("storageNote"),
      enabled: true,
      source: COMMAND_SOURCE.GLOBAL,
      priority: 90,
      telemetryKey: "command.resources.storage_note",
    },
    {
      id: "resources:status",
      label: "Open resource status",
      description: "Resource Library is API-backed, supports private signed-access file storage plus legacy public files, with runtime adapters in Channel Hub, Open Hours, and Hearth.",
      group: GROUP_KEYS.DIAGNOSTICS,
      keywords: ["resources", "status", "diagnostics", "capability", "channel hub", "open hours", "hearth", "public storage"],
      intent: RESOURCE_PANEL_INTENT,
      payload: panelPayload("storageNote"),
      enabled: true,
      status: COMMAND_STATUS.LIVE,
      source: COMMAND_SOURCE.GLOBAL,
      priority: 30,
      telemetryKey: "command.resources.status",
    },
  ].map((cmd) => ({ ...cmd, requiredCapability: VERSE_CAPABILITY.RESOURCES_VIEW }));

  const managementCommands = [
    {
      id: "resources:add",
      label: "Add resource",
      description: "Create a link, text note, or public-safe file resource.",
      keywords: ["resources", "add", "create", "new"],
      resourceAction: "create",
      priority: 20,
      telemetryKey: "command.resources.add",
    },
    {
      id: "resources:add-link",
      label: "Add link resource",
      description: "Save a URL in this Verse's resource library.",
      keywords: ["resources", "link", "url", "website", "add"],
      resourceAction: "createLink",
      priority: 30,
      telemetryKey: "command.resources.add_link",
    },
    {
      id: "resources:add-text",
      label: "Add text note",
      description: "Create a reusable text note for this Verse.",
      keywords: ["resources", "text", "note", "document", "add"],
      resourceAction: "createText",
      priority: 40,
      telemetryKey: "command.resources.add_text",
    },
    {
      id: "resources:upload-public-file",
      label: "Upload file",
      description: "Upload a file, image, or PDF. Members/owners-only files are stored privately with signed access; public files use a permanent URL.",
      keywords: ["resources", "upload", "file", "image", "pdf", "private", "public"],
      resourceAction: "uploadPublicFile",
      priority: 50,
      telemetryKey: "command.resources.upload_public_file",
    },
    {
      id: "resources:import-pack",
      label: "Import starter pack",
      description: "Import an official starter pack (links + notes) into this Verse as local resources.",
      keywords: ["resources", "import", "pack", "starter", "kit", "template", "official"],
      resourceAction: "importPack",
      priority: 25,
      telemetryKey: "command.resources.import_pack",
    },
  ];

  for (const cmd of managementCommands) {
    out.push({
      ...cmd,
      group: GROUP_KEYS.RESOURCES,
      intent: RESOURCE_PANEL_INTENT,
      payload: panelPayload(cmd.resourceAction),
      enabled: true,
      // PHASE 1 — the EXACT gate, not the `mod` approximation. `requiredRole`
      // stays for anything still reading the legacy field, but the capability is
      // what `filterByRole` now answers, and it is the same capability
      // `verseResourcePermissions` enforces — including its ACTIVE-membership
      // requirement, which canonical ownership alone does not satisfy.
      requiredRole: "mod",
      requiredCapability: VERSE_CAPABILITY.RESOURCES_MANAGE,
      source: COMMAND_SOURCE.GLOBAL,
    });
  }

  return out;
}
