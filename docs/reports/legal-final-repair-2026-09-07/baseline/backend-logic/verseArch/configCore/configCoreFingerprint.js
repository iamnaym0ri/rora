// =====================================================================
// Variant Layer — Config Core — Idempotency fingerprint (Phase 2)
// =====================================================================
//
// D-019 rules 7/8/12: each revision stores an idempotency fingerprint derived
// from the IMMUTABLE SEMANTIC REQUEST. Reuse of the same idempotency key with a
// different fingerprint, actor identity, or semantic intent must return a typed
// idempotency_conflict. The "one fingerprinted intent" bundles: after config
// (via its hash), patch, touched paths, mutation class, side-effect class,
// rollback target, and the event request — plus actor identity so any actor
// change also changes the fingerprint.
//
// The fingerprint is computed in Node over the SAME canonical-JSON strategy as
// config_hash, so it is deterministic and stable across retries. The RPC stores
// it and, on idempotency lookup, compares it (and the actor columns) to decide
// replay-vs-conflict. The after config is represented by after_config_hash
// (which uniquely identifies the after config) to keep the fingerprint compact.

import { createHash } from "node:crypto";
import { canonicalize } from "./canonicalJson.js";

/**
 * @param {object} intent
 * @param {string|number} intent.verseId
 * @param {string} intent.actorType
 * @param {string|number|null} intent.actorId
 * @param {string} intent.mutationClass
 * @param {object} intent.patch
 * @param {string} intent.afterConfigHash
 * @param {string[]} intent.touchedPaths        (already normalized)
 * @param {string} intent.sideEffectClass
 * @param {number|null} intent.rollbackOf
 * @param {Array} intent.events                 (normalized descriptors)
 * @returns {string} 64-char lowercase hex fingerprint
 */
export function computeIdempotencyFingerprint(intent) {
  // A normalized, order-stable semantic snapshot. Object-key order is
  // irrelevant because canonicalize() sorts keys; arrays keep their order.
  const semantic = {
    // scheme v2: effective intent (afterEffectiveHash) participates so a retry
    // that would resolve to a DIFFERENT effective result is a conflict (§12).
    v: 2,
    verseId: String(intent.verseId),
    actorType: String(intent.actorType),
    actorId: intent.actorId == null ? null : String(intent.actorId),
    mutationClass: String(intent.mutationClass),
    sideEffectClass: String(intent.sideEffectClass),
    afterConfigHash: String(intent.afterConfigHash),
    afterEffectiveHash: intent.afterEffectiveHash == null ? null : String(intent.afterEffectiveHash),
    patch: intent.patch === undefined ? null : intent.patch,
    touchedPaths: Array.isArray(intent.touchedPaths) ? intent.touchedPaths.slice() : [],
    rollbackOf: intent.rollbackOf == null ? null : Number(intent.rollbackOf),
    events: Array.isArray(intent.events)
      ? intent.events.map((e) => ({
          eventType: e.eventType,
          subjectType: e.subjectType ?? null,
          subjectId: e.subjectId == null ? null : String(e.subjectId),
          privacyClass: e.privacyClass,
          payload: e.payload === undefined ? {} : e.payload,
        }))
      : [],
  };
  const canonical = canonicalize(semantic);
  return createHash("sha256").update(canonical, "utf8").digest("hex");
}
