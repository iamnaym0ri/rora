// PHASE 4 commands/setup/resource-pack — Showcase Wall recipe provider.
//
// Showcase Wall (gallery_showcase.showcase_wall) is a full-bleed gallery surface
// (showcaseWallBlock.jsx) that renders every owner workflow INLINE — adding a
// work, the wall/works/sets sections, the materials shelf, share, and the setup
// strip all live as in-surface views, not verseNav action sheets. So, exactly
// like the Reader provider, this bridges those surface actions through a single
// honest intent — `SHOWCASE_RUNTIME_ACTION` — which verseNav.jsx forwards to the
// mounted wall as a `rora:showcase-action` window event. The block already
// listens for that event and switches its own view; if the wall isn't mounted
// (wrong route) the event simply no-ops.
//
// Only the SEVEN actions the block actually handles are exposed
// (new-work / open-works / open-sets / open-materials / add-material /
// share-wall / view-setup) — nothing here fabricates a toast-only success or an
// action with no runtime handler. `add-material` reuses the Resource Core flow:
// the block maps it to the Command Panel Resources "create" path.
//
// Role gating follows the shared model in commandNormalize.filterByRole: the
// owner-workflow commands (new work / add material / setup) declare a
// requiredRole and are shown disabled to lower roles; the open/share commands
// are safe for members and visitors. No parallel permission system is invented.

import { COMMAND_SOURCE } from "../commandTypes.js";
import { GROUP_KEYS } from "../commandGroups.js";
import { VERSE_CAPABILITY, can } from "../verseAuthority.js";
import { declaresControl } from '../governanceDeclaration.js';
import { buildDeclaredInviteCommands } from './inviteCommands.js';

// Wall actions handled by showcaseWallBlock via the window-event bridge. Every
// `action` value here MUST match a case in the block's `rora:showcase-action`
// handler — keep this list in lockstep with that switch (no fake actions).
const WALL = (action, extra = {}) => ({
  intent: "SHOWCASE_RUNTIME_ACTION",
  payload: { action, recipe: "showcase_wall", source: "command-panel", ...extra },
});

export function buildCommands(ctx) {
  const out = [];
  const caps = ctx?.capabilities || {};

  // ── Owner workflow — add a new work ──────────────────────────────────────
  out.push({
    id: "showcase:new-work",
    label: "Add a new work",
    description: "Open the work composer to hang a new piece — image, title, and statement.",
    group: GROUP_KEYS.RECIPE,
    keywords: ["new", "work", "add", "publish", "compose", "piece", "image", "post", "hang"],
    ...WALL("new-work"),
    enabled: true,
    requiredRole: "owner",
    requiredCapability: VERSE_CAPABILITY.CONTENT_PUBLISH,
    source: COMMAND_SOURCE.RECIPE,
    priority: 10,
    telemetryKey: "command.showcase.new_work",
  });

  out.push({
    id: "showcase:edit-statement", label: "Edit wall statement",
    description: "Introduce this gallery without changing its official Verse name.",
    group: GROUP_KEYS.RECIPE, keywords: ["statement", "identity", "about", "tagline"],
    ...WALL("edit-statement"), enabled: true, requiredRole: "owner",
    requiredCapability: VERSE_CAPABILITY.SETTINGS_MANAGE, source: COMMAND_SOURCE.RECIPE,
    priority: 15, telemetryKey: "command.showcase.edit_statement",
  });

  // ── Navigate the wall (everyone — visitor/member safe) ───────────────────
  out.push({
    id: "showcase:open-works",
    label: "Open the works",
    description: "Jump to every framed work hung on the wall.",
    group: GROUP_KEYS.RECIPE,
    keywords: ["works", "wall", "grid", "pieces", "gallery", "browse", "view"],
    ...WALL("open-works"),
    enabled: true,
    source: COMMAND_SOURCE.RECIPE,
    priority: 20,
    telemetryKey: "command.showcase.open_works",
  });
  out.push({
    id: "showcase:open-sets",
    label: "Open series",
    // A series is a bounded label on each work, not a room, board, or
    // separately-managed collection. The action key stays `open-sets` so the
    // seven bounded Command actions are unchanged; only the false promise goes.
    description: "Jump to the works grouped by series name.",
    group: GROUP_KEYS.RECIPE,
    keywords: ["series", "sets", "groups", "grouping"],
    ...WALL("open-sets"),
    enabled: true,
    source: COMMAND_SOURCE.RECIPE,
    priority: 30,
    telemetryKey: "command.showcase.open_sets",
  });
  out.push({
    id: "showcase:open-materials",
    label: "Open materials",
    description: "Jump to the press notes, files, links, and credits that support this wall.",
    group: GROUP_KEYS.RECIPE,
    keywords: ["materials", "press", "kit", "files", "links", "credits", "resources", "shelf"],
    ...WALL("open-materials"),
    enabled: true,
    source: COMMAND_SOURCE.RECIPE,
    priority: 40,
    telemetryKey: "command.showcase.open_materials",
  });

  // ── Owner workflow — add a material (reuses Resource Core) ────────────────
  // The block maps `add-material` to the Command Panel Resources "create" flow,
  // so this is an honest reuse of the existing Resource Core path (no new scope).
  if (caps.resources !== false) {
    out.push({
      id: "showcase:add-material",
      label: "Add a material",
      description: "Add a press note, file, link, or credits doc to this wall's materials (opens the resource library).",
      group: GROUP_KEYS.RESOURCES,
      keywords: ["add", "material", "resource", "press", "note", "file", "link", "credits", "pdf"],
      intent: "OPEN_COMMAND_PANEL",
      payload: { initialSection: "resources", resourceAction: "create" },
      enabled: true,
      requiredRole: "mod",
      requiredCapability: VERSE_CAPABILITY.RESOURCES_MANAGE,
      source: COMMAND_SOURCE.RECIPE,
      priority: 50,
      telemetryKey: "command.showcase.add_material",
    });
  }

  // ── Share (everyone) ─────────────────────────────────────────────────────
  if (ctx?.recipeState?.capabilities?.canShare === true) {
    out.push({
      id: "showcase:share-wall",
      label: "Share this wall",
      description: "Copy a link to this gallery wall to invite visitors.",
      group: GROUP_KEYS.NAVIGATION,
      keywords: ["share", "link", "copy", "invite", "wall", "gallery", "url"],
      ...WALL("share-wall"),
      enabled: true,
      source: COMMAND_SOURCE.RECIPE,
      priority: 60,
      telemetryKey: "command.showcase.share_wall",
  });
  }

  // ── Setup (owner-only) ───────────────────────────────────────────────────
  if (caps.setup !== false) {
    out.push({
      id: "showcase:view-setup",
      label: "Open setup checklist",
      description: "Reveal the first-run steps for hanging your Showcase Wall.",
      group: GROUP_KEYS.SETUP,
      keywords: ["setup", "onboarding", "checklist", "tasks", "first run", "start", "hang"],
      intent: "OPEN_COMMAND_PANEL",
      payload: { initialSection: "setup" },
      enabled: true,
      requiredRole: "owner",
      requiredCapability: VERSE_CAPABILITY.SETTINGS_MANAGE,
      source: COMMAND_SOURCE.RECIPE,
      priority: 10,
      telemetryKey: "command.showcase.view_setup",
    });
  }

  out.push(...buildDeclaredInviteCommands(ctx));
  if (declaresControl(caps, 'showcase:report-wall') && can(ctx.actor, VERSE_CAPABILITY.MODERATION_REPORT)) out.push({
    id: 'showcase:report-wall', label: 'Report this wall',
    group: GROUP_KEYS.MODERATION, keywords: ['report', 'flag', 'wall', 'verse'],
    intent: 'OPEN_REPORT_TARGET_SHEET', payload: { target_type: 'verse', contextLabel: 'this wall' },
    enabled: true, requiredCapability: VERSE_CAPABILITY.MODERATION_REPORT,
    source: COMMAND_SOURCE.RECIPE, priority: 40, telemetryKey: 'command.showcase.report_wall',
  });
  return out;
}
