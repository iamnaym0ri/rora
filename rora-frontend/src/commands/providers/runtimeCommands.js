// PHASE 11UX command-panel-upgrade — Runtime + context provider.
//
// Reads live runtime fields off the verse context and emits commands that
// react to right-now state — e.g. surface a "Mark all channels read"
// command when any unread counters are non-zero. Today the unread store
// is per-channel, so this provider stays small. parking2 §3.2 leaves room
// to expand into stats/moderation badges driven by recipeState.

import { COMMAND_SOURCE, COMMAND_STATUS } from "../commandTypes.js";
import { GROUP_KEYS } from "../commandGroups.js";

export function buildCommands(ctx) {
  const out = [];
  const { recipeState, role, capabilities = {} } = ctx || {};
  const isOwner = String(role || "").toLowerCase() === "owner";

  // DS-R4: the server-issued descriptor is the only way this command exists.
  // A client role label, recipe key, manifest flag, or legacy switch cannot
  // synthesize it. Every Studio route still reauthorizes after launch.
  const studio = recipeState?.design_studio;
  if (
    studio?.status === "available"
    && studio?.owner === "design_studio"
    && studio?.intent?.type === "OPEN_DESIGN_STUDIO"
    && Number.isSafeInteger(Number(studio.intent.verseId))
    && Number(studio.intent.verseId) > 0
    && typeof studio?.binding?.contractHash === "string"
  ) {
    out.push({
      id: "design:studio",
      label: "Open Design Studio",
      description: "Preview and apply this Verse’s authorized visual contract.",
      group: GROUP_KEYS.DESIGN,
      keywords: ["design", "appearance", "theme", "studio"],
      intent: "OPEN_DESIGN_STUDIO",
      payload: { descriptor: studio },
      enabled: true,
      requiredRole: "owner",
      status: COMMAND_STATUS.LIVE,
      source: COMMAND_SOURCE.RUNTIME,
      priority: 1,
      telemetryKey: "command.runtime.design_studio",
    });
  }

  // Setup tasks badge — when the recipe carries pending setup tasks,
  // surface a one-tap entry so owners can complete onboarding from the
  // panel. Members never see this (setup is owner-scoped).
  const setupTasks = Array.isArray(recipeState?.setup_tasks) ? recipeState.setup_tasks : [];
  const pendingSetup = setupTasks.filter((t) => !t?.completed && !t?.done).length;
  if (isOwner && pendingSetup > 0 && capabilities.setup !== false) {
    out.push({
      id:       "runtime:setup-progress",
      label:    `Continue setup (${pendingSetup} remaining)`,
      group:    GROUP_KEYS.SETUP,
      keywords: ["setup", "onboarding", "checklist", "pending"],
      intent:   "OPEN_OWNER_SETUP",
      payload:  {},
      enabled:  true,
      requiredRole: "owner",
      badge:    pendingSetup,
      status:   COMMAND_STATUS.LIVE,
      source:   COMMAND_SOURCE.RUNTIME,
      priority: 5,
      telemetryKey: "command.runtime.setup_pending",
    });
  }

  return out;
}
