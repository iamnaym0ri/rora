// RORA CONTROL PLANE — Phase 5. THE VERSE CONTAINMENT ADAPTERS.
//
// Three operations, and the shape of the set is the §54 answer: `restrict` and
// `quarantine` each have exactly one `release` that undoes them, and all three
// verify by re-reading the state they claim to have set.
//
// The scope every one of them builds is `verse-envelope:<id>` — never
// `verse-internal`. That is what keeps containment on the platform side of the
// moat structurally rather than by convention: `relate(platform,
// verse-envelope:X)` is a covered scope for a platform operator, and no part of
// this file could reach inside the Verse even if it tried, because the
// capability's `scopeTypes` do not include the internal one.

import { containmentService } from "../../verseSupportArch/verseContainmentService.js";
import { CONTAINMENT_STATE, describeContainment } from "../../verseSupportArch/verseContainmentGate.js";
import { humanBehind } from "../actor.js";

export async function inspectContainment({ params = {} } = {}) {
  if (params.verseId) {
    return {
      contract: describeContainment(),
      verseId: String(params.verseId),
      history: await containmentService.history(params.verseId, { limit: params.limit }),
    };
  }
  const [active, counts] = await Promise.all([containmentService.list({ limit: params.limit }), containmentService.counts()]);
  return { contract: describeContainment(), active, counts };
}

export function previewContain(params = {}) {
  return containmentService.preview({
    verseId: params.verseId,
    state: params.state || CONTAINMENT_STATE.RESTRICTED,
    reason: params.reason,
  });
}

export function previewQuarantine(params = {}) {
  return containmentService.preview({
    verseId: params.verseId, state: CONTAINMENT_STATE.QUARANTINED, reason: params.reason,
  });
}

export function previewRelease(params = {}) {
  return containmentService.preview({
    verseId: params.verseId, state: CONTAINMENT_STATE.NORMAL, reason: params.reason,
  });
}

function applier(state) {
  return async function execute({ actor, params = {}, ctx = {} }) {
    const human = humanBehind(actor);
    return containmentService.apply({
      verseId: params.verseId,
      state,
      reason: params.reason,
      accountId: human?.id ?? null,
      actorTier: human?.tier ?? null,
      incidentId: params.incidentId || null,
      correlationId: ctx.correlationId || null,
    });
  };
}

export const executeRestrictVerse = applier(CONTAINMENT_STATE.RESTRICTED);
export const executeQuarantineVerse = applier(CONTAINMENT_STATE.QUARANTINED);

export async function executeReleaseVerse({ actor, params = {}, ctx = {} }) {
  const human = humanBehind(actor);
  return containmentService.lift({
    verseId: params.verseId,
    reason: params.reason,
    accountId: human?.id ?? null,
    actorTier: human?.tier ?? null,
    incidentId: params.incidentId || null,
    correlationId: ctx.correlationId || null,
  });
}

export function verifyRestrictVerse({ params }) {
  return containmentService.verify({ verseId: params.verseId, expected: CONTAINMENT_STATE.RESTRICTED });
}

export function verifyQuarantineVerse({ params }) {
  return containmentService.verify({ verseId: params.verseId, expected: CONTAINMENT_STATE.QUARANTINED });
}

export function verifyReleaseVerse({ params }) {
  return containmentService.verify({ verseId: params.verseId, expected: CONTAINMENT_STATE.NORMAL });
}
