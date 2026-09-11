// PHASE control-plane/command-provider-architecture — Open Hours recipe provider.
//
// Open Hours is the scheduled-ritual Hybrid Club recipe: one room that opens on
// a cadence with a live countdown, gathers responses, archives closed rituals,
// tracks a participation streak, and lets the host feature a response. Like
// Hearth, its runtime (hybridClubLoungeBlock → OpenHoursToday) renders every
// control INLINE inside `.v-hc-lounge`; there is no verseNav action sheet for
// cadence/ritual/archive (the OPEN_EDIT_CADENCE_SHEET / OPEN_TODAY_RITUAL setup
// intents are scaffold strings, not reducer cases).
//
// So this provider keeps two honest action shapes:
//   • generic owner sheets that ARE wired → their real intent.
//   • cadence/ritual/archive/streak/featured primitives → FOCUS_RUNTIME_REGION,
//     scrolling to the live inline control (where the real mutation buttons —
//     Start now / Pause / Resume / Skip / Feature — already live). The panel
//     never directly fires an unconfirmed cadence mutation.
//
// Truth constraints (parking §9): we do NOT claim recurring scheduler
// automation is active or that reminder sends have happened. The
// support-status sheet reflects whatever the live `supportState` reports; no
// command asserts scheduler/reminder completion.
// Live cadence/ritual existence is NOT available in the command context (the
// recipeState endpoint is channel-hub-shaped), so state-conditional disabling
// (e.g. "disabled if no cadence") is deferred — the focused region itself shows
// the honest empty/create state. Role gating uses the shared owner>mod>member
// model; insufficient-role commands render disabled, never runnable.

import { COMMAND_SOURCE } from "../commandTypes.js";
import { GROUP_KEYS } from "../commandGroups.js";
import { VERSE_CAPABILITY, VERSE_ROLE, can, resolveVerseActor } from "../verseAuthority.js";
import { buildInviteLinksCommand, buildInvitePeopleCommand } from "./inviteCommands.js";

const REGION = (region) => ({ intent: "FOCUS_RUNTIME_REGION", payload: { region, recipe: "open_hours" } });

function disabled(reason) {
  return { enabled: false, disabledReason: reason, status: "disabled" };
}

function live(ctx) {
  return ctx?.liveRecipeState?.recipeKey === "open_hours" ? ctx.liveRecipeState : null;
}

function ritualGate(state) {
  if (!state?.liveRitual) return {};
  if (state.liveRitual.available === false) return disabled("Open Hours ritual state is unavailable right now.");
  if (state.liveRitual.exists === false) return disabled("No ritual is live right now.");
  return {};
}

function cadenceGate(state, { allowCreate = false } = {}) {
  if (!state?.cadence) return {};
  if (state.cadence.available === false) return disabled("Cadence support is unavailable right now.");
  if (state.cadence.exists === false && !allowCreate) return disabled("Create a ritual schedule before using this control.");
  return {};
}

function featureGate(state) {
  if (!state?.liveRitual && !state?.prompt) return {};
  if (state?.liveRitual?.available === false || state?.prompt?.available === false) {
    return disabled("Ritual responses are unavailable right now.");
  }
  if (state?.liveRitual?.exists === false) return disabled("No live ritual is available to feature from.");
  if (Number(state?.prompt?.responseCount || 0) <= 0) return disabled("No ritual responses are available to feature yet.");
  return {};
}

function archiveGate(state) {
  if (!state?.archive) return {};
  if (state.archive.available === false) return disabled("Archive support is unavailable right now.");
  if (!state.archive.hasItems) return disabled("No closed rituals are in the archive yet.");
  return {};
}

function streakGate(state) {
  if (!state?.streak) return {};
  if (state.streak.available === false) return disabled("Streak/rhythm support is unavailable right now.");
  if (!state.streak.exists) return disabled("No ritual participation rhythm exists yet.");
  return {};
}

function featuredGate(state) {
  if (!state?.featuredResponse) return {};
  if (state.featuredResponse.available === false) return disabled("Featured response support is unavailable right now.");
  if (!state.featuredResponse.exists) return disabled("No response is featured yet.");
  return {};
}

export function buildCommands(ctx) {
  const out = [];
  const recipeLabel = ctx?.recipeLabel || "Open Hours";
  const state = live(ctx);
  const actor = ctx?.actor || resolveVerseActor({ role: ctx?.role ?? null });
  const isOwner = actor.role === VERSE_ROLE.OWNER;
  // Every invite control resolves ONE capability, the same one the endpoint
  // resolves. While `verse.access.manage` is owner-exclusive this is exactly
  // `isOwner`; when the descriptor widens, these rows widen with it and no
  // provider has to be found and edited again.
  const canManageAccess = can(actor, VERSE_CAPABILITY.ACCESS_MANAGE);
  const hasCadence = state?.cadence?.exists === true;
  const cadenceStatus = String(state?.cadence?.status || "").toLowerCase();
  const broadcastMode = state?.broadcast?.mode ? String(state.broadcast.mode).toLowerCase() : null;

  // ── Recipe controls — ritual + cadence + archive (inline focus intents) ─────
  out.push({
    id:       "openhours:ritual",
    label:    "Go to today's ritual",
    description: "Jump to the live ritual to answer it (and see the countdown).",
    group:    GROUP_KEYS.RECIPE,
    keywords: ["ritual", "today", "live", "respond", "answer", "countdown"],
    ...REGION("ritual"),
    source:   COMMAND_SOURCE.RECIPE,
    priority: 10,
    telemetryKey: "command.open_hours.ritual",
    ...ritualGate(state),
  });
  out.push({
    id:       "openhours:edit-cadence",
    label:    state?.cadence?.exists === false ? "Create ritual schedule" : "Edit the ritual schedule",
    description: state?.cadence?.exists === false
      ? "Open the cadence controls to create when the room meets."
      : "Open the cadence controls to set or change when the room meets.",
    group:    GROUP_KEYS.RECIPE,
    keywords: ["cadence", "schedule", "edit", "recurrence", "hours", "open time"],
    ...REGION("cadence-controls"),
    enabled:  isOwner,
    requiredRole: "owner",
    requiredCapability: VERSE_CAPABILITY.RECIPE_CONFIGURE,
    source:   COMMAND_SOURCE.RECIPE,
    priority: 20,
    telemetryKey: "command.open_hours.edit_cadence",
    ...cadenceGate(state, { allowCreate: true }),
  });
  out.push({
    id:       "openhours:start-now",
    label:    "Start a ritual now",
    description: "Open the cadence controls and start a live ritual immediately.",
    group:    GROUP_KEYS.RECIPE,
    keywords: ["start", "open now", "force open", "go live", "now"],
    ...REGION("cadence-controls"),
    enabled:  isOwner,
    requiredRole: "owner",
    requiredCapability: VERSE_CAPABILITY.RECIPE_CONFIGURE,
    source:   COMMAND_SOURCE.RECIPE,
    priority: 30,
    telemetryKey: "command.open_hours.start_now",
    ...cadenceGate(state),
  });
  out.push({
    id:       "openhours:cadence-lifecycle",
    label:    cadenceStatus === "paused" ? "Resume the ritual cadence" : (hasCadence ? "Pause or skip the cadence" : "Pause, resume, or skip the cadence"),
    description: cadenceStatus === "paused"
      ? "Open the cadence controls to resume scheduled rituals."
      : "Open the cadence controls to pause, resume, or skip the next ritual.",
    group:    GROUP_KEYS.RECIPE,
    keywords: ["pause", "resume", "skip", "cadence", "stop", "next ritual"],
    ...REGION("cadence-controls"),
    enabled:  isOwner,
    requiredRole: "owner",
    requiredCapability: VERSE_CAPABILITY.RECIPE_CONFIGURE,
    source:   COMMAND_SOURCE.RECIPE,
    priority: 40,
    telemetryKey: "command.open_hours.cadence_lifecycle",
    ...cadenceGate(state),
  });
  out.push({
    id:       "openhours:feature-response",
    label:    "Feature a ritual response",
    description: "Jump to the live ritual; use the sparkle beside an answer to feature it.",
    group:    GROUP_KEYS.RECIPE,
    keywords: ["feature", "highlight", "response", "answer", "sparkle"],
    ...REGION("ritual"),
    requiredRole: "mod",
    requiredCapability: VERSE_CAPABILITY.RECIPE_CONFIGURE,
    source:   COMMAND_SOURCE.RECIPE,
    priority: 50,
    telemetryKey: "command.open_hours.feature_response",
    ...featureGate(state),
  });
  out.push({
    id:       "openhours:this-week",
    label:    "View This Week",
    description: "Jump to the weekly cadence strip.",
    group:    GROUP_KEYS.RECIPE,
    keywords: ["this week", "week", "schedule", "cadence strip"],
    ...REGION("this-week"),
    source:   COMMAND_SOURCE.RECIPE,
    priority: 60,
    telemetryKey: "command.open_hours.this_week",
  });
  out.push({
    id:       "openhours:archive",
    label:    "View the archive",
    description: "Jump to closed rituals — the room's memory.",
    group:    GROUP_KEYS.RECIPE,
    keywords: ["archive", "history", "past", "closed", "memory"],
    ...REGION("archive"),
    source:   COMMAND_SOURCE.RECIPE,
    priority: 70,
    telemetryKey: "command.open_hours.archive",
    ...archiveGate(state),
  });
  out.push({
    id:       "openhours:streak",
    label:    "View streak / rhythm",
    description: "Jump to the participation rhythm panel.",
    group:    GROUP_KEYS.RECIPE,
    keywords: ["streak", "rhythm", "participation", "run"],
    ...REGION("streak-state"),
    source:   COMMAND_SOURCE.RECIPE,
    priority: 80,
    telemetryKey: "command.open_hours.streak",
    ...streakGate(state),
  });
  out.push({
    id:       "openhours:featured",
    label:    "View featured response",
    description: "Jump to the host-featured response.",
    group:    GROUP_KEYS.RECIPE,
    keywords: ["featured", "highlight", "host pick"],
    ...REGION("featured-response"),
    source:   COMMAND_SOURCE.RECIPE,
    priority: 85,
    telemetryKey: "command.open_hours.featured",
    ...featuredGate(state),
  });
  out.push({
    id:       "openhours:broadcast",
    label:    "View broadcast sampling",
    description: "Visible when the room runs in broadcast mode — jump to the sampled responses.",
    group:    GROUP_KEYS.RECIPE,
    keywords: ["broadcast", "sampling", "sample", "responses"],
    ...REGION("broadcast-sampling"),
    source:   COMMAND_SOURCE.RECIPE,
    priority: 88,
    telemetryKey: "command.open_hours.broadcast",
    visible:  broadcastMode == null || broadcastMode === "broadcast",
    ...(state?.broadcast?.available === false ? disabled("Broadcast sampling is unavailable right now.") : {}),
  });

  // ── Communication ───────────────────────────────────────────────────────────
  out.push({
    id:       "comms:invite",
    label:    "Invite people",
    description: `Share an invite to your ${recipeLabel}.`,
    group:    GROUP_KEYS.COMMUNICATION,
    keywords: ["invite", "share", "members", "link", "add people"],
    intent:   "OPEN_INVITE_SHEET",
    payload:  { recipe: "open_hours" },
    enabled:  canManageAccess,
    requiredCapability: VERSE_CAPABILITY.ACCESS_MANAGE,
    source:   COMMAND_SOURCE.RECIPE,
    priority: 20,
    telemetryKey: "command.open_hours.invite",
  });
  out.push(buildInvitePeopleCommand({ canManageAccess, recipeKey: "open_hours" }));
  out.push(buildInviteLinksCommand({ canManageAccess, recipeKey: "open_hours" }));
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
    telemetryKey: "command.open_hours.view_members",
  });

  // ── Stats / Support ─────────────────────────────────────────────────────────
  if (ctx?.capabilities?.stats !== false) {
    out.push({
      id:       "stats:open-hours",
      label:    "Open Open Hours analytics",
      description: "Live analytics summary for the room.",
      group:    GROUP_KEYS.STATS,
      keywords: ["analytics", "stats", "metrics", "activity", "responses"],
      intent:   "OPEN_COMMAND_PANEL",
      payload:   { initialSection: "analytics" },
      enabled:  true,
      requiredRole: "mod",
      requiredCapability: VERSE_CAPABILITY.ANALYTICS_VIEW,
      source:   COMMAND_SOURCE.RECIPE,
      priority: 10,
      telemetryKey: "command.open_hours.analytics",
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
    telemetryKey: "command.open_hours.report_verse",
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
      telemetryKey: "command.open_hours.design_customize",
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
      telemetryKey: "command.open_hours.design_reset",
    });
  }

  // ── Setup (owner-only) ──────────────────────────────────────────────────────
  if (ctx?.capabilities?.setup !== false) {
    out.push({
      id:       "setup:open-checklist",
      label:    "Open setup checklist",
      description: "Walk the first-run steps for your Open Hours.",
      group:    GROUP_KEYS.SETUP,
      keywords: ["setup", "onboarding", "checklist", "tasks", "first run"],
      intent:   "OPEN_COMMAND_PANEL",
      payload:  { initialSection: "setup" },
      enabled:  isOwner,
      requiredRole: "owner",
      requiredCapability: VERSE_CAPABILITY.SETTINGS_MANAGE,
      source:   COMMAND_SOURCE.RECIPE,
      priority: 10,
      telemetryKey: "command.open_hours.setup_checklist",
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
      telemetryKey: "command.open_hours.recipe_diagnostics",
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
      telemetryKey: "command.open_hours.audit_history",
    });
  }

  return out;
}
