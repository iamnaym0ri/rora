/**
 * BOARD COVERS AND VERSE DESIGN VISUALS — pending slots (media safety M04.4,
 * contract §3.1 `pending_target`, §3.4; DB migration 07
 * `media_safety_install_slot_v1`).
 *
 * A new board cover or Verse design image is staged privately and admitted;
 * the live field keeps its last released value until release. Neither surface
 * has a moderation subject row (the database holds no `board_cover` /
 * `verse_visual` state), so a pending image never hides the board or the Verse.
 *
 * pending_target, exactly the installer's allowlisted shape
 * ({table, key, column?, path?, value, objectKey?}; other keys are ignored):
 *
 *   board_cover   { table: "verse_boards", key: { id }, column: "cover_image_url",
 *                   value: <url>, objectKey: <stored key> }
 *   verse_visual  { table: "verses", key: { verse_id }, path: ["showcase", <field>],
 *                   value: <url>, positionField?, position?, previousValue? }
 *                 The database installs builder_config.showcase.<field> in the
 *                 release transaction. The API's release effect then pushes it
 *                 through the canonical Verse configuration writer
 *                 (verseService.applyReleasedVerseDesignVisual) so canonical
 *                 Verses and the compiled payload carry it, together with the
 *                 image position the database does not install.
 *
 * The database never installs an older admission over a newer released one
 * for the same subject (it supersedes instead); it does not compare against
 * `previousValue`, which is the API's own guard for the canonical write.
 */

import { admitSlotMedia, latestAdmissions } from "../../roraArch/models/mediaAdmissionModel.js";
import {
  admissionObjectFromUpload,
  buildMediaAdmission,
  initialOwnerAdmissionView,
  logAdmission,
  ownerAdmissionView,
} from "../../shared/mediaAdmission.js";
import { canonicalizeMediaUrl } from "../../mediaArch/mediaProjection.js";
import { mediaError } from "../../shared/mediaErrors.js";
import { supabase } from "../../shared/db.js";

export const BOARD_COVER_SUBJECT = "board_cover";
export const VERSE_VISUAL_SUBJECT = "verse_visual";

export const verseVisualSubjectId = (verseId, slot) => `${Number(verseId)}:${slot}`;

export function boardCoverTarget({ boardId, url, objectKey }) {
  return {
    table: "verse_boards",
    key: { id: String(boardId) },
    column: "cover_image_url",
    value: url,
    ...(objectKey ? { objectKey } : {}),
  };
}

export function verseVisualTarget({ verseId, field, value, positionField = null, position = null, previousValue = null }) {
  return {
    table: "verses",
    key: { verse_id: Number(verseId) },
    path: ["showcase", field],
    value,
    // Ignored by the installer; read by the API's release effect.
    ...(positionField && position ? { positionField, position } : {}),
    previousValue: previousValue || null,
  };
}

async function admit({ subjectType, subjectId, ownerUserId, uploaded, mode, pendingTarget, surface, db }) {
  const object = admissionObjectFromUpload(uploaded);
  const admission = buildMediaAdmission({ objects: [object], mode });
  let row;
  try {
    row = await admitSlotMedia({ subjectType, subjectId, ownerUserId: Number(ownerUserId), admission, pendingTarget }, { db });
  } catch (cause) {
    throw slotAdmissionError(cause);
  }
  logAdmission({ surface, objects: [object], outcome: "admitted", held: true });
  return { row, view: ownerAdmissionView(row) || initialOwnerAdmissionView(admission, row?.admitted_at || null) };
}

/**
 * A failed slot admission is a typed refusal (RMS02 from the admission write
 * guard, a missing table, a transient write failure): the upload is staged
 * but nothing is installed, and the client may retry.
 */
export function slotAdmissionError(cause) {
  const code = String(cause?.code || "");
  if (code === "media_uploads_paused" || code === "temporarily_unavailable") return cause;
  return mediaError("temporarily_unavailable", {
    cause,
    reason: code === "RMS02" ? "admission_write_forbidden" : "slot_admission_failed",
  });
}

export async function admitBoardCover({ boardId, ownerUserId, uploaded, mode, db = supabase }) {
  const url = canonicalizeMediaUrl(uploaded.publicUrl) || uploaded.publicUrl;
  return admit({
    subjectType: BOARD_COVER_SUBJECT,
    subjectId: String(boardId),
    ownerUserId,
    uploaded,
    mode,
    surface: "board_cover",
    pendingTarget: boardCoverTarget({ boardId, url, objectKey: uploaded.objectKey }),
    db,
  });
}

export async function admitVerseVisual({ verseId, ownerUserId, slot, field, positionField, position, uploaded, mode, previousValue = null, db = supabase }) {
  const value = canonicalizeMediaUrl(uploaded.publicUrl) || uploaded.publicUrl;
  return admit({
    subjectType: VERSE_VISUAL_SUBJECT,
    subjectId: verseVisualSubjectId(verseId, slot),
    ownerUserId,
    uploaded,
    mode,
    surface: `verse_visual_${slot}`,
    pendingTarget: verseVisualTarget({ verseId, field, value, positionField, position, previousValue }),
    db,
  });
}

/** The admission row an outbox row refers to (for API-applied releases). */
export async function readAdmission(admissionId, { db = supabase } = {}) {
  if (!admissionId) return null;
  const { data, error } = await db.from("media_admissions")
    .select("id, subject_type, subject_id, state, owner_user_id, pending_target, released_at")
    .eq("id", admissionId).maybeSingle();
  if (error) throw error;
  return data || null;
}

/**
 * The owner's view of each design-visual slot's newest admission that has not
 * been released (`checking`, `awaiting_review`, `refused`), as
 * `{ [slot]: { admission, review } | null }`. A slot that is live, or has no
 * admission, is null. Owner-only: the caller has checked ownership.
 */
export async function pendingVerseVisuals(verseId, slots, { db = supabase } = {}) {
  const keys = (slots || []).map(String);
  const rows = await latestAdmissions(VERSE_VISUAL_SUBJECT, keys.map((slot) => verseVisualSubjectId(verseId, slot)), { db });
  const out = {};
  for (const slot of keys) {
    const view = ownerAdmissionView(rows.get(verseVisualSubjectId(verseId, slot)));
    out[slot] = view && view.admission.state !== "released" ? view : null;
  }
  return out;
}
