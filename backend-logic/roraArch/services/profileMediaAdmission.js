// PROFILE MEDIA ADMISSION (media safety M04.4)
// ============================================================================
// A new profile picture, banner or background never goes live on upload. It is
// staged privately and admitted into a pending slot (`media_admissions` with
// `pending_target`); the live column keeps the last cleared value until the
// database's release path installs the new one (contract §3.4). The account's
// own `user_profile` moderation subject is NOT held — that would silence every
// push for the account (investigation §5.1.8) — each slot is its own subject,
// `<userId>:<column>` (media_safety_slot_target_check_v1 accepts `<key>:<slot>`
// with slot = pending_target.column), so a banner never supersedes a pending
// profile picture.
//
// URL inputs (pfpUrl/bannerUrl/backgroundUrl) cannot bypass this: a URL is
// accepted only when it clears the field, keeps the current value, names this
// slot's pending value or names a bundled Rora asset. Anything else is
// `external_media_unverified` — including an earlier picture, which could have
// been removed since: picking it again is a new upload, admitted again.
// (`released` stays a parameter for callers that vouch for their own list.)
import { uploadToBucket } from "../../shared/mediaUpload.js";
import { mediaClassForMime } from "../../shared/mediaClasses.js";
import { mediaError } from "../../shared/mediaErrors.js";
import {
  ADMISSION_SUBJECTS,
  admissionObjectFromUpload,
  buildMediaAdmission,
  initialOwnerAdmissionView,
  logAdmission,
  ownerAdmissionView,
} from "../../shared/mediaAdmission.js";
import { canonicalizeMediaUrl, projectMediaUrl } from "../../mediaArch/mediaProjection.js";
import { resolveProfilePicture } from "../contracts/profileDefaults.js";
import { admitSlotMedia, latestAdmissions } from "../models/mediaAdmissionModel.js";
import { supabase } from "../../shared/db.js";

export const PROFILE_SLOTS = Object.freeze({
  pfp: Object.freeze({ column: "profile_picture", urlField: "pfpUrl", folder: "pfp", changed: "pfp" }),
  banner: Object.freeze({ column: "banner_picture", urlField: "bannerUrl", folder: "banner", changed: "banner" }),
  background: Object.freeze({ column: "background_image", urlField: "backgroundUrl", folder: "background", changed: "background" }),
});

// `<key>:<slot>`: the key is pending_target.key.user_id, the slot its column.
export const profileSlotSubjectId = (userId, column) => `${Number(userId)}:${column}`;

/** What the release path installs (contract §3.4 `pending_target`). */
export function profileSlotTarget(userId, column, url) {
  return { surface: "main_profile", table: "user_profiles", key: { user_id: Number(userId) }, column, value: url };
}

function sameReference(input, stored) {
  if (!input || !stored) return false;
  if (input === stored) return true;
  const canonicalInput = canonicalizeMediaUrl(input);
  return canonicalInput === canonicalizeMediaUrl(stored) || input === projectMediaUrl(stored)
    || input === resolveProfilePicture(stored);
}

const BUNDLED_ASSET = /^\/brand\/[a-z0-9._-]{1,80}\.(?:png|jpe?g|webp|svg)$/i;

/**
 * The live value a URL input asks for, or a typed refusal.
 * `released` is the set of values this account had released for profile slots.
 */
export function resolveProfileUrlInput({ input, current, pendingValue = null, released = [] }) {
  const value = String(input ?? "").trim();
  if (!value) return { value: null };
  if (sameReference(value, current)) return { value: current, unchanged: true };
  if (!current && value === resolveProfilePicture(null)) return { value: current, unchanged: true };
  if (pendingValue && sameReference(value, pendingValue)) return { value: current, unchanged: true, pending: true };
  if (BUNDLED_ASSET.test(value)) return { value };
  const match = released.find((candidate) => sameReference(value, candidate));
  if (match) return { value: match };
  throw mediaError("external_media_unverified");
}

/** Pending (open) slot admissions for this account, by slot (newest per slot). */
export async function profileSlotState(userId, { db = supabase } = {}) {
  const ids = Object.values(PROFILE_SLOTS).map((slot) => profileSlotSubjectId(userId, slot.column));
  const latest = await latestAdmissions(ADMISSION_SUBJECTS.USER_PROFILE, ids, { db });
  const pending = {};
  for (const [name, slot] of Object.entries(PROFILE_SLOTS)) {
    const row = latest.get(profileSlotSubjectId(userId, slot.column));
    if (row && (row.state === "checking" || row.state === "awaiting_review")) pending[name] = row;
  }
  return { pending };
}

/** Owner-only additive view of pending slots: `{pfp?: {admission, review}, …}`. */
export function pendingProfileView(pending) {
  const out = {};
  for (const [name, row] of Object.entries(pending || {})) {
    const view = ownerAdmissionView(row);
    if (view) out[name] = view;
  }
  return out;
}

/** Stage one slot's file and admit it into the pending slot. */
export async function admitProfileSlotFile({ userId, slotName, file, mode }) {
  const slot = PROFILE_SLOTS[slotName];
  if (!slot) throw new Error(`unknown profile slot: ${slotName}`);
  if (mediaClassForMime(file?.mimetype) !== "image") throw mediaError("unsupported_media_type");
  const uploaded = await uploadToBucket({ file, folder: `users/${Number(userId)}/${slot.folder}`, ownerId: Number(userId) });
  const object = admissionObjectFromUpload(uploaded);
  const admission = buildMediaAdmission({ objects: [object], mode });
  const row = await admitSlotMedia({
    subjectType: ADMISSION_SUBJECTS.USER_PROFILE,
    subjectId: profileSlotSubjectId(userId, slot.column),
    ownerUserId: Number(userId),
    admission,
    pendingTarget: profileSlotTarget(userId, slot.column, uploaded.publicUrl),
  });
  logAdmission({ surface: `profile_${slotName}`, objects: [object], outcome: "admitted", held: true });
  return { row, url: uploaded.publicUrl, view: ownerAdmissionView(row) || initialOwnerAdmissionView(admission, row?.admitted_at || null) };
}
