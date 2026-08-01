// =====================================================================
// Variant Layer — Config Core — L0 structural schema + enums (Phase 2)
// =====================================================================
//
// L0 is the ONLY validation layer active at the Phase 2 gate (D-014).
// It validates STRUCTURE and nothing else. It must NOT impersonate:
//   L1 relationship envelope (Phase 3), L2 recipe Shape Contract (per recipe),
//   L3 capability enforcement (Phase 8), layout certification, Design Profile
//   registry existence, active clamps, entitlements, Resource placement, or
//   role delegation. Where a semantic registry does not exist yet, unknown
//   values pass STRUCTURE but are NEVER treated as certified — later layers
//   reject/validate them. Every guard below is intentionally structural.
//
// This module is pure (no DB / no auth) and unit-testable in isolation.

import { canonicalize, CanonicalJsonError } from "./canonicalJson.js";

// ── Supported schema version ─────────────────────────────────────────
export const SUPPORTED_SCHEMA_VERSIONS = Object.freeze([1]);

// ── Mutation classes (blueprint §11.4) — Phase-2-known values ─────────
// `unsupported` is intentionally absent: it means "no control is exposed",
// so it can never be the class of a stored revision. `approval_required` is a
// reserved-but-valid value (its workflow is deferred, §12.4).
export const MUTATION_CLASSES = Object.freeze([
  "instant",
  "previewed",
  "transactional",
  "approval_required",
  "migration",
]);

// ── Side-effect classes (blueprint §12.2) ────────────────────────────
export const SIDE_EFFECT_CLASSES = Object.freeze(["none", "compensable", "irreversible"]);

// ── Event privacy classes (blueprint §13.1) ──────────────────────────
export const PRIVACY_CLASSES = Object.freeze(["internal", "member_visible", "owner_visible"]);

// ── Config-mutation event types (Phase 2 foundation only) ────────────
// Phase 2 needs only the event foundation + configuration mutation event
// types. Downstream delivery/notice/purge event types are defined in later
// phases; Phase 2 does not emit them.
export const CONFIG_EVENT_TYPES = Object.freeze([
  "config.initialized",
  "config.applied",
  "config.rolled_back",
]);

// ── Actor types ──────────────────────────────────────────────────────
export const ACTOR_TYPES = Object.freeze(["owner", "administrator", "moderator", "system"]);

// ── Bounds (structural guardrails; keep canonical hashing bounded) ───
export const L0_LIMITS = Object.freeze({
  maxCanonicalBytes: 64 * 1024, // 64 KiB of canonical JSON per config
  maxDepth: 24,
  maxObjectKeys: 256,
  maxArrayItems: 512,
  maxKeyLength: 128,
  maxStringLength: 8 * 1024,
  maxTouchedPaths: 256,
  maxPointerLength: 512,
  maxEvents: 8,
});

const PRESENTATION_REGION_ENCODING = "shape-canonical-json-chunks-v1";

// Object keys must be safe + bounded so canonicalization stays deterministic
// and the document stays inspectable. (Structural only — not a semantic gate.)
const KEY_PATTERN = /^[A-Za-z0-9_.:$-][A-Za-z0-9_.:$ -]*$/;

// Identity paths are immutable outside the `migration` mutation class
// (blueprint §9.1). L0 exposes the set; the mutation service enforces the rule.
export const IMMUTABLE_IDENTITY_POINTERS = Object.freeze([
  "/identity/archetypeKey",
  "/identity/recipeKey",
  "/identity/recipeVersion",
  "/identity/recipeContractVersion",
]);

export class ConfigCoreValidationError extends Error {
  constructor(code, message, detail) {
    super(message);
    this.name = "ConfigCoreValidationError";
    this.code = code; // one of the typed error codes (configCoreErrors.js)
    this.detail = detail || null;
  }
}

function fail(code, message, detail) {
  throw new ConfigCoreValidationError(code, message, detail);
}

function isPlainObject(v) {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}

// ── Structural bound walk (depth / counts / key format / string length) ─
function walkBounds(value, depth, path) {
  if (depth > L0_LIMITS.maxDepth) {
    fail("invalid_config", `config nesting exceeds max depth ${L0_LIMITS.maxDepth}`, { path });
  }
  if (typeof value === "string") {
    if (value.length > L0_LIMITS.maxStringLength) {
      fail("invalid_config", "config string exceeds max length", { path });
    }
    // U+0000 cannot be stored in Postgres text/jsonb — reject so Node and the
    // database agree on every stored value (blueprint §7). NUL-scan by code.
    for (let i = 0; i < value.length; i += 1) {
      if (value.charCodeAt(i) === 0) {
        fail("invalid_config", "config string may not contain a NUL (U+0000)", { path });
      }
    }
    return;
  }
  if (Array.isArray(value)) {
    if (value.length > L0_LIMITS.maxArrayItems) {
      fail("invalid_config", "config array exceeds max items", { path });
    }
    value.forEach((el, i) => walkBounds(el, depth + 1, `${path}/${i}`));
    return;
  }
  if (isPlainObject(value)) {
    const keys = Object.keys(value);
    if (keys.length > L0_LIMITS.maxObjectKeys) {
      fail("invalid_config", "config object exceeds max keys", { path });
    }
    for (const key of keys) {
      if (key.length > L0_LIMITS.maxKeyLength) {
        fail("invalid_config", "config key exceeds max length", { path: `${path}/${key}` });
      }
      if (!KEY_PATTERN.test(key)) {
        fail("invalid_config", `config key has unsupported characters: ${JSON.stringify(key)}`, {
          path: `${path}/${key}`,
        });
      }
      walkBounds(value[key], depth + 1, `${path}/${key}`);
    }
  }
  // primitives (number/boolean/null) validated by canonicalize()
}

function requireStringField(obj, key, path, { optional = false } = {}) {
  const v = obj[key];
  if (v === undefined) {
    if (optional) return;
    fail("invalid_config", `missing required field ${path}.${key}`, { path: `${path}/${key}` });
  }
  if (typeof v !== "string" || v.trim().length === 0) {
    fail("invalid_config", `${path}.${key} must be a non-empty string`, { path: `${path}/${key}` });
  }
}

function requireVersionField(obj, key, path) {
  const v = obj[key];
  if (v === undefined) return; // optional at L0
  const ok = (typeof v === "string" && v.trim().length > 0) || (typeof v === "number" && Number.isInteger(v));
  if (!ok) fail("invalid_config", `${path}.${key} must be a non-empty string or integer`, { path: `${path}/${key}` });
}

/**
 * L0 canonical-config validation. STRUCTURE ONLY.
 *
 * @param {*} config
 * @returns {{ canonical: string }} the canonical JSON string (also proves the
 *   value domain is supported).
 * @throws {ConfigCoreValidationError} code `invalid_config` on any structural
 *   violation.
 */
export function validateConfigL0(config) {
  if (!isPlainObject(config)) {
    fail("invalid_config", "config must be a JSON object");
  }

  // schemaVersion — supported integer
  const sv = config.schemaVersion;
  if (!Number.isInteger(sv) || !SUPPORTED_SCHEMA_VERSIONS.includes(sv)) {
    fail("invalid_config", `unsupported schemaVersion (supported: ${SUPPORTED_SCHEMA_VERSIONS.join(",")})`, {
      path: "/schemaVersion",
    });
  }

  // identity — object with a required recipeKey + archetypeKey; versions optional/typed
  if (!isPlainObject(config.identity)) {
    fail("invalid_config", "config.identity must be an object", { path: "/identity" });
  }
  requireStringField(config.identity, "archetypeKey", "identity");
  requireStringField(config.identity, "recipeKey", "identity");
  requireVersionField(config.identity, "recipeVersion", "identity");
  requireVersionField(config.identity, "recipeContractVersion", "identity");

  // origin — optional object; keys/version typed if present (names only, no registry)
  if (config.origin !== undefined) {
    if (!isPlainObject(config.origin)) fail("invalid_config", "config.origin must be an object", { path: "/origin" });
    requireStringField(config.origin, "variantPresetKey", "origin", { optional: true });
    requireVersionField(config.origin, "variantPresetVersion", "origin");
  }

  // relationshipContractKey — string if present (L1 validates the VALUE later)
  if (config.relationshipContractKey !== undefined && (typeof config.relationshipContractKey !== "string" || !config.relationshipContractKey.trim())) {
    fail("invalid_config", "config.relationshipContractKey must be a non-empty string", { path: "/relationshipContractKey" });
  }

  // participationPolicy — object if present (L2 validates envelope legality later)
  if (config.participationPolicy !== undefined && !isPlainObject(config.participationPolicy)) {
    fail("invalid_config", "config.participationPolicy must be an object", { path: "/participationPolicy" });
  }

  // recipeModeKey — string if present
  if (config.recipeModeKey !== undefined && (typeof config.recipeModeKey !== "string" || !config.recipeModeKey.trim())) {
    fail("invalid_config", "config.recipeModeKey must be a non-empty string", { path: "/recipeModeKey" });
  }

  // layoutProfile — { key, version } if present (certification is Phase 6/L2)
  if (config.layoutProfile !== undefined) {
    if (!isPlainObject(config.layoutProfile)) fail("invalid_config", "config.layoutProfile must be an object", { path: "/layoutProfile" });
    requireStringField(config.layoutProfile, "key", "layoutProfile");
    requireVersionField(config.layoutProfile, "version", "layoutProfile");
  }

  // designProfile — { key, version, instanceTokens } if present (registry is Phase 13/L2)
  if (config.designProfile !== undefined) {
    if (!isPlainObject(config.designProfile)) fail("invalid_config", "config.designProfile must be an object", { path: "/designProfile" });
    requireStringField(config.designProfile, "key", "designProfile");
    requireVersionField(config.designProfile, "version", "designProfile");
    if (config.designProfile.instanceTokens !== undefined && !isPlainObject(config.designProfile.instanceTokens)) {
      fail("invalid_config", "config.designProfile.instanceTokens must be an object", { path: "/designProfile/instanceTokens" });
    }
  }

  // overrides — object if present (envelope-checking is L2)
  if (config.overrides !== undefined && !isPlainObject(config.overrides)) {
    fail("invalid_config", "config.overrides must be an object", { path: "/overrides" });
  }

  // DS-R4 narrow typed region. Fractional presentation values remain encoded
  // in the Design Studio canonical document, so Config Core's integer-only
  // canonical domain is unchanged. The Design Studio boundary owns the strict
  // document parse; L0 owns this exact bounded storage envelope.
  if (config.presentationOverrides !== undefined) {
    const region = config.presentationOverrides;
    if (!isPlainObject(region)) {
      fail("invalid_config", "config.presentationOverrides must be an object", {
        path: "/presentationOverrides",
      });
    }
    const keys = Object.keys(region).sort();
    if (
      keys.length !== 3
      || keys[0] !== "chunks"
      || keys[1] !== "encoding"
      || keys[2] !== "schemaVersion"
      || region.schemaVersion !== 1
      || region.encoding !== PRESENTATION_REGION_ENCODING
      || !Array.isArray(region.chunks)
      || region.chunks.length < 1
      || region.chunks.length > 16
      || region.chunks.some((chunk) => typeof chunk !== "string" || chunk.length < 1)
    ) {
      fail("invalid_config", "config.presentationOverrides has an invalid typed envelope", {
        path: "/presentationOverrides",
      });
    }
  }

  // Structural bounds (depth / counts / key format / string length)
  walkBounds(config, 0, "");

  // Supported value domain + canonical size bound (also proves it hashes)
  let canonical;
  try {
    canonical = canonicalize(config);
  } catch (err) {
    if (err instanceof CanonicalJsonError) {
      fail("invalid_config", `config contains an unsupported value: ${err.message}`, { path: err.path });
    }
    throw err;
  }
  const bytes = Buffer.byteLength(canonical, "utf8");
  if (bytes > L0_LIMITS.maxCanonicalBytes) {
    fail("invalid_config", `canonical config exceeds ${L0_LIMITS.maxCanonicalBytes} bytes`, { bytes });
  }

  return { canonical };
}

// ── JSON Pointer (RFC 6901) normalization + validation ───────────────
// touched_paths use normalized JSON Pointer format. Empty pointer "" = whole
// document (allowed; used by full-document migrations).
const POINTER_SEGMENT_OK = true;

export function normalizeJsonPointer(pointer) {
  if (typeof pointer !== "string") {
    fail("invalid_touched_paths", "touched path must be a string", { pointer });
  }
  if (pointer.length > L0_LIMITS.maxPointerLength) {
    fail("invalid_touched_paths", "touched path exceeds max length", { pointer });
  }
  if (pointer === "") return ""; // whole-document
  if (pointer[0] !== "/") {
    fail("invalid_touched_paths", `JSON Pointer must start with '/': ${JSON.stringify(pointer)}`, { pointer });
  }
  // Validate escaping: every '~' must be followed by '0' or '1'.
  const segments = pointer.split("/").slice(1);
  for (const seg of segments) {
    for (let i = 0; i < seg.length; i += 1) {
      if (seg[i] === "~") {
        const next = seg[i + 1];
        if (next !== "0" && next !== "1") {
          fail("invalid_touched_paths", `invalid JSON Pointer escape in ${JSON.stringify(pointer)}`, { pointer });
        }
        i += 1;
      }
    }
  }
  return pointer;
}

/**
 * Normalize + dedupe + bound a touched_paths array.
 * @returns {string[]} normalized, sorted (UTF-8 byte order), unique pointers.
 */
export function normalizeTouchedPaths(paths) {
  if (!Array.isArray(paths)) fail("invalid_touched_paths", "touched_paths must be an array");
  if (paths.length > L0_LIMITS.maxTouchedPaths) fail("invalid_touched_paths", "too many touched_paths");
  const seen = new Set();
  const out = [];
  for (const p of paths) {
    const norm = normalizeJsonPointer(p);
    if (!seen.has(norm)) {
      seen.add(norm);
      out.push(norm);
    }
  }
  out.sort((a, b) => Buffer.compare(Buffer.from(a, "utf8"), Buffer.from(b, "utf8")));
  return out;
}

// Resolve a JSON Pointer against a document; returns { found, value }.
function pointerGet(doc, pointer) {
  if (pointer === "") return { found: true, value: doc };
  const segments = pointer
    .split("/")
    .slice(1)
    .map((s) => s.replace(/~1/g, "/").replace(/~0/g, "~"));
  let cur = doc;
  for (const seg of segments) {
    if (Array.isArray(cur)) {
      const idx = Number(seg);
      if (!Number.isInteger(idx) || idx < 0 || idx >= cur.length) return { found: false };
      cur = cur[idx];
    } else if (isPlainObject(cur)) {
      if (!Object.prototype.hasOwnProperty.call(cur, seg)) return { found: false };
      cur = cur[seg];
    } else {
      return { found: false };
    }
  }
  return { found: true, value: cur };
}

/**
 * Basic patch / touched-path consistency (L0, structural):
 *  - patch must be a JSON object;
 *  - every touched path (except the whole-document pointer) must resolve to a
 *    value inside the patch (i.e. the patch actually carries that path).
 * This is NOT a semantic diff proof — that is out of L0 scope.
 */
export function validatePatchTouchedPaths(patch, touchedPaths) {
  if (!isPlainObject(patch)) fail("invalid_patch", "patch must be a JSON object");
  // ensure patch itself is a supported value domain
  try {
    canonicalize(patch);
  } catch (err) {
    if (err instanceof CanonicalJsonError) fail("invalid_patch", `patch contains an unsupported value: ${err.message}`, { path: err.path });
    throw err;
  }
  for (const p of touchedPaths) {
    if (p === "") continue; // whole-document patch
    const { found } = pointerGet(patch, p);
    if (!found) {
      fail("invalid_touched_paths", `touched path ${JSON.stringify(p)} is not present in patch`, { pointer: p });
    }
  }
  return true;
}

export function validateMutationClass(mutationClass) {
  if (!MUTATION_CLASSES.includes(mutationClass)) {
    fail("invalid_mutation_class", `unknown mutation_class '${mutationClass}'`, { allowed: MUTATION_CLASSES });
  }
  return mutationClass;
}

export function validateSideEffectClass(sideEffectClass) {
  if (!SIDE_EFFECT_CLASSES.includes(sideEffectClass)) {
    fail("invalid_side_effect_class", `unknown side_effect_class '${sideEffectClass}'`, { allowed: SIDE_EFFECT_CLASSES });
  }
  return sideEffectClass;
}

/**
 * Validate a bounded event descriptor list. L0 can only enforce SHAPE and
 * BOUNDS — it cannot prove semantic privacy, so it rejects obviously oversized
 * payloads and unknown types. "No raw content" is a service+review contract,
 * reinforced by the payload size bound here.
 */
export function validateEventDescriptors(events) {
  if (events === undefined || events === null) return [];
  if (!Array.isArray(events)) fail("invalid_config", "events must be an array");
  if (events.length > L0_LIMITS.maxEvents) fail("invalid_config", "too many events");
  return events.map((ev, i) => {
    if (!isPlainObject(ev)) fail("invalid_config", `event[${i}] must be an object`);
    if (!CONFIG_EVENT_TYPES.includes(ev.eventType)) {
      fail("invalid_config", `event[${i}].eventType '${ev.eventType}' is not a Phase-2 config event type`, { allowed: CONFIG_EVENT_TYPES });
    }
    if (!PRIVACY_CLASSES.includes(ev.privacyClass)) {
      fail("invalid_config", `event[${i}].privacyClass '${ev.privacyClass}' invalid`, { allowed: PRIVACY_CLASSES });
    }
    const payload = ev.payload === undefined ? {} : ev.payload;
    if (!isPlainObject(payload)) fail("invalid_config", `event[${i}].payload must be an object`);
    let canonical;
    try {
      canonical = canonicalize(payload);
    } catch (err) {
      if (err instanceof CanonicalJsonError) fail("invalid_config", `event[${i}].payload unsupported value: ${err.message}`);
      throw err;
    }
    if (Buffer.byteLength(canonical, "utf8") > 4096) {
      fail("invalid_config", `event[${i}].payload exceeds bounded metadata size (4096 bytes)`);
    }
    return {
      eventType: ev.eventType,
      subjectType: typeof ev.subjectType === "string" ? ev.subjectType : null,
      subjectId: ev.subjectId == null ? null : String(ev.subjectId),
      privacyClass: ev.privacyClass,
      payload,
    };
  });
}

export { POINTER_SEGMENT_OK };
