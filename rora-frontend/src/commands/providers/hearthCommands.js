// PHASE control-plane/command-provider-architecture — Hearth recipe provider.
//
// Hearth is a soft-presence Hybrid Club recipe: one warm room with an always-on
// prompt, a felt mood, presence traces, soft drops, and a host-pinned focus.
// Its runtime (hybridClubLoungeBlock.jsx) renders every primitive as an INLINE
// control inside `.v-hc-lounge`, NOT as verseNav action sheets — there is no
// `OPEN_SET_MOOD_SHEET` / `OPEN_WRITE_PROMPT_SHEET` reducer case (those recipe
// setup-checklist intents are scaffold strings only). So this provider is
// honest about the two ways a command can act:
//
//   • generic owner sheets that ARE wired (invite, design, setup, support,
//     diagnostics, analytics, audit, members, report) → their real intent.
//   • recipe primitives that live as inline controls → FOCUS_RUNTIME_REGION,
//     which scrolls the owner/member to the actual control in the room.
//
// Nothing here claims a deep action sheet that does not exist; nothing fires an
// unhandled intent that would silently no-op. Role gating follows the shared
// model in commandNormalize.filterByRole (owner > mod > member): owner-only
// commands carry requiredRole "owner", owner+mod commands carry "mod", and the
// panel renders insufficient-role commands DISABLED (with reason) rather than
// running them — so a member can never execute an owner control.

import { COMMAND_SOURCE } from "../commandTypes.js";
import { GROUP_KEYS } from "../commandGroups.js";
import { VERSE_CAPABILITY, VERSE_ROLE, can, resolveVerseActor } from "../verseAuthority.js";
import { buildInviteLinksCommand, buildInvitePeopleCommand } from "./inviteCommands.js";

const REGION = (region) => ({ intent: "FOCUS_RUNTIME_REGION", payload: { region, recipe: "hearth" } });

function disabled(reason) {
  return { enabled: false, disabledReason: reason, status: "disabled" };
}

function live(ctx) {
  return ctx?.liveRecipeState?.recipeKey === "hearth" ? ctx.liveRecipeState : null;
}

function promptGate(state) {
  if (!state?.prompt) return {};
  if (state.prompt.available === false) return disabled("Prompt Engine is unavailable right now.");
  if (state.prompt.exists === false) return disabled("No live prompt exists yet.");
  return {};
}

function moodGate(state) {
  if (!state?.mood) return {};
  if (state.mood.available === false) return disabled("Mood controls are unavailable right now.");
  return {};
}

function pinGate(state) {
  if (!state?.drops || !state?.prompt || !state?.traces) return {};
  if (state.drops.available === false) return disabled("Pinned Drop support is unavailable right now.");
  const hasPinCandidate =
    state.drops.hasPinnedDrop
      || Number(state.drops.count || 0) > 0
      || Number(state.prompt.responseCount || 0) > 0
      || Number(state.traces.count || 0) > 0;
  if (!hasPinCandidate) return disabled("No drop, answer, or trace is eligible to pin yet.");
  return {};
}

function dropsGate(state) {
  if (!state?.drops) return {};
  if (state.drops.available === false) return disabled("Soft drops are unavailable right now.");
  return {};
}

function stewardGate(state) {
  if (!state?.hostSteward) return {};
  if (state.hostSteward.available === false) return disabled("Host Steward is not available for this room yet.");
  return {};
}

export function buildCommands(ctx) {
  const out = [];
  const recipeLabel = ctx?.recipeLabel || "Hearth";
  const state = live(ctx);
  const actor = ctx?.actor || resolveVerseActor({ role: ctx?.role ?? null });
  const isOwner = actor.role === VERSE_ROLE.OWNER;
  // Every invite control resolves ONE capability, the same one the endpoint
  // resolves. While `verse.access.manage` is owner-exclusive this is exactly
  // `isOwner`; when the descriptor widens, these rows widen with it and no
  // provider has to be found and edited again.
  const canManageAccess = can(actor, VERSE_CAPABILITY.ACCESS_MANAGE);

  // ── Recipe controls — the room's primitives (inline focus intents) ──────────
  // "Go to" / participation commands: available to everyone in the room. The
  // owner gets the same focus target plus the inline manage affordances the
  // runtime already renders for canManage viewers.
  out.push({
    id:       "hearth:prompt",
    label:    "Go to the live prompt",
    description: "Jump to the room's always-on prompt to answer it or, as host, open/change it.",
    group:    GROUP_KEYS.RECIPE,
    keywords: ["prompt", "answer", "respond", "question", "ask", "manage prompt"],
    ...REGION("prompt"),
    source:   COMMAND_SOURCE.RECIPE,
    priority: 10,
    telemetryKey: "command.hearth.prompt",
    ...promptGate(state),
  });
  out.push({
    id:       "hearth:mood",
    label:    state?.mood?.exists === false ? "Set the room mood" : "Change the room mood",
    description: state?.mood?.exists === false
      ? "Open the mood band to set the room's first word + warmth."
      : "Open the mood band to set tonight's word + warmth.",
    group:    GROUP_KEYS.RECIPE,
    keywords: ["mood", "ambient", "warmth", "tone", "vibe"],
    ...REGION("ambient-band"),
    requiredRole: "mod",
    requiredCapability: VERSE_CAPABILITY.RECIPE_CONFIGURE,
    source:   COMMAND_SOURCE.RECIPE,
    priority: 20,
    telemetryKey: "command.hearth.mood",
    ...moodGate(state),
  });
  out.push({
    id:       "hearth:presence",
    label:    "Open Around Now (presence & traces)",
    description: "Jump to the presence rail to leave a check-in / wave / note, or pin a trace.",
    group:    GROUP_KEYS.RECIPE,
    keywords: ["trace", "presence", "around now", "check in", "wave", "note", "who is here"],
    ...REGION("presence"),
    source:   COMMAND_SOURCE.RECIPE,
    priority: 30,
    telemetryKey: "command.hearth.presence",
  });
  out.push({
    id:       "hearth:soft-composer",
    label:    "Drop a note or link",
    description: "Jump to the soft composer to leave a small note or link for the room.",
    group:    GROUP_KEYS.RECIPE,
    keywords: ["drop", "note", "link", "compose", "share", "soft composer"],
    ...REGION("soft-composer"),
    source:   COMMAND_SOURCE.RECIPE,
    priority: 40,
    telemetryKey: "command.hearth.soft_composer",
  });
  out.push({
    id:       "hearth:manage-drops",
    label:    "Manage recent drops",
    description: "Jump to the drop list to pin or hide member drops.",
    group:    GROUP_KEYS.RECIPE,
    keywords: ["drops", "manage", "pin", "hide", "moderate drops"],
    ...REGION("drop-list"),
    requiredRole: "mod",
    requiredCapability: VERSE_CAPABILITY.RECIPE_CONFIGURE,
    source:   COMMAND_SOURCE.RECIPE,
    priority: 50,
    telemetryKey: "command.hearth.manage_drops",
    ...dropsGate(state),
  });
  out.push({
    id:       "hearth:pinned-drop",
    label:    "Manage the pinned focus",
    description: "Jump to the host-pinned drop to change or unpin the room's focus.",
    group:    GROUP_KEYS.RECIPE,
    keywords: ["pin", "pinned", "focus", "unpin", "highlight"],
    ...REGION("pinned-drop"),
    requiredRole: "mod",
    requiredCapability: VERSE_CAPABILITY.RECIPE_CONFIGURE,
    source:   COMMAND_SOURCE.RECIPE,
    priority: 60,
    telemetryKey: "command.hearth.pinned_drop",
    ...pinGate(state),
  });
  out.push({
    id:       "hearth:host-steward",
    label:    "Open Host Steward",
    description: "Jump to the host panel: room health, setup progress, and support state.",
    group:    GROUP_KEYS.RECIPE,
    keywords: ["host", "steward", "health", "overview", "host steward"],
    ...REGION("host-steward"),
    requiredRole: "mod",
    requiredCapability: VERSE_CAPABILITY.RECIPE_CONFIGURE,
    source:   COMMAND_SOURCE.RECIPE,
    priority: 70,
    telemetryKey: "command.hearth.host_steward",
    ...stewardGate(state),
  });

  // ── Communication ───────────────────────────────────────────────────────────
  out.push({
    id:       "comms:invite",
    label:    "Invite people",
    description: `Share an invite to your ${recipeLabel}.`,
    group:    GROUP_KEYS.COMMUNICATION,
    keywords: ["invite", "share", "members", "link", "add people"],
    intent:   "OPEN_INVITE_SHEET",
    payload:  { recipe: "hearth" },
    enabled:  canManageAccess,
    requiredCapability: VERSE_CAPABILITY.ACCESS_MANAGE,
    source:   COMMAND_SOURCE.RECIPE,
    priority: 20,
    telemetryKey: "command.hearth.invite",
  });
  out.push(buildInvitePeopleCommand({ canManageAccess, recipeKey: "hearth" }));
  out.push(buildInviteLinksCommand({ canManageAccess, recipeKey: "hearth" }));
  out.push({
    id:       "comms:view-members",
    label:    "View members",
    group:    GROUP_KEYS.COMMUNICATION,
    keywords: ["members", "people", "roster", "who"],
    intent:   "OPEN_COMMAND_PANEL",
    payload:   { initialSection: "members" },
    enabled:  true,
    source:   COMMAND_SOURCE.RECIPE,
    priority: 40,
    telemetryKey: "command.hearth.view_members",
  });

  // ── Stats / Support ─────────────────────────────────────────────────────────
  if (ctx?.capabilities?.stats !== false) {
    out.push({
      id:       "stats:hearth",
      label:    "Open Hearth analytics",
      description: "Live analytics summary for the room.",
      group:    GROUP_KEYS.STATS,
      keywords: ["analytics", "stats", "metrics", "activity"],
      intent:   "OPEN_COMMAND_PANEL",
      payload:   { initialSection: "analytics" },
      enabled:  true,
      requiredRole: "mod",
      requiredCapability: VERSE_CAPABILITY.ANALYTICS_VIEW,
      source:   COMMAND_SOURCE.RECIPE,
      priority: 10,
      telemetryKey: "command.hearth.analytics",
    });
  }
  if (ctx?.capabilities?.support !== false) {
    // SHEET ELIMINATION — REMOVED. `support` is `not_applicable` in all
    // seven recipes by declaration, so this row was emitted in none of the
    // 194 frozen cases, and its destination sheet is deleted. Leaving the
    // definition behind would be the registered-but-unreachable defect
    // Phase 0a found, pointed at a handler that no longer exists.
  }

  // ── Moderation (member-available report) ────────────────────────────────────
  out.push({
    id:       "moderation:report-verse",
    label:    "Report this room",
    group:    GROUP_KEYS.MODERATION,
    keywords: ["report", "flag", "room", "verse"],
    intent:   "OPEN_REPORT_TARGET_SHEET",
    payload:  { target_type: "verse", contextLabel: "this room" },
    enabled:  true,
    source:   COMMAND_SOURCE.RECIPE,
    priority: 40,
    telemetryKey: "command.hearth.report_verse",
  });

  // ── Design (owner-only) ─────────────────────────────────────────────────────
  if (ctx?.capabilities?.design !== false) {
    out.push({
      id:       "design:customize",
      label:    "Customize design",
      group:    GROUP_KEYS.DESIGN,
      keywords: ["design", "theme", "customize", "palette", "appearance"],
      intent:   "OPEN_DESIGN_CUSTOMIZE_SHEET",
      payload:  {},
      enabled:  isOwner,
      requiredRole: "owner",
      requiredCapability: VERSE_CAPABILITY.SETTINGS_MANAGE,
      source:   COMMAND_SOURCE.RECIPE,
      priority: 10,
      telemetryKey: "command.hearth.design_customize",
    });
    out.push({
      id:       "design:reset",
      label:    "Reset design to variant default",
      group:    GROUP_KEYS.DESIGN,
      keywords: ["reset", "design", "default", "variant"],
      intent:   "RESET_DESIGN_TO_DEFAULT",
      payload:  {},
      enabled:  isOwner,
      requiredRole: "owner",
      requiredCapability: VERSE_CAPABILITY.SETTINGS_MANAGE,
      source:   COMMAND_SOURCE.RECIPE,
      priority: 20,
      telemetryKey: "command.hearth.design_reset",
    });
  }

  // ── Setup (owner-only) ──────────────────────────────────────────────────────
  if (ctx?.capabilities?.setup !== false) {
    out.push({
      id:       "setup:open-checklist",
      label:    "Open setup checklist",
      description: "Walk the first-run steps for your Hearth.",
      group:    GROUP_KEYS.SETUP,
      keywords: ["setup", "onboarding", "checklist", "tasks", "first run"],
      intent:   "OPEN_COMMAND_PANEL",
      payload:  { initialSection: "setup" },
      enabled:  isOwner,
      requiredRole: "owner",
      requiredCapability: VERSE_CAPABILITY.SETTINGS_MANAGE,
      source:   COMMAND_SOURCE.RECIPE,
      priority: 10,
      telemetryKey: "command.hearth.setup_checklist",
    });
  }

  // ── Diagnostics / Audit (owner-only) ────────────────────────────────────────
  if (ctx?.capabilities?.diagnostics !== false) {
    out.push({
      id:       "diagnostics:recipe",
      label:    "Open recipe diagnostics",
      description: "Read-only snapshot of the client recipe runtime (no secrets).",
      group:    GROUP_KEYS.DIAGNOSTICS,
      keywords: ["diagnostics", "recipe", "debug", "runtime"],
      intent:   "OPEN_COMMAND_PANEL",
      payload:   { initialSection: "diagnostics" },
      enabled:  isOwner,
      requiredRole: "owner",
      requiredCapability: VERSE_CAPABILITY.DIAGNOSTICS_VIEW,
      source:   COMMAND_SOURCE.RECIPE,
      priority: 90,
      telemetryKey: "command.hearth.recipe_diagnostics",
    });
    out.push({
      id:       "audit:history",
      label:    "Open audit history",
      description: "Recent verse-scoped audit events.",
      group:    GROUP_KEYS.DIAGNOSTICS,
      keywords: ["audit", "history", "events", "trail"],
      intent:   "OPEN_COMMAND_PANEL",
      payload:   { initialSection: "diagnostics" },
      enabled:  isOwner,
      requiredRole: "owner",
      requiredCapability: VERSE_CAPABILITY.DIAGNOSTICS_VIEW,
      source:   COMMAND_SOURCE.RECIPE,
      priority: 95,
      telemetryKey: "command.hearth.audit_history",
    });
  }

  return out;
}
