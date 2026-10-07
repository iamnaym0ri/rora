/**
 * VERSE SURFACES ON THE ONE ADMISSION MECHANISM (contract §1, §3.3, §4.1, §4.3).
 *
 * There is one admission mechanism: `shared/mediaAdmission.js` (envelope,
 * revision, mode, owner view), `shared/mediaErrors.js` (typed errors),
 * `shared/mediaClasses.js` (classes and capabilities) and the database's
 * insert-hold triggers. This module only adds what the Verse surfaces need on
 * top: which schema objects each Verse surface requires before it may accept
 * media (fail CLOSED on an old or rolled-back schema), the policy version the
 * envelope is bound to, and small helpers the Verse handlers share.
 *
 * Nothing here can publish first: there is no mode that skips the hold, and
 * the database holds any message row with media whatever this module says.
 */

import { logger } from "../../shared/logger.js";
import {
  ADMISSION_MODES,
  admissionMode,
  admissionObjectFromUpload,
  buildMediaAdmission,
  initialOwnerAdmissionView,
  logAdmission,
  ownerAdmissionView,
  withOwnerAdmission,
} from "../../shared/mediaAdmission.js";
import { classifyCommitError, mediaError, sendMediaError, toTypedMediaError } from "../../shared/mediaErrors.js";
import { columnAvailable, tableAvailable } from "../../shared/schemaCapabilities.js";
import { requestMediaWorkerDispatch } from "../../shared/mediaWorkerDispatch.js";
import { getActivePolicyId } from "../../moderationArch/moderation/policyService.js";

export {
  ADMISSION_MODES,
  admissionMode,
  admissionObjectFromUpload,
  buildMediaAdmission,
  classifyCommitError,
  initialOwnerAdmissionView,
  logAdmission,
  mediaError,
  ownerAdmissionView,
  requestMediaWorkerDispatch,
  sendMediaError,
  toTypedMediaError,
  withOwnerAdmission,
};

export const VERSE_ADMISSION_SURFACES = Object.freeze({
  VERSE_DM: "verse_dm",
  VERSE_CHAT: "verse_chat",
  SLOT: "verse_slot",
});

// What each Verse surface needs from the schema before media may be written.
const REQUIREMENTS = Object.freeze({
  verse_dm: [["column", "dm_messages", "visible_at"], ["column", "dm_messages", "media_admission"], ["table", "media_admissions"]],
  verse_chat: [["column", "verse_chat_messages", "visible_at"], ["column", "verse_chat_messages", "media_admission"], ["table", "media_admissions"]],
  verse_slot: [["table", "media_admissions"]],
});

/**
 * Refuse new media unless it can be admitted privately on this surface:
 * `refuse_new`, an unknown surface, a schema without the admission objects or
 * a schema that cannot be inspected all answer a typed 503
 * `media_uploads_paused`. Text sends are unaffected. Returns the mode.
 */
export async function assertVerseMediaAdmissionReady({ surface, env = process.env, db, probe = { columnAvailable, tableAvailable } } = {}) {
  const mode = admissionMode(env);
  if (mode === ADMISSION_MODES.REFUSE_NEW) throw mediaError("media_uploads_paused", { reason: "admission_mode_refuse_new" });
  const requirements = REQUIREMENTS[surface];
  if (!requirements) throw mediaError("media_uploads_paused", { reason: "admission_surface_unknown" });
  try {
    for (const [kind, table, column] of requirements) {
      const ok = kind === "column"
        ? await probe.columnAvailable(table, column, db ? { db } : undefined)
        : await probe.tableAvailable(table, db ? { db, column: "id" } : { column: "id" });
      if (!ok) {
        logger.error({ context: "verse.media.admission.schema", surface, missing: `${table}${column ? `.${column}` : ""}` },
          "Media admission schema is missing; refusing new Verse media (text unaffected)");
        throw mediaError("media_uploads_paused", { reason: "admission_schema_unavailable" });
      }
    }
  } catch (error) {
    if (error?.code === "media_uploads_paused") throw error;
    throw mediaError("media_uploads_paused", { reason: "admission_schema_unverified", cause: error });
  }
  return mode;
}

/** The active policy version an admission is bound to; null is recorded honestly, never invented. */
export async function activePolicyVersionId({ read = getActivePolicyId } = {}) {
  try {
    return (await read()) || null;
  } catch (err) {
    logger.warn({ err, context: "verse.media.admission.policy" }, "Active policy unavailable for a media admission");
    return null;
  }
}

/**
 * The envelope a Verse message row carries in `media_admission`. The shared
 * builder decides revision, capabilities and any human hold; the policy
 * version the submission was admitted under is added for the database's
 * `media_safety_build_admission_v1` (which verifies it exists).
 */
export function buildVerseMessageAdmission({ objects, mode, policyVersionId = null, surface }) {
  const admission = buildMediaAdmission({ objects, mode });
  return {
    ...admission,
    ...(policyVersionId ? { policyVersionId } : {}),
    ...(surface ? { surface } : {}),
  };
}

/** The class used to label a stored attachment item for clients. */
export function attachmentKindForClass(mediaClass, mime) {
  if (mediaClass === "image" || mediaClass === "animated_image") return "image";
  if (mediaClass === "video") return "video";
  if (mediaClass === "audio") return "audio";
  const base = String(mime || "").split("/")[0];
  return base === "image" || base === "video" || base === "audio" ? base : "file";
}

/** Typed answer for an upload/staging failure, or false when it is not one. */
export function sendVerseMediaError(res, error, options) {
  return sendMediaError(res, error, options);
}

/**
 * The sender's view of a just-inserted held message. The database completes
 * the envelope (admissionId, state, heldAt); when it is on the returned row it
 * wins, otherwise the view is derived from what was sent.
 */
export function withInsertedAdmissionView(projected, row, admission) {
  if (!admission) return projected;
  // The stored envelope (object digests, admission id) is the database's
  // record, not part of the message contract: the owner gets the view below.
  if (projected && typeof projected === "object" && "media_admission" in projected) {
    const { media_admission: _envelope, ...rest } = projected;
    projected = rest;
  }
  const stored = row?.media_admission && typeof row.media_admission === "object" ? row.media_admission : null;
  const envelope = stored || admission;
  const since = envelope.heldAt || row?.created_at || null;
  const human = envelope.state === "awaiting_review" || Boolean(envelope.hold);
  const view = {
    admission: {
      state: human ? "awaiting_review" : "checking",
      since,
      ...(human && (envelope.hold?.reason || envelope.holdReason) ? { reasonCode: envelope.hold?.reason || envelope.holdReason } : {}),
    },
    review: { stage: human ? "human" : "automated" },
  };
  return withOwnerAdmission(projected, view, { held: true });
}
