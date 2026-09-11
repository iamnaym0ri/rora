// RORA CONTROL PLANE — Phase 2, Core K's worked example.
//
// Scenario A in the brief: a Moderator opens a read-only moderation inspection.
// It looks like the cheapest operation in the registry and it is the one that
// most needs the sensitive-read model, because of what it reads: the moderation
// state of a subject that lives INSIDE somebody's Verse.
//
// So it is classified `sensitive_read`, not `read_only`, and the risk policy
// therefore demands a stated purpose and a DURABLE audit row before the read
// happens. The recon found the mirror-image defect in the Support router — a
// comment claiming all reads were audited over code that audited none — and the
// remedy is not a better comment.
//
// The existing `/queue/item/:subjectType/:subjectId` route is untouched. This
// is an additional, purpose-bound path through the control plane, not a
// replacement for a working Phase 1 surface.

import * as repository from "../../moderationArch/moderation/repository.js";

/**
 * Read one subject's platform moderation state.
 *
 * Propagates `ModerationStateUnavailableError` deliberately. Phase 1 made
 * suppression uncertainty fail closed; an adapter that swallowed the error and
 * returned `null` would re-open exactly that hole, and `null` here would read
 * as "this subject has no moderation state" — the reassuring answer for a
 * subject that might be quarantined.
 */
export async function inspectModerationSubject({ params = {} } = {}) {
  const subjectType = String(params.subjectType || "").trim();
  const subjectId = String(params.subjectId || "").trim();
  if (!subjectType || !subjectId) {
    throw Object.assign(new Error("subjectType and subjectId are required"), {
      status: 400,
      code: "moderation_subject_required",
      // Validation, thrown before anything was read or written. This is the
      // ONE flag the engine accepts as an assertion that nothing happened.
      preEffect: true,
    });
  }
  const state = await repository.getSubjectState(subjectType, subjectId);
  return {
    subjectType,
    subjectId,
    // `found: false` is a different fact from a failed read, and the caller can
    // tell them apart because a failed read never gets here.
    found: Boolean(state),
    state: state || null,
  };
}
