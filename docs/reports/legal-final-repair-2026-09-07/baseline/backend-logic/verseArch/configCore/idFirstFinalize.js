// =====================================================================
// Variant Layer — Config Core — ID-first eligible-Verse finalization (Gate G)
// =====================================================================
//
// D-028 / brief §12: an eligible (recipe-identified) Self-Verse must reach its
// canonical authority BEFORE it becomes active or returns HTTP 201. The create
// path (W-2) allocates the real numeric verse_id by inserting the row in a
// HIDDEN `provisioning` status, builds the recipe instance / rooms / seeds /
// subaccount against that real id, then calls THIS orchestrator to:
//
//   1. canonicalize the verse FAIL-CLOSED (real-id projection, previewMode:false,
//      atomic Config Core init — never best-effort);
//   2. verify the D-026 invariants (canonical authority, revision >= 1, a VALID
//      top-level runtime projection stamped on verses.compiled_payload);
//   3. flip the verse to `active` ONLY when every required state is complete.
//
// On ANY failure the verse is left in a HIDDEN, recoverable/cleanable state
// (`failed`, or `provisioning` if even the status write fails) and the caller
// MUST NOT return 201. This is the difference from the legacy create-then-
// canonicalize path, where a canonicalization failure returned an active,
// eligible LEGACY Verse (recon P1, D-016 failure).
//
// PURE-ish + fully injectable: every DB/effectful dependency is passed in, so
// the §12 failure matrix is unit-tested offline with fakes. Production wiring in
// verseService.createVerseInstance injects the real canonicalizeVerse + model.

import { CANON_RESULT } from "./canonicalizeVerse.js";
import { classifyStoredProjection as defaultClassify } from "./runtimeProjection.js";

// Hidden, non-servable Verse lifecycle statuses used by ID-first birth. Reads
// that browse/list verses MUST exclude these (entry already requires 'active').
export const ID_FIRST_HIDDEN_STATUSES = Object.freeze(["provisioning", "failed"]);
export const ID_FIRST_STATUS = Object.freeze({
  PROVISIONING: "provisioning",
  FAILED: "failed",
  ACTIVE: "active",
});

// The finalization outcome stages, for honest error reporting / tests.
export const FINALIZE_STAGE = Object.freeze({
  CANONICALIZE: "canonicalize",
  INVARIANT_AUTHORITY: "invariant_authority",
  INVARIANT_PROJECTION: "invariant_projection",
  ACTIVATED: "activated",
  ERROR: "error",
});

const CANON_OK = new Set([CANON_RESULT.CANONICALIZED, CANON_RESULT.ALREADY_CANONICAL]);

/**
 * Finalize a hidden provisioning eligible Verse: canonicalize fail-closed, verify
 * D-026 invariants, then activate. Never throws for an expected failure — it
 * returns a structured result so the caller can send a typed response and never
 * a 201 for an incomplete Verse.
 *
 * @param {object} p
 * @param {string|number} p.verseId  real numeric verse_id (already allocated)
 * @param {object} p.deps
 * @param {() => Promise<object>} p.deps.canonicalize        runs canonicalizeVerse; returns its result entry
 * @param {(verseId:any) => Promise<object|null>} p.deps.readConfigFull   configCoreModel.readVerseConfigFull
 * @param {(verseId:any) => Promise<object|null>} p.deps.readStoredProjection  reads verses.compiled_payload
 * @param {(verseId:any, status:string) => Promise<any>} p.deps.setVerseStatus  UPDATE verses SET status
 * @param {(stored:any, verseId:any) => object} [p.deps.classifyStoredProjection]  D-026 classifier
 * @param {object} [p.deps.logger]
 * @returns {Promise<{ activated:boolean, ok:boolean, stage:string,
 *   configRevision?:number, canonResult?:string, reason?:string|null, error?:string }>}
 */
export async function finalizeIdFirstEligibleVerse({ verseId, deps }) {
  const {
    canonicalize,
    readConfigFull,
    readStoredProjection,
    setVerseStatus,
    classifyStoredProjection = defaultClassify,
    logger = { warn() {}, error() {} },
  } = deps || {};

  if (typeof canonicalize !== "function"
      || typeof readConfigFull !== "function"
      || typeof readStoredProjection !== "function"
      || typeof setVerseStatus !== "function") {
    throw new Error("finalizeIdFirstEligibleVerse: missing required deps");
  }

  // Best-effort transition to a hidden, cleanable failed record. NEVER throws —
  // if it fails, the verse stays in `provisioning` (still hidden + cleanable).
  async function markFailed(stage, extra) {
    try { await setVerseStatus(verseId, ID_FIRST_STATUS.FAILED); }
    catch (e) { logger.warn?.({ err: e, verseId, stage, where: "idFirstFinalize.markFailed" }, "could not mark provisioning verse failed"); }
    return { activated: false, ok: false, stage, ...extra };
  }

  try {
    // (1) Canonicalize FAIL-CLOSED.
    const canon = await canonicalize();
    if (!canon || !CANON_OK.has(canon.result)) {
      return await markFailed(FINALIZE_STAGE.CANONICALIZE, {
        canonResult: canon?.result || null,
        reason: canon?.reason || null,
      });
    }

    // (2) Invariants — authority + monotonic revision.
    const full = await readConfigFull(verseId);
    if (!full || full.config_authority !== "canonical" || !(Number(full.config_revision) >= 1)) {
      return await markFailed(FINALIZE_STAGE.INVARIANT_AUTHORITY, {
        canonResult: canon.result,
        reason: full ? `authority=${full.config_authority} revision=${full.config_revision}` : "no_config_row",
      });
    }

    // (2b) Invariants — the STORED projection must be a valid D-026 runtime payload
    //      (top-level runtime shape, numeric id match, previewMode:false, manifest
    //      + routes). A wrapper/preview/id-less payload is fail-closed.
    const stored = await readStoredProjection(verseId);
    const cls = classifyStoredProjection(stored, verseId);
    if (!cls || cls.valid !== true) {
      return await markFailed(FINALIZE_STAGE.INVARIANT_PROJECTION, {
        canonResult: canon.result,
        reason: `projection_shape=${cls?.shape || "unknown"}`,
      });
    }

    // (3) Activate — the SINGLE gate. Only now is the eligible Verse servable.
    await setVerseStatus(verseId, ID_FIRST_STATUS.ACTIVE);
    return {
      activated: true,
      ok: true,
      stage: FINALIZE_STAGE.ACTIVATED,
      configRevision: Number(full.config_revision),
      canonResult: canon.result,
    };
  } catch (err) {
    // Unexpected throw at any stage: leave a hidden failed record, never activate.
    logger.warn?.({ err, verseId, where: "idFirstFinalize" }, "ID-first finalization threw — leaving hidden failed record");
    return await markFailed(FINALIZE_STAGE.ERROR, { error: String(err?.message || err) });
  }
}
