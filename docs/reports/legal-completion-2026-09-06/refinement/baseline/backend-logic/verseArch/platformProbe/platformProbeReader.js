// COMMAND PANEL V2 — Phase 7.2 §3.4. One probe read, one freshness answer per
// declared signal.
//
// The same shape as `platformHeartbeatReader.js`: a bounded read at the
// boundary, a PURE evaluator behind it, and a failure that degrades into named
// unavailability rather than into silence or a zero.
//
// Never throws. A failed read returns `readOk: false`, every signal reads
// `read_failed`, and every claim that depends on freshness is withdrawn — §4.5's
// rule applied at the boundary rather than trusted to each caller.

import { platformProbeModel as defaultModel } from "./platformProbeModel.js";
import { evaluateProbeFreshness } from "./platformProbeFreshness.js";
import { PROBE_CADENCE_SECONDS } from "./platformProbeContract.js";

export async function readProbeFreshness({
  vocabulary = null,
  recipeKey = null,
  now = new Date(),
  model = defaultModel,
  cadenceSeconds = PROBE_CADENCE_SECONDS,
} = {}) {
  let read;
  try {
    read = await model.readLatestObservations();
  } catch {
    read = { ok: false, code: "PROBE_READ_THREW" };
  }
  const evaluated = evaluateProbeFreshness({
    observations: read?.ok ? read.observations : new Map(),
    vocabulary,
    recipeKey,
    now,
    readOk: read?.ok === true,
  });
  return Object.freeze({
    readOk: read?.ok === true,
    readCode: read?.ok ? null : (read?.code || "PROBE_READ_FAILED"),
    cadenceSeconds,
    signals: evaluated.signals,
    byMetricKey: evaluated.byMetricKey,
    checkedAt: (now instanceof Date ? now : new Date(now)).toISOString(),
  });
}
