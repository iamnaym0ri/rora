// =====================================================================
// Variant Layer — Config Core — Validated runtime projection boundary
// (Phase 3 RECOVERY, D-026)
// =====================================================================
//
// ONE shared, validated compilation boundary — the ONLY sanctioned way to
// produce a projection destined for `verses.compiled_payload`. It exists because
// the original cutover persisted the raw compiler RESULT WRAPPER
// (`{valid,payload,warnings}`) compiled in PREVIEW mode with an opaque string id,
// so every canonical Verse served a malformed, preview-shaped, id-less payload.
//
// D-026 contract for a persisted projection:
//   - compiled with the REAL numeric verse_id and previewMode:false;
//   - the validated compiler `.payload` ONLY (never the wrapper);
//   - payload.id === numeric verse_id;
//   - payload.previewMode === false;
//   - carries the top-level runtime surface (manifest + routes).
//
// Any consumer that stamps a projection (canonicalization, W-1/W-2/W-3, rollback,
// repair, provider recompute) MUST route through here so the wrapper/preview bug
// can never recur.

import { createRequire } from "node:module";
import { markPayloadSurfaceAuthority } from "../shared/verseOwnerSurface.js";

const requireCjs = createRequire(import.meta.url);
const templateCompiler = requireCjs("../templateCompiler/index.cjs");

export class ProjectionError extends Error {
  constructor(code, message, detail = null) {
    super(message || code);
    this.name = "ProjectionError";
    this.code = code;
    this.detail = detail;
  }
}

function positiveNumericId(verseId) {
  const n = Number(verseId);
  return Number.isFinite(n) && Number.isInteger(n) && n > 0 ? n : null;
}

// Validate an already-extracted runtime payload conforms to the persisted shape.
// Throws ProjectionError on any violation; returns the payload on success.
export function validatePersistedPayload(payload, verseId) {
  const numericId = positiveNumericId(verseId);
  if (numericId == null) {
    throw new ProjectionError("projection_missing_numeric_id", "persisted projection requires a positive numeric verseId", { verseId });
  }
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw new ProjectionError("projection_not_object", "runtime payload must be a plain object");
  }
  // Defensive: refuse the compiler RESULT WRAPPER — the exact incident shape.
  if ("valid" in payload && "payload" in payload && ("warnings" in payload || "errors" in payload)) {
    throw new ProjectionError("projection_is_wrapper", "refusing to persist the compiler result wrapper ({valid,payload,warnings})");
  }
  if (payload.previewMode !== false) {
    throw new ProjectionError("projection_preview_mode", "persisted projection must have previewMode=false", { previewMode: payload.previewMode });
  }
  if (payload.id !== numericId) {
    throw new ProjectionError("projection_id_mismatch", "persisted projection id must equal the numeric verseId", { got: payload.id, want: numericId });
  }
  if (!payload.manifest || typeof payload.manifest !== "object" || Array.isArray(payload.manifest)) {
    throw new ProjectionError("projection_missing_manifest", "persisted projection must carry a top-level manifest object");
  }
  if (!payload.routes || typeof payload.routes !== "object" || Array.isArray(payload.routes)) {
    throw new ProjectionError("projection_missing_routes", "persisted projection must carry a top-level routes object");
  }
  return payload;
}

/**
 * Compile a PERSISTED runtime projection. numeric id, previewMode:false,
 * validated `.payload` only. Never returns the wrapper.
 *
 * @param {object} p
 * @param {string} p.templateKey
 * @param {object} p.compilerInput   builder_config-shaped compiler input
 *                                   (legacy builder_config OR canonicalToCompilerInput(config))
 * @param {string|number} p.verseId  REAL numeric verse_id
 * @returns {object} validated runtime payload
 */
export function compilePersistedProjection({ templateKey, compilerInput, verseId }) {
  const numericId = positiveNumericId(verseId);
  if (numericId == null) {
    throw new ProjectionError("projection_missing_numeric_id", "persisted projection requires a positive numeric verseId", { verseId });
  }
  const result = templateCompiler.compileVersePayload(templateKey, compilerInput, {
    verseId: numericId,
    previewMode: false,
  });
  if (!result || result.valid !== true) {
    throw new ProjectionError("projection_compile_invalid", "compiler did not return a valid payload", {
      errors: Array.isArray(result?.errors) ? result.errors.slice(0, 5) : null,
    });
  }
  // Every payload compiled through Config Core belongs to a canonical Verse,
  // whose `verses.builder_config` is frozen. Declaring that here is what lets a
  // reader holding only the `verses` row know which copy of the owner surface
  // to believe — see verseArch/shared/verseOwnerSurface.js.
  return markPayloadSurfaceAuthority(validatePersistedPayload(result.payload, numericId));
}

// Non-throwing classification of a STORED compiled_payload (for parity/audit).
export function classifyStoredProjection(stored, verseId) {
  const numericId = positiveNumericId(verseId);
  const isObj = stored && typeof stored === "object" && !Array.isArray(stored);
  if (!isObj) return { present: false, valid: false, shape: "absent", wrapper: false, previewMode: null, idNumericMatch: null };
  const wrapper = "valid" in stored && "payload" in stored && ("warnings" in stored || "errors" in stored);
  let valid = false;
  try { validatePersistedPayload(stored, numericId); valid = true; } catch { valid = false; }
  return {
    present: true,
    valid,
    wrapper,
    shape: wrapper ? "wrapper" : valid ? "runtime" : "other",
    previewMode: stored.previewMode === true,
    idNumericMatch: numericId != null ? stored.id === numericId : null,
  };
}
