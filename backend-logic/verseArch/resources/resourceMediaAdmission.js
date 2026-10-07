/**
 * RESOURCE MEDIA ADMISSION (media safety M04.4, contract §1, §3.1).
 *
 * `verse_resources.moderation_status` is the admission gate for Resource
 * bytes. Its CHECK admits only 'clean' | 'removed', so a file-backed Resource
 * is created `removed` and carries a pending marker,
 * `metadata.mediaAdmission = { state: "pending", since }`. Every reader
 * already requires `clean` (the public byte authority
 * `authorize_public_resource_media_v3`, the delegated image paths, the list
 * filter); the permission layer lets only the uploader resolve a pending
 * Resource (verseResourcePermissions.js), and a Verse-level "restore" cannot
 * flip it to `clean` (verseResourceService.moderateResource). A
 * `verse_resource` admission carries the exact staged object; its release sets
 * `moderation_status = 'clean'` in the release transaction (DB migration 07,
 * pending_target below). A refusal leaves it `removed`.
 *
 * Class policy follows the contract: images (and animated images) are
 * screened automatically; PDF and text Resources have no automated check at
 * launch and wait for a person (`unsupported_media_class`). Nothing here
 * screens or releases.
 */

import crypto from "node:crypto";
import { admitSlotMedia } from "../../roraArch/models/mediaAdmissionModel.js";
import { releasableSlotAdmission } from "../services/verseSlotMediaAdmission.js";
import {
  admissionMode,
  buildMediaAdmission,
  initialOwnerAdmissionView,
  logAdmission,
  ownerAdmissionView,
} from "../../shared/mediaAdmission.js";
import { admissionClassFor, normalizeMime } from "../../shared/mediaClasses.js";
import { supabase } from "../../shared/db.js";

export const RESOURCE_SUBJECT = "verse_resource";
/** The stored status of a Resource whose media admission has not released. */
export const RESOURCE_HELD_STATUS = "removed";
/** The effective status shown for it. */
export const RESOURCE_PENDING = "pending";
export const PENDING_MARKER_STATE = "pending";
export const WITHDRAWN_MARKER_STATE = "withdrawn_by_verse";

/** The marker a held Resource carries in `metadata.mediaAdmission`. */
export function pendingResourceMarker(now = new Date()) {
  return { state: PENDING_MARKER_STATE, since: now.toISOString() };
}

/** True while a Resource's media admission has not released it. */
export function isResourcePendingAdmission(row) {
  const marker = row?.metadata && typeof row.metadata === "object" ? row.metadata.mediaAdmission : null;
  return String(row?.moderation_status || "clean").toLowerCase() === RESOURCE_HELD_STATUS
    && Boolean(marker && typeof marker === "object" && [PENDING_MARKER_STATE, WITHDRAWN_MARKER_STATE].includes(marker.state));
}

/** What a reader is told: `pending` for a held Resource, else the stored value. */
export function effectiveResourceModerationStatus(row) {
  return isResourcePendingAdmission(row) ? RESOURCE_PENDING : String(row?.moderation_status || "clean");
}

/** The installer's shape (DB migration 07). */
export function resourceReleaseTarget(resourceId) {
  return {
    table: "verse_resources",
    key: { id: String(resourceId) },
    column: "moderation_status",
    value: "clean",
  };
}

/**
 * The admitted object for a staged Resource file. `prepareUploadBytes`
 * already normalised the bytes and MIME in place, so the digest is over the
 * exact stored bytes. Resources are not `owned_media_objects`; the object is
 * named by its storage location.
 */
export function resourceAdmissionObject(file, storage) {
  const buffer = Buffer.isBuffer(file?.buffer) ? file.buffer : null;
  const mime = normalizeMime(storage?.mime_type || file?.mimetype);
  return {
    objectId: null,
    sha256: buffer ? crypto.createHash("sha256").update(buffer).digest("hex") : null,
    mime,
    class: admissionClassFor({ mime, buffer }) || "unknown",
    bytes: buffer ? buffer.length : Number(storage?.size_bytes) || null,
    bucket: storage?.storage_bucket || null,
    objectKey: storage?.storage_object_key || null,
  };
}

/** Admit a just-created pending Resource. Returns the owner's view. */
export async function admitResourceMedia({ resourceId, ownerUserId, file, storage, mode = admissionMode(), db = supabase }) {
  const object = resourceAdmissionObject(file, storage);
  const admission = releasableSlotAdmission(buildMediaAdmission({ objects: [object], mode }));
  // The shared builder keeps {objectId, sha256, mime, class, bytes}; a Resource
  // has no object id, so its storage location rides along for the worker.
  admission.objects = admission.objects.map((entry) => ({ ...entry, bucket: object.bucket, objectKey: object.objectKey }));
  const row = await admitSlotMedia({
    subjectType: RESOURCE_SUBJECT,
    subjectId: String(resourceId),
    ownerUserId: Number(ownerUserId),
    admission,
    pendingTarget: resourceReleaseTarget(resourceId),
  }, { db });
  logAdmission({ surface: "verse_resource", objects: [object], outcome: "admitted", held: true });
  return { row, view: ownerAdmissionView(row) || initialOwnerAdmissionView(admission, row?.admitted_at || null) };
}

