// PHASE 11UX command-panel-upgrade — Manifest-declared command provider.
//
// parking2 §3.4 — Recipes can now ship simple declarative commands in
// the compiled manifest via `runtime.commandPanel.commands[]`. This
// provider validates, sanitizes, and source-tags each entry before it
// reaches normalize/dedupe. The contract is intentionally narrow:
//
//   {
//     id:             "recipe:action-id",          // required, string
//     label:          "Human label",               // required, string
//     intent:         "OPEN_SOMETHING",            // required, string
//     group:          "navigation" | ... | "other",// optional → "other"
//     description:    "Optional short help text",
//     keywords:       ["search", "terms"],
//     payload:        { ... },                     // plain JSON only
//     enabled:        true,
//     visible:        true,
//     requiredRole:   "owner" | "mod" | "member",  // frontend gate only
//     priority:       50,
//     icon:           null,
//     badge:          null,
//     danger:         false,
//     requiresConfirmation: false,
//     telemetryKey:   "command.recipe.key"
//   }
//
// Unknown groups are mapped to `other` so a recipe author typo never
// crashes the panel. The intent string is consumed by verseNav; payload
// must be a plain JSON value (no functions, no DOM nodes). Required-role
// is presentation only — backend authorization still applies.

import { COMMAND_SOURCE } from "../commandTypes.js";
import { GROUP_KEYS } from "../commandGroups.js";

const ALLOWED_GROUPS = new Set(Object.values(GROUP_KEYS).concat(["other"]));
const ALLOWED_ROLES  = new Set(["owner", "mod", "moderator", "member", "guest"]);

function isString(v) { return typeof v === "string"; }
function nonEmpty(s) { return isString(s) && s.trim().length > 0; }

// Validate the bare-minimum required shape so malformed manifests never
// crash the panel. Returns a structured result so callers can log the
// reason (parking2 §3.4 acceptance: "Malformed manifest commands do not
// crash the panel"). The provider drops invalid commands silently after
// console.warning so a typo in one entry never poisons the whole list.
export function validateManifestCommand(cmd) {
  if (!cmd || typeof cmd !== "object") return { ok: false, reason: "not-an-object" };
  if (!nonEmpty(cmd.id))     return { ok: false, reason: "missing-id" };
  if (!nonEmpty(cmd.label))  return { ok: false, reason: "missing-label" };
  if (!nonEmpty(cmd.intent)) return { ok: false, reason: "missing-intent" };
  return { ok: true };
}

function isPlainJsonValue(value, depth = 0) {
  if (depth > 6) return false;
  if (value === null) return true;
  const t = typeof value;
  if (t === "string" || t === "number" || t === "boolean") return Number.isFinite(value) || t !== "number";
  if (t === "function" || t === "symbol" || t === "undefined") return false;
  if (Array.isArray(value)) return value.every((v) => isPlainJsonValue(v, depth + 1));
  if (t === "object") {
    if (value instanceof Date || value instanceof RegExp) return false;
    return Object.keys(value).every((k) => typeof k === "string" && isPlainJsonValue(value[k], depth + 1));
  }
  return false;
}

function sanitizePayload(payload) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return {};
  if (!isPlainJsonValue(payload)) return {};
  return payload;
}

function sanitizeKeywords(keywords) {
  if (!Array.isArray(keywords)) return [];
  return keywords.filter(nonEmpty).slice(0, 16);
}

function resolveGroup(group) {
  if (!nonEmpty(group)) return "other";
  const key = String(group).trim().toLowerCase();
  return ALLOWED_GROUPS.has(key) ? key : "other";
}

function resolveRole(role) {
  if (!nonEmpty(role)) return null;
  const key = String(role).trim().toLowerCase();
  return ALLOWED_ROLES.has(key) ? key : null;
}

// Produces a normalized, source-tagged command. Returns `null` for
// invalid input so callers can drop it without further branching.
export function sanitizeManifestCommand(cmd) {
  const v = validateManifestCommand(cmd);
  if (!v.ok) return null;
  const out = {
    id:             String(cmd.id).trim(),
    label:          String(cmd.label),
    intent:         String(cmd.intent),
    group:          resolveGroup(cmd.group ?? cmd.groupKey),
    description:    isString(cmd.description) ? cmd.description : null,
    keywords:       sanitizeKeywords(cmd.keywords),
    payload:        sanitizePayload(cmd.payload),
    enabled:        cmd.enabled !== false,
    visible:        cmd.visible !== false,
    requiredRole:   resolveRole(cmd.requiredRole),
    priority:       Number.isFinite(Number(cmd.priority)) ? Number(cmd.priority) : 50,
    icon:           isString(cmd.icon) ? cmd.icon : null,
    badge:          isString(cmd.badge) ? cmd.badge
                    : (Number.isFinite(Number(cmd.badge)) ? Number(cmd.badge) : null),
    danger:         cmd.danger === true,
    requiresConfirmation: cmd.requiresConfirmation === true,
    telemetryKey:   isString(cmd.telemetryKey) ? cmd.telemetryKey : null,
    source:         COMMAND_SOURCE.MANIFEST,
  };
  return out;
}

export function buildCommands(ctx) {
  const declared = ctx?.manifest?.runtime?.commandPanel?.commands;
  if (!Array.isArray(declared) || declared.length === 0) return [];
  const out = [];
  for (const raw of declared) {
    const sanitized = sanitizeManifestCommand(raw);
    if (sanitized) {
      out.push(sanitized);
      continue;
    }
    const v = validateManifestCommand(raw);
    if (!v.ok && typeof console !== "undefined" && typeof console.warn === "function") {
      console.warn(`[command-panel] dropping manifest command: ${v.reason}`, raw);
    }
  }
  return out;
}
