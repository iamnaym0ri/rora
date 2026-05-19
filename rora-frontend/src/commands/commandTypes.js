// PHASE 11UX command-panel-upgrade — Shared command type constants.
//
// Recipes/providers reference these instead of stringly-typed badges so a
// rename in one place doesn't silently break the panel's source/role/status
// rendering. The runtime treats unknown source/role/status values as
// "absent" — the panel never throws on a malformed provider.

export const COMMAND_SOURCE = Object.freeze({
  GLOBAL:    "global",
  ARCHETYPE: "archetype",
  RECIPE:    "recipe",
  MANIFEST:  "manifest",
  RUNTIME:   "runtime",
  CONTEXT:   "context",
});

export const COMMAND_ROLE = Object.freeze({
  OWNER:  "owner",
  MOD:    "mod",
  MEMBER: "member",
});

export const COMMAND_STATUS = Object.freeze({
  LIVE:       "live",
  DISABLED:   "disabled",
  DEGRADED:   "degraded",
  DEFERRED:   "deferred",
});

export const COMMAND_DEFAULTS = Object.freeze({
  source:    COMMAND_SOURCE.RECIPE,
  enabled:   true,
  visible:   true,
  priority:  50,
  danger:    false,
  requiresConfirmation: false,
});
