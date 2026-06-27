// PHASE control-plane/command-provider-architecture — Reader recipe provider.
//
// Reader (editorial_journal.reader) is a quiet publishing archive. Its runtime
// (readerArchiveBlock.jsx) renders every primitive INLINE inside the `.rd`
// surface — there is no chat/board/discovery/gathering control to expose, and
// most archive actions (new work, references, topics, feature, about/profile,
// setup) live as in-surface views rather than verseNav action sheets. So this
// provider bridges those archive actions through a single honest intent —
// `READER_RUNTIME_ACTION` — which verseNav.jsx forwards to the archive block as
// a `rora:reader-action` window event. Generic owner sheets that ARE wired
// (share, design, setup, stats, report) fire their real intent directly.
//
// Nothing here exposes communication/rooms/channels/chat/gathering/discovery —
// the compiler disables those capabilities for Reader, and this provider mirrors
// that. Role gating follows the shared model in commandNormalize.filterByRole.

import { COMMAND_SOURCE } from "../commandTypes.js";
import { GROUP_KEYS } from "../commandGroups.js";

// Archive actions handled by the readerArchiveBlock via the window-event bridge.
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
    source: COMMAND_SOURCE.RECIPE,
    priority: 10,
    telemetryKey: "command.reader.new_work",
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
      source: COMMAND_SOURCE.RECIPE,
      priority: 30,
      telemetryKey: "command.reader.add_reference",
    });
  }
  out.push({
    id: "reader:manage-topics",
    label: "Manage topics",
    description: "Review the archive's topics and how works are filed.",
    group: GROUP_KEYS.RECIPE,
    keywords: ["topics", "categories", "organize", "filter", "sections"],
    ...ARCHIVE("manage-topics"),
    enabled: true,
    requiredRole: "owner",
    source: COMMAND_SOURCE.RECIPE,
    priority: 40,
    telemetryKey: "command.reader.manage_topics",
  });
  out.push({
    id: "reader:feature-work",
    label: "Feature a work",
    description: "Go to the works index to pin a work that should define the archive.",
    group: GROUP_KEYS.RECIPE,
    keywords: ["feature", "pin", "highlight", "important", "spotlight"],
    ...ARCHIVE("feature-work"),
    enabled: true,
    requiredRole: "mod",
    source: COMMAND_SOURCE.RECIPE,
    priority: 50,
    telemetryKey: "command.reader.feature_work",
  });
  out.push({
    id: "reader:edit-profile",
    label: "Edit archive about / author",
    description: "Open the About section: archive description and curator identity.",
    group: GROUP_KEYS.RECIPE,
    keywords: ["about", "profile", "author", "bio", "curator", "description"],
    ...ARCHIVE("edit-profile"),
    enabled: true,
    requiredRole: "owner",
    source: COMMAND_SOURCE.RECIPE,
    priority: 60,
    telemetryKey: "command.reader.edit_profile",
  });
  if (caps.setup !== false) {
    out.push({
      id: "reader:view-setup",
      label: "Open setup checklist",
      description: "Walk the first-run steps for your Reader archive.",
      group: GROUP_KEYS.SETUP,
      keywords: ["setup", "onboarding", "checklist", "tasks", "first run", "start"],
      ...ARCHIVE("view-setup"),
      enabled: true,
      requiredRole: "owner",
      source: COMMAND_SOURCE.RECIPE,
      priority: 10,
      telemetryKey: "command.reader.view_setup",
    });
  }

  // ── Share (everyone) ────────────────────────────────────────────────────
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

  // ── Design (owner-only) ─────────────────────────────────────────────────
  if (caps.design !== false) {
    out.push({
      id: "reader:design",
      label: "Customize design",
      group: GROUP_KEYS.DESIGN,
      keywords: ["design", "theme", "palette", "accent", "appearance", "customize"],
      intent: "OPEN_DESIGN_CUSTOMIZE_SHEET",
      payload: { recipe: "reader" },
      enabled: true,
      requiredRole: "owner",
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
      intent: "OPEN_VERSE_STATS_SHEET",
      payload: { feature: "verse_stats", recipe: "reader" },
      enabled: true,
      requiredRole: "mod",
      source: COMMAND_SOURCE.RECIPE,
      priority: 10,
      telemetryKey: "command.reader.stats",
    });
  }

  // ── Moderation (member-available report) ────────────────────────────────
  out.push({
    id: "reader:report-archive",
    label: "Report this archive",
    group: GROUP_KEYS.MODERATION,
    keywords: ["report", "flag", "archive", "verse"],
    intent: "OPEN_REPORT_TARGET_SHEET",
    payload: { target_type: "verse", contextLabel: "this archive" },
    enabled: true,
    source: COMMAND_SOURCE.RECIPE,
    priority: 40,
    telemetryKey: "command.reader.report_archive",
  });

  return out;
}
