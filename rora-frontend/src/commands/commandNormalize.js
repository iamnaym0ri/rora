// PHASE 11UX command-panel-upgrade — Normalize / dedupe / sort helpers.
//
// Providers return commands in a loose shape (id + label + intent at minimum);
// `normalizeCommand` fills the rest of the contract so the panel/UI can rely
// on every field. Dedupe is "later-source wins" so recipes can override the
// archetype baseline by re-emitting the same `id`.

import {
  COMMAND_DEFAULTS,
  COMMAND_SOURCE,
  COMMAND_STATUS,
} from "./commandTypes.js";
import { LEGACY_GROUP_LABEL_TO_KEY } from "./commandGroups.js";
import {
  authorize,
  authorizeRequiredRole,
  capabilityState,
  denialMessage,
  isKnownCapability,
  resolveVerseActor,
  CAPABILITY_STATE,
} from "./verseAuthority.js";

function isString(v) { return typeof v === "string"; }
function nonEmpty(s) { return isString(s) && s.trim().length > 0; }

function resolveGroupKey(group) {
  if (!group) return "other";
  if (isString(group)) {
    const direct = group.trim().toLowerCase();
    if (direct && LEGACY_GROUP_LABEL_TO_KEY[group]) return LEGACY_GROUP_LABEL_TO_KEY[group];
    return direct || "other";
  }
  return "other";
}

function deriveStatus(raw) {
  if (raw && nonEmpty(raw.status)) return String(raw.status).toLowerCase();
  if (raw && raw.enabled === false) return COMMAND_STATUS.DISABLED;
  return COMMAND_STATUS.LIVE;
}

export function normalizeCommand(raw) {
  if (!raw || typeof raw !== "object" || !nonEmpty(raw.id)) return null;
  const enabled = raw.enabled !== false;
  const groupKey = resolveGroupKey(raw.group ?? raw.groupKey);
  return {
    id:                  String(raw.id),
    label:               isString(raw.label) ? raw.label : String(raw.id),
    description:         isString(raw.description) ? raw.description : null,
    group:               groupKey,
    groupLabel:          isString(raw.groupLabel) ? raw.groupLabel : (isString(raw.group) ? raw.group : null),
    keywords:            Array.isArray(raw.keywords) ? raw.keywords.filter(nonEmpty) : [],
    intent:              isString(raw.intent) ? raw.intent : null,
    payload:             raw.payload && typeof raw.payload === "object" ? raw.payload : {},
    enabled,
    disabledReason:      isString(raw.disabledReason) && raw.disabledReason.trim() ? raw.disabledReason : null,
    visible:             raw.visible !== false,
    requiredRole:        isString(raw.requiredRole) ? raw.requiredRole.toLowerCase() : null,
    // PHASE 1 — a row may name the capability it needs instead of a role
    // string. `requiredCapability` is the exact gate; `requiredRole` is the
    // legacy approximation kept for rows Phase 4 has not yet converted.
    requiredCapability:  isString(raw.requiredCapability) && isKnownCapability(raw.requiredCapability)
      ? raw.requiredCapability
      : null,
    role:                isString(raw.role) ? raw.role.toLowerCase() : (isString(raw.requiredRole) ? raw.requiredRole.toLowerCase() : null),
    source:              isString(raw.source) ? raw.source : COMMAND_DEFAULTS.source,
    priority:            Number.isFinite(Number(raw.priority)) ? Number(raw.priority) : COMMAND_DEFAULTS.priority,
    icon:                isString(raw.icon) ? raw.icon : null,
    badge:               isString(raw.badge) ? raw.badge : (Number.isFinite(Number(raw.badge)) ? Number(raw.badge) : null),
    danger:              raw.danger === true,
    requiresConfirmation:raw.requiresConfirmation === true,
    telemetryKey:        isString(raw.telemetryKey) ? raw.telemetryKey : null,
    status:              deriveStatus(raw),
  };
}

// Later wins so recipe commands override archetype defaults sharing an id.
export function dedupeCommands(commands) {
  const map = new Map();
  for (const cmd of commands) {
    if (!cmd) continue;
    map.set(cmd.id, cmd);
  }
  return Array.from(map.values());
}

// Visibility filter — commands flagged `visible: false` are hidden. The
// panel still renders disabled commands (with reason) per parking2 §3.1.
export function filterVisibleCommands(commands) {
  return commands.filter((cmd) => cmd && cmd.visible !== false);
}

// PHASE 1 permission filter — one lookup, shared with the server.
//
// The eleven-key rank model this replaced is documented in
// `verseAuthority.js`: it ranked `admin` as owner-equivalent and five spellings
// of the co-host idea as moderator-equivalent, none of which the backend's
// manager lists contained, which is how 35 resource rows came to be emitted
// ENABLED for roles the server guarantees a 403 for.
//
// Three outcomes, and they are three different things (Phase 0a §C1):
//   * granted                       → the row stays enabled;
//   * denied, actor inside the Verse → the row stays VISIBLE and DISABLED with
//     the real reason, which is the panel's own "a member can see what would be
//     possible" idiom and the only state that educates;
//   * denied, actor outside it      → the row is REMOVED. A visitor is not
//     educated by a dimmed "Ban member"; rendering it publishes the Verse's
//     operational surface to someone with no relationship to the Verse. The
//     resource provider already did exactly this for visitors; the rule
//     generalises it rather than inventing one.
export function filterByRole(commands, viewerRoleOrActor) {
  const actor = resolveActorArgument(viewerRoleOrActor);
  const out = [];
  for (const cmd of commands) {
    if (!cmd) continue;
    if (!cmd.requiredRole && !cmd.requiredCapability) { out.push(cmd); continue; }

    const decision = cmd.requiredCapability
      ? authorize(actor, cmd.requiredCapability)
      : authorizeRequiredRole(actor, cmd.requiredRole);
    if (decision.allowed) { out.push(cmd); continue; }

    const state = cmd.requiredCapability
      ? capabilityState(actor, cmd.requiredCapability)
      : (actor.isInsider ? CAPABILITY_STATE.DISABLED : CAPABILITY_STATE.ABSENT);
    if (state === CAPABILITY_STATE.ABSENT) continue;

    cmd.enabled = false;
    cmd.status  = COMMAND_STATUS.DISABLED;
    if (!cmd.disabledReason) cmd.disabledReason = denialMessage(decision) || "Not available for your role.";
    out.push(cmd);
  }
  return out;
}

// Accepts the resolved actor, or — for callers Phase 1 has not reached — a bare
// role string, which is resolved through the same module so there is still only
// one place role meaning is decided.
export function resolveActorArgument(input) {
  if (input && typeof input === "object" && typeof input.role === "string" && "isInsider" in input) return input;
  if (input && typeof input === "object") return resolveVerseActor(input);
  return resolveVerseActor({ role: input == null || input === "" ? null : input });
}

// Capability filter — when the manifest disables a capability family the
// matching group-keyed commands are removed entirely. Unknown capabilities
// default to "on" so providers don't have to declare every family.
export function filterByCapabilities(commands, capabilities) {
  if (!capabilities || typeof capabilities !== "object") return commands;
  return commands.filter((cmd) => {
    if (!cmd) return false;
    const cap = capabilities[cmd.group];
    // CP-04 invite declarations intentionally do not enable communication/chat.
    // An explicit control is narrower than its legacy family switch.
    const declared = ['comms:invite', 'access:invite-links'].includes(cmd.id)
      && (capabilities.operationalControls || []).some(group => (group.commandIds || []).includes(cmd.id));
    if (cap === false && !declared) return false;
    return true;
  });
}

function commandSortValue(cmd, groupPriorities) {
  return [
    Number(groupPriorities.get(cmd.group) ?? 100),
    Number(cmd.priority ?? 50),
    cmd.enabled ? 0 : 1,
    String(cmd.label || "").toLowerCase(),
  ];
}

export function sortCommands(commands, groupConfig) {
  const priorities = new Map();
  if (Array.isArray(groupConfig)) {
    for (const g of groupConfig) {
      if (!g) continue;
      priorities.set(String(g.key), Number(g.priority ?? 100));
    }
  }
  return [...commands].sort((a, b) => {
    const av = commandSortValue(a, priorities);
    const bv = commandSortValue(b, priorities);
    for (let i = 0; i < av.length; i += 1) {
      if (av[i] < bv[i]) return -1;
      if (av[i] > bv[i]) return 1;
    }
    return 0;
  });
}

export { COMMAND_SOURCE, COMMAND_STATUS };
