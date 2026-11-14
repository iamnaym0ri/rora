/**
 * VERSE PROFILE PICTURE AND BANNER — pending slots (media safety M04.4,
 * contract §3.1 `pending_target`, §3.4).
 *
 * A new Verse persona picture or banner never goes live on upload. It is
 * staged privately and admitted into a pending slot: subject `verse_profile`,
 * id `<subaccountId>:<slot>`. The persona keeps the last released value until
 * the database's release path installs the new one into
 * `verse_sub_accounts.profiledata.<slot>`. The persona itself is not held, so
 * a pending picture never hides the persona or its posts.
 *
 * The settings writers (PATCH/PUT /verses/settings, /settings/path) accept a
 * URL for `profile.pfp` / `profile.banner` only when it clears the field,
 * keeps the current value, names this slot's pending value (the live value is
 * then kept until release), names a bundled Rora asset, or names a value this
 * persona already had released. Anything else — an outside URL, someone
 * else's object, a staged object that was never admitted — is refused with
 * `external_media_unverified`. Without this a client could write any URL into
 * the persona (and its settings copy), which binds the object and serves it.
 *
 * Release 2.2.18 (owner item 15, owner decision 13 Nov: "it should function like rora mains"): a Verse picture or
 * banner takes exactly Main's profile-picture path. Layer 1 (known-content and child-safety matching) runs at upload
 * as for every staged file; layer 2 is the worker's SafeSearch under the 8 Nov rule (refused only when certain,
 * published when unsure or uncheckable); then the database releases it. It never starts with a person:
 *   - the admission object now carries the stored bucket and key. The Verse upload helper returns them as
 *     storageBucket/storageObjectKey (and the ready object as `admissionObject`), and this module rebuilt the
 *     object from the reshaped upload, so both fields were null. The worker reads an object by bucket and key, so
 *     every Verse picture failed `object_reference_missing`, was recorded `screening_unavailable` and waited for a
 *     person: the "checks are stuck" the owner saw. Main's objects always carried both;
 *   - the admission is Main's (buildMediaAdmission, no "start with a person" wrapper): the upload route refuses a
 *     non-image class first, exactly as Main's does, so an image always names its capability;
 *   - a save that names the pending value no longer writes the kept old value into the settings copy;
 *   - the owner's settings read carries the latest decision per slot (profileMediaDecisions, last 24 hours).
 */

import { admitSlotMedia, latestAdmissions } from "../../roraArch/models/mediaAdmissionModel.js";
import { resolveProfileUrlInput } from "../../roraArch/services/profileMediaAdmission.js";
import {
  admissionObjectFromUpload,
  buildMediaAdmission,
  initialOwnerAdmissionView,
  logAdmission,
  ownerAdmissionView,
} from "../../shared/mediaAdmission.js";
import { mediaError } from "../../shared/mediaErrors.js";
import { canonicalizeMediaUrl } from "../../mediaArch/mediaProjection.js";
import { slotAdmissionError } from "./verseSlotMediaAdmission.js";
import { supabase } from "../../shared/db.js";

export const VERSE_PROFILE_SUBJECT = "verse_profile";
export const VERSE_PROFILE_SLOTS = Object.freeze(["pfp", "banner"]);

export const verseProfileSlotSubjectId = (subAccId, slot) => `${Number(subAccId)}:${slot}`;

/** What the release path installs (contract §3.4 `pending_target`). */
// The installer's shape for a persona (DB migration 07): `path` is under
// `profiledata`, the row must belong to the admission's owner. The database
// never installs an older admission over a newer released one for the same
// slot (it supersedes it instead).
export function verseProfileSlotTarget(subAccId, slot, value) {
  return {
    table: "verse_sub_accounts",
    key: { id: Number(subAccId) },
    path: [slot],
    value,
  };
}

function profileOf(subAcc) {
  const pd = subAcc?.profiledata;
  if (pd && typeof pd === "object") return pd;
  try { return JSON.parse(pd) || {}; } catch { return {}; }
}

export const PROFILE_MEDIA_DECISION_WINDOW_MS = 24 * 60 * 60 * 1000;
const DECIDED_STATES = new Set(["released", "refused", "failed"]);

/**
 * Release 2.2.18 (owner item 15): the latest decision per slot from the last 24 hours, `{ pfp?: { state, since } }`,
 * from the newest admission of each slot. A slot whose newest admission is still open (or was superseded or
 * cancelled) has none: a pending slot is in pendingProfileMedia instead. Pure.
 */
export function profileMediaDecisionsFrom(latestBySlot, { now = Date.now() } = {}) {
  const out = {};
  for (const slot of VERSE_PROFILE_SLOTS) {
    const row = latestBySlot?.[slot];
    if (!row || !DECIDED_STATES.has(row.state)) continue;
    const since = (row.state === "released" ? row.released_at : null) || row.decided_at || null;
    const at = Date.parse(since || "");
    if (!Number.isFinite(at) || now - at > PROFILE_MEDIA_DECISION_WINDOW_MS || at - now > 60_000) continue;
    out[slot] = { state: row.state, since: new Date(at).toISOString() };
  }
  return out;
}

/** Pending and released values for this persona's slots, and each slot's newest admission (`latest`). */
export async function verseProfileSlotState(subAccId, { db = supabase } = {}) {
  const ids = VERSE_PROFILE_SLOTS.map((slot) => verseProfileSlotSubjectId(subAccId, slot));
  const latestRows = await latestAdmissions(VERSE_PROFILE_SUBJECT, ids, { db });
  const pending = {};
  const latest = {};
  for (const slot of VERSE_PROFILE_SLOTS) {
    const row = latestRows.get(verseProfileSlotSubjectId(subAccId, slot));
    if (row) latest[slot] = row;
    if (row && (row.state === "checking" || row.state === "awaiting_review")) pending[slot] = row;
  }
  const released = {};
  const { data, error } = await db.from("media_admissions").select("subject_id, pending_target")
    .eq("subject_type", VERSE_PROFILE_SUBJECT).in("subject_id", ids).eq("state", "released")
    .order("released_at", { ascending: false }).limit(40);
  if (!error) {
    for (const row of data || []) {
      const slot = String(row.subject_id).split(":")[1];
      const value = row?.pending_target?.value;
      if (VERSE_PROFILE_SLOTS.includes(slot) && typeof value === "string" && value) (released[slot] ||= []).push(value);
    }
  }
  return { pending, released, latest };
}

/** Stage-and-admit one slot. `uploaded` is the `uploadToBucket` result. */
export async function admitVerseProfileSlot({ subAcc, slot, uploaded, mode, db = supabase }) {
  if (!VERSE_PROFILE_SLOTS.includes(slot)) throw new Error(`unknown Verse profile slot: ${slot}`);
  // 2.2.18 item 15: the Verse upload helper (verseService uploadChatAttachmentWithFallback) returns the stored
  // location as storageBucket/storageObjectKey and the ready admission object as `admissionObject`; a plain
  // uploadToBucket result carries bucket/objectKey. Either way the object names where the worker reads it.
  const object = uploaded?.admissionObject?.bucket && uploaded?.admissionObject?.objectKey
    ? uploaded.admissionObject
    : admissionObjectFromUpload({
        ...uploaded,
        bucket: uploaded?.bucket ?? uploaded?.storageBucket ?? null,
        objectKey: uploaded?.objectKey ?? uploaded?.storageObjectKey ?? null,
      });
  if (!object.bucket || !object.objectKey) throw mediaError("media_upload_transient", { reason: "admission_object_location_missing" });
  // Main's admission exactly (roraArch/services/profileMediaAdmission.js): the route has already refused any class
  // but an image, so the admission always names suitability.image and never starts with a person.
  const admission = buildMediaAdmission({ objects: [object], mode });
  const value = canonicalizeMediaUrl(uploaded.publicUrl) || uploaded.publicUrl;
  const row = await admitSlotMedia({
    subjectType: VERSE_PROFILE_SUBJECT,
    subjectId: verseProfileSlotSubjectId(subAcc.id, slot),
    ownerUserId: Number(subAcc.user_id),
    admission,
    pendingTarget: verseProfileSlotTarget(subAcc.id, slot, value),
  }, { db }).catch((cause) => { throw slotAdmissionError(cause); });
  logAdmission({ surface: `verse_profile_${slot}`, objects: [object], outcome: "admitted", held: true });
  return { row, value, view: ownerAdmissionView(row) || initialOwnerAdmissionView(admission, row?.admitted_at || null) };
}

/**
 * Sanitize the `pfp` / `banner` fields of a profile settings object before it
 * is persisted. Returns `{ profile, pending }` where `profile` carries the
 * values that may go live now and `pending` the owner's view of any slot that
 * stays pending. Throws `external_media_unverified` for anything else.
 */
export async function sanitizeVerseProfileMediaFields({ subAcc, profile, state = null, db = supabase }) {
  if (!profile || typeof profile !== "object" || Array.isArray(profile)) return { profile, pending: {} };
  const touched = VERSE_PROFILE_SLOTS.filter((slot) => Object.prototype.hasOwnProperty.call(profile, slot));
  if (!touched.length) return { profile, pending: {} };
  const live = profileOf(subAcc);
  // Clearing, keeping the live value and bundled assets need no lookup; only a
  // genuinely new value is checked against the persona's admissions.
  const needsLookup = touched.some((slot) => {
    const value = profile[slot];
    if (value == null || value === "") return false;
    if (typeof value !== "string") return JSON.stringify(value) !== JSON.stringify(live[slot] ?? null);
    const current = typeof live[slot] === "string" ? live[slot] : null;
    return !(current && (value === current || canonicalizeMediaUrl(value) === canonicalizeMediaUrl(current)))
      && !/^\/brand\/[a-z0-9._-]{1,80}\.(?:png|jpe?g|webp|svg)$/i.test(value);
  });
  let slotState = state || { pending: {}, released: {} };
  if (needsLookup && !state) {
    try {
      slotState = await verseProfileSlotState(subAcc.id, { db });
    } catch (cause) {
      // A value that cannot be verified is not installed (fail closed); the
      // save can be retried.
      throw mediaError("temporarily_unavailable", { cause, reason: "profile_media_state_unavailable" });
    }
  }
  const out = { ...profile };
  const pending = {};
  for (const slot of touched) {
    const input = typeof out[slot] === "string" ? out[slot] : (out[slot] == null ? "" : null);
    if (input === null) {
      // A non-string value (a Channel Hub/Reader `{resourceId}` descriptor) is
      // owned by the Resource admission path: it may be re-sent unchanged,
      // never introduced through this URL field.
      if (JSON.stringify(out[slot]) === JSON.stringify(live[slot] ?? null)) continue;
      throw mediaError("external_media_unverified");
    }
    const current = typeof live[slot] === "string" ? live[slot] : null;
    const pendingRow = slotState.pending?.[slot] || null;
    const resolved = resolveProfileUrlInput({
      input,
      current,
      pendingValue: pendingRow?.pending_target?.value || null,
      released: slotState.released?.[slot] || [],
    });
    if (resolved.pending && pendingRow) {
      // 2.2.18 item 15: the slot stays as it is until release. The kept live value is NOT written back: the settings
      // copy used to store it, and the profile read let that copy override the picture the release installed.
      delete out[slot];
      const view = ownerAdmissionView(pendingRow);
      if (view) pending[slot] = view;
      continue;
    }
    out[slot] = resolved.value ?? null;
  }
  return { profile: out, pending };
}
