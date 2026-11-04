// PHASE control-plane/command-provider-architecture — Reader recipe provider.
//
// Reader (editorial_journal.reader) is a quiet publishing archive. Its runtime
// (readerArchiveBlock.jsx) renders every primitive INLINE inside the `.rd`
// surface — there is no chat/board/discovery/gathering control to expose, and
// most archive actions (new work, references, topics, feature, about/profile,
// setup) live as in-surface views rather than verseNav action sheets. So this
// provider bridges those archive actions through a single honest intent —
// `READER_RUNTIME_ACTION` — which verseNav.jsx dispatches to the exact active
// Reader Runtime Model generation through the recipe action registry. Generic
// owner sheets that ARE wired (design, stats, report) fire real intents directly.
//
// Nothing here exposes communication/rooms/channels/chat/gathering/discovery —
// the compiler disables those capabilities for Reader, and this provider mirrors
// that. Role gating follows the shared model in commandNormalize.filterByRole.

import { COMMAND_SOURCE } from "../commandTypes.js";
import { GROUP_KEYS } from "../commandGroups.js";
import { VERSE_CAPABILITY, can } from "../verseAuthority.js";
import { declaresControl } from '../governanceDeclaration.js';
import { buildDeclaredInviteCommands } from './inviteCommands.js';
import { isLegacyRecipeDesignRetired } from "../../main/utils/channelHubDesignAuthority.js";

// Archive actions handled by the active Reader Runtime Model.
const ARCHIVE = (action, extra = {}) => ({
  intent: "READER_RUNTIME_ACTION",
  payload: { action, recipe: "reader", ...extra },
});

export function buildCommands(ctx) {
  const out = [];
  const recipeLabel = ctx?.recipeLabel || "Reader";
  const caps = ctx?.capabilities || {};

  // ── Recipe controls — the archive's primitives (inline actions) ─────────
  out.push({
    id: "reader:new-work",
    label: "Publish a new work",
    description: "Open the work composer to publish an essay, paper, note, or archive record.",
    group: GROUP_KEYS.RECIPE,
    keywords: ["new", "work", "write", "publish", "compose", "essay", "paper", "post"],
    ...ARCHIVE("new-work"),
    enabled: true,
    requiredRole: "owner",
    requiredCapability: VERSE_CAPABILITY.CONTENT_PUBLISH,
    source: COMMAND_SOURCE.RECIPE,
    priority: 10,
    telemetryKey: "command.reader.new_work",
  });
  out.push({
    id: "reader:feature-work", label: "Choose a featured work",
    description: "Open the works list and choose Feature on a work.",
    group: GROUP_KEYS.RECIPE, keywords: ["feature", "work"],
    ...ARCHIVE("feature-work"), enabled: true, requiredRole: "owner",
    requiredCapability: VERSE_CAPABILITY.CONTENT_PUBLISH,
    source: COMMAND_SOURCE.RECIPE, priority: 15,
  });
  out.push({
    id: "reader:open-references",
    label: "Open the Reference Shelf",
    description: "Jump to the archive's PDFs, source links, files, and notes.",
    group: GROUP_KEYS.RECIPE,
    keywords: ["references", "shelf", "library", "sources", "pdf", "files", "links", "notes"],
    ...ARCHIVE("open-references"),
    enabled: true,
    source: COMMAND_SOURCE.RECIPE,
    priority: 20,
    telemetryKey: "command.reader.open_references",
  });
  if (caps.resources !== false) {
    out.push({
      id: "reader:add-reference",
      label: "Add a reference",
      description: "Add a PDF, source link, file, or note to the Reference Shelf.",
      group: GROUP_KEYS.RESOURCES,
      keywords: ["add", "reference", "resource", "pdf", "link", "file", "note", "source"],
      ...ARCHIVE("add-reference"),
      enabled: true,
      requiredRole: "mod",
      requiredCapability: VERSE_CAPABILITY.RESOURCES_MANAGE,
      source: COMMAND_SOURCE.RECIPE,
      priority: 30,
      telemetryKey: "command.reader.add_reference",
    });
  }
  out.push({
    id: "reader:open-curator",
    label: "Open the Curator page",
    description: "Jump to the curator profile for this archive.",
    group: GROUP_KEYS.RECIPE,
    keywords: ["curator", "about", "profile", "author", "who"],
    ...ARCHIVE("open-curator"),
    enabled: true,
    source: COMMAND_SOURCE.RECIPE,
    priority: 25,
    telemetryKey: "command.reader.open_curator",
  });
  // Two DIFFERENT durable owners, so two different commands. Archive display
  // identity is archive content on the canonical config owner; the curator
  // biography and links are profile content on the owner's Verse-scoped
  // subaccount. Neither renames the official Verse.
  out.push({
    id: "reader:edit-profile",
    label: "Edit archive identity",
    description: "Edit the archive display name and description. The Verse keeps its own name.",
    group: GROUP_KEYS.RECIPE,
    keywords: ["archive", "title", "identity", "display name", "description"],
    ...ARCHIVE("edit-profile"),
    enabled: true,
    requiredRole: "owner",
    requiredCapability: VERSE_CAPABILITY.SETTINGS_MANAGE,
    source: COMMAND_SOURCE.RECIPE,
    priority: 60,
    telemetryKey: "command.reader.edit_profile",
  });
  out.push({
    id: "reader:edit-curator",
    label: "Edit curator profile",
    description: "Write the curator biography and links shown on the Curator page.",
    group: GROUP_KEYS.RECIPE,
    keywords: ["curator", "bio", "biography", "links", "profile", "about me"],
    ...ARCHIVE("edit-curator"),
    enabled: true,
    requiredRole: "owner",
    requiredCapability: VERSE_CAPABILITY.SETTINGS_MANAGE,
    source: COMMAND_SOURCE.RECIPE,
    priority: 62,
    telemetryKey: "command.reader.edit_curator",
  });
  if (caps.setup !== false) {
    out.push({
      id: "reader:view-setup",
      label: "Open setup checklist",
      description: "Walk the first-run steps for your Reader archive.",
      group: GROUP_KEYS.SETUP,
      keywords: ["setup", "onboarding", "checklist", "tasks", "first run", "start"],
      intent: "OPEN_COMMAND_PANEL",
      payload: { initialSection: "setup" },
      enabled: true,
      requiredRole: "owner",
      requiredCapability: VERSE_CAPABILITY.SETTINGS_MANAGE,
      source: COMMAND_SOURCE.RECIPE,
      priority: 10,
      telemetryKey: "command.reader.view_setup",
    });
  }

  // ── Share (everyone) ────────────────────────────────────────────────────
  if (ctx?.recipeState?.capabilities?.canShare === true) {
    out.push({
      id: "reader:share-archive",
      label: "Share this archive",
      description: `Copy a link to invite readers into the ${recipeLabel}.`,
      group: GROUP_KEYS.NAVIGATION,
      keywords: ["share", "link", "invite", "copy", "archive"],
      ...ARCHIVE("share-archive"),
      enabled: true,
      source: COMMAND_SOURCE.RECIPE,
      priority: 70,
      telemetryKey: "command.reader.share_archive",
  });
  }

  // ── Design (owner-only) ─────────────────────────────────────────────────
  //
  // LEGACY DESIGN DISPOSITION. Reader's `allowedDesignControls` advertised eight
  // owner controls of which seven never reached the surface: `palette`,
  // `surface`, `density`, `typography`, `navigationSkin`, `emptyState` and
  // `banner` are all no-ops because `verse-reader.css` pinned the canvas and the
  // editorial faces as fixed recipe identity. Only `accent` was ever live.
  //
  // The real Shape Contract now supersedes all eight for a BOUND archive, so
  // this legacy sheet is withdrawn exactly when the Studio becomes available —
  // the same rule Channel Hub uses. An UNBOUND archive keeps its legacy route
  // and working `accent` through `--rora-accent`. The command limits its editor
  // to that painted coordinate; hidden stored values survive. Two design surfaces
  // are therefore never offered at once, and none is removed before its
  // replacement exists.
  const legacyDesignRetired = isLegacyRecipeDesignRetired({
    recipeKey: "reader",
    descriptor: ctx?.recipeState?.design_studio,
    verseId: ctx?.verseId,
  });
  if (caps.design !== false && !legacyDesignRetired) {
    out.push({
      id: "reader:design",
      label: "Customize design",
      group: GROUP_KEYS.DESIGN,
      keywords: ["design", "theme", "palette", "accent", "appearance", "customize"],
      intent: "OPEN_DESIGN_CUSTOMIZE_SHEET",
      payload: { recipe: "reader", designControls: ["accent"] },
      enabled: true,
      requiredRole: "owner",
      requiredCapability: VERSE_CAPABILITY.SETTINGS_MANAGE,
      source: COMMAND_SOURCE.RECIPE,
      priority: 10,
      telemetryKey: "command.reader.design",
    });
  }

  // ── Stats (owner/mod) ───────────────────────────────────────────────────
  if (caps.stats !== false) {
    out.push({
      id: "reader:stats",
      label: "Open archive analytics",
      description: "Live analytics summary for the archive.",
      group: GROUP_KEYS.STATS,
      keywords: ["analytics", "stats", "metrics", "activity", "reads"],
      intent: "OPEN_COMMAND_PANEL",
      payload: { initialSection: "analytics" },
      enabled: true,
      requiredRole: "mod",
      requiredCapability: VERSE_CAPABILITY.ANALYTICS_VIEW,
      source: COMMAND_SOURCE.RECIPE,
      priority: 10,
      telemetryKey: "command.reader.stats",
    });
  }

  out.push(...buildDeclaredInviteCommands(ctx));
  // Stored declarations and the actor must both permit this intake.
  if (declaresControl(caps, 'reader:report-archive') && can(ctx.actor, VERSE_CAPABILITY.MODERATION_REPORT)) out.push({
    id: "reader:report-archive",
    label: "Report this archive",
    group: GROUP_KEYS.MODERATION,
    keywords: ["report", "flag", "archive", "verse"],
    intent: "OPEN_REPORT_TARGET_SHEET",
    payload: { target_type: "verse", contextLabel: "this archive" },
    enabled: true,
    requiredCapability: VERSE_CAPABILITY.MODERATION_REPORT,
    source: COMMAND_SOURCE.RECIPE,
    priority: 40,
    telemetryKey: "command.reader.report_archive",
  });

  return out;
}
