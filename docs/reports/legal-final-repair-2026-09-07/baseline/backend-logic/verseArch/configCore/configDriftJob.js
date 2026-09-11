// =====================================================================
// Variant Layer — Config Core — Drift job (Phase 3, §20.3)
// =====================================================================
//
// A versioned drift scan that detects UNAUTHORIZED raw legacy-source changes to
// canonicalized Verses. It compares the CURRENT legacy source hash of
// verses.builder_config against the frozen CUTOVER BASELINE recorded on
// revision 1 (impact.provenance.legacySourceHash). It never compares canonical
// config to frozen builder_config after legitimate owner mutations (that would
// be a permanent false alarm, §20.3).
//
// Under normal operation the drift result is ALWAYS clean, because the DB
// write-guard trigger already rejects builder_config writes on canonical Verses.
// The drift job is the independent AUDIT that proves the guard held. It is
// read-only and idempotent (repeat scans return identical results).
//
// Excluded (or separately classified): PINNED_LEGACY, predefined, and new
// canonical Verses with no legacy baseline.

import { legacySourceHash } from "./legacyTranslator.js";

export const DRIFT_STATUS = Object.freeze({
  OK: "ok",
  RAW_LEGACY_CHANGED: "raw_legacy_changed",
  TRANSLATOR_VERSION_MISMATCH: "translator_version_mismatch",
  NO_BASELINE: "no_baseline", // new canonical verse w/o legacy baseline — classified, not alerted
});

/**
 * Evaluate drift for one canonical Verse. PURE.
 *
 * @param {object} params
 * @param {object|null} params.baselineProvenance  revision-1 impact.provenance
 * @param {object|null} params.currentBuilderConfig verses.builder_config now
 * @param {string} [params.expectedTranslatorVersion]
 * @returns {{ status:string, alert:boolean, detail?:object }}
 */
export function evaluateVerseDrift({ baselineProvenance, currentBuilderConfig, expectedTranslatorVersion }) {
  if (!baselineProvenance || !baselineProvenance.legacySourceHash) {
    return { status: DRIFT_STATUS.NO_BASELINE, alert: false };
  }
  if (expectedTranslatorVersion && baselineProvenance.translatorVersion
      && baselineProvenance.translatorVersion !== expectedTranslatorVersion) {
    return {
      status: DRIFT_STATUS.TRANSLATOR_VERSION_MISMATCH,
      alert: false, // explicit, informational (a translator upgrade is not raw drift)
      detail: { baselineTranslator: baselineProvenance.translatorVersion, expected: expectedTranslatorVersion },
    };
  }
  const current = legacySourceHash(currentBuilderConfig || {});
  if (current !== baselineProvenance.legacySourceHash) {
    return {
      status: DRIFT_STATUS.RAW_LEGACY_CHANGED,
      alert: true, // unexpected raw legacy write to a canonical verse — ALERT
      detail: { baselineHashPrefix: baselineProvenance.legacySourceHash.slice(0, 8), currentHashPrefix: current.slice(0, 8) },
    };
  }
  return { status: DRIFT_STATUS.OK, alert: false };
}

/**
 * Run a full drift scan over the canonical Verses. Read-only + idempotent.
 * Aggregate-safe output (opaque ids, hashes prefixes, counts — no private data).
 *
 * @param {object} params
 * @param {object} params.model  { listCanonicalVerses, readRevisionOneProvenance, readBuilderConfig }
 * @param {string} [params.expectedTranslatorVersion]
 * @returns {Promise<{scanned:number, ok:number, alerts:Array, classified:object}>}
 */
export async function runDriftScan({ model, expectedTranslatorVersion }) {
  const verses = await model.listCanonicalVerses(); // [{ verse_id }]
  const classified = { ok: 0, no_baseline: 0, translator_version_mismatch: 0, raw_legacy_changed: 0 };
  const alerts = [];
  for (const v of verses) {
    const baselineProvenance = await model.readRevisionOneProvenance(v.verse_id);
    const currentBuilderConfig = await model.readBuilderConfig(v.verse_id);
    const d = evaluateVerseDrift({ baselineProvenance, currentBuilderConfig, expectedTranslatorVersion });
    classified[d.status] = (classified[d.status] || 0) + 1;
    if (d.alert) alerts.push({ verseId: v.verse_id, status: d.status, detail: d.detail });
  }
  return { scanned: verses.length, ok: classified.ok, alerts, classified };
}
