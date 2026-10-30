// PS-SAFE-API-012 copy removal (TAKE IT DOWN Act: remove the reported image and
// make reasonable efforts against known identical copies; coordinator decision
// on #1359, release 2 waits for it).
//
// At the portal's `removed` decision the operator names the Rora items the
// notice points to. Before anything is removed, every live item showing the
// same image is found:
//   - the image hash is the one admission records for every upload
//     (media_upload_stages.sha256 with its object_id, kept while the object
//     exists; Channel Hub attachments carry their own sha256). Nothing is
//     backfilled (owner, 30 Oct): objects without an admission hash (historical
//     stock imagery) are counted as `unhashedObjects`, never guessed;
//   - every live owned object with that hash, then every active reference to it
//     (media_storage_references), mapped to the moderation subject that shows it;
//   - references to content that is not a moderation subject (Verse covers,
//     resources, Channel Hub messages) are listed for a person to remove.
// Each named item and each copy is then removed through the portal's existing
// removal (the router's performContentRemoval: guard, admission, moderation
// event, audit; the media gateway withholds a removed subject's bytes and the
// state change invalidates the CDN). Every outcome is recorded truthfully.
import { supabase } from "../../shared/db.js";
import { resolveReportSubjectOwner } from "../moderation/reportContext.js";
import { subjectReviewObjects } from "./subjectMediaReviewService.js";

export const TAKEDOWN_REMOVAL_VERSION = "takedown-removal-2026-10-30.1";
// Non-consensual intimate imagery is unlawful to publish (TAKE IT DOWN Act).
export const TAKEDOWN_REASON_CODES = Object.freeze(["illegal_content"]);
export const MAX_NAMED_SUBJECTS = 20;
export const MAX_COPIES = 200;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const BIGINT = /^[1-9][0-9]{0,18}$/;
const HEX = /^[0-9a-f]{64}$/;

// The subject types a notice can name, and the shape of their ids.
const NAMEABLE = Object.freeze({
  post: BIGINT, comment: BIGINT, main_dm_message: BIGINT, verse_dm_message: UUID,
  verse_chat_message: UUID, user_profile: BIGINT, verse_profile: BIGINT,
});
// media_storage_references.source_table → moderation subject type. The
// reference index keys each table by the same column the subject uses.
const TABLE_SUBJECT = Object.freeze({
  rora_posts: "post", main_messages: "main_dm_message", dm_messages: "verse_dm_message",
  verse_chat_messages: "verse_chat_message", user_profiles: "user_profile", verse_sub_accounts: "verse_profile",
});

function fail(status, code, message) {
  return Object.assign(new Error(message), { status, code });
}

/** The named items of a removal decision: 1-20 known subjects, ids in their shape, no duplicates. */
export function parseNamedSubjects(input) {
  if (!Array.isArray(input) || input.length < 1 || input.length > MAX_NAMED_SUBJECTS) {
    throw fail(400, "takedown_subjects_required", "Name the Rora items to remove (1 to 20)");
  }
  const out = [];
  const seen = new Set();
  for (const item of input) {
    const subjectType = String(item?.subjectType || "");
    const subjectId = String(item?.subjectId ?? "").trim();
    const shape = Object.hasOwn(NAMEABLE, subjectType) ? NAMEABLE[subjectType] : null;
    if (!shape || !shape.test(subjectId)) throw fail(400, "takedown_subjects_invalid", "An item type or id is not valid");
    const key = `${subjectType}:${subjectId.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ subjectType, subjectId });
  }
  return out;
}

async function rows(query) {
  const { data, error } = await query;
  if (error) throw fail(503, "takedown_copy_lookup_unavailable", "The copy lookup is unavailable");
  return Array.isArray(data) ? data : data ? [data] : [];
}

/**
 * Every live item that shows the same image as a named item. Read-only.
 * Returns { namedObjects, hashes, unhashedObjects, copies: [{subjectType, subjectId}],
 * manual: [{sourceTable, sourceId, reason}], truncated }. Never returns a key or hash.
 */
export async function findIdenticalCopies(named, { db = supabase, objectsOf = subjectReviewObjects } = {}) {
  const objects = [];
  for (const s of named) {
    const { items } = await objectsOf(s.subjectType, s.subjectId, { db });
    for (const it of items || []) objects.push({ bucket: it.bucket, objectKey: it.objectKey });
  }
  const result = { namedObjects: objects.length, hashes: 0, unhashedObjects: 0, copies: [], manual: [], truncated: false };
  if (!objects.length) return result;

  const stages = await rows(db.from("media_upload_stages").select("bucket, object_key, sha256")
    .in("object_key", [...new Set(objects.map((o) => o.objectKey))]));
  const hashes = new Set();
  for (const o of objects) {
    const stage = stages.find((x) => x.bucket === o.bucket && x.object_key === o.objectKey && HEX.test(String(x.sha256 || "")));
    if (stage) hashes.add(stage.sha256);
    else result.unhashedObjects += 1;
  }
  result.hashes = hashes.size;
  if (!hashes.size) return result;

  // Every staged upload with that hash, then the live ones in the registry.
  const matches = (await rows(db.from("media_upload_stages").select("object_id, bucket, object_key").in("sha256", [...hashes])))
    .filter((m) => m.object_id);
  const objectIds = [...new Set(matches.map((m) => String(m.object_id)))];
  const registry = objectIds.length ? await rows(db.from("owned_media_objects").select("id, bucket, object_key, deleted_at").in("id", objectIds)) : [];
  const live = registry.filter((o) => o.deleted_at == null).map((o) => ({ bucket: o.bucket, objectKey: o.object_key }));
  const refs = live.length ? await rows(db.from("media_storage_references").select("bucket, object_key, source_table, source_id, active")
    .in("object_key", [...new Set(live.map((k) => k.objectKey))]).eq("active", true)) : [];

  const named_ = new Set(named.map((s) => `${s.subjectType}:${String(s.subjectId).toLowerCase()}`));
  const seen = new Set();
  for (const r of refs) {
    if (!live.some((k) => k.bucket === r.bucket && k.objectKey === r.object_key)) continue;
    const subjectType = Object.hasOwn(TABLE_SUBJECT, String(r.source_table)) ? TABLE_SUBJECT[r.source_table] : null;
    if (subjectType) {
      const key = `${subjectType}:${String(r.source_id).toLowerCase()}`;
      if (named_.has(key) || seen.has(key)) continue;
      seen.add(key);
      if (result.copies.length >= MAX_COPIES) { result.truncated = true; continue; }
      result.copies.push({ subjectType, subjectId: String(r.source_id) });
    } else {
      const key = `${r.source_table}:${r.source_id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      result.manual.push({ sourceTable: String(r.source_table), sourceId: String(r.source_id), reason: "no_moderation_subject" });
    }
  }
  // Channel Hub attachments are staged separately and carry their own hash.
  const hub = await rows(db.from("channel_hub_message_attachments").select("id, message_id").in("sha256", [...hashes]));
  for (const h of hub) {
    const key = `channel_hub_messages:${h.message_id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    result.manual.push({ sourceTable: "channel_hub_messages", sourceId: String(h.message_id), reason: "no_moderation_subject" });
  }
  return result;
}

/**
 * The owner a removal's moderation state needs when the item never had one
 * (nothing reported or screened it). Posts and comments use the report path's
 * resolver; messages and profiles are read here. Null when the item is gone.
 */
export async function resolveTakedownSubjectOwner(subjectType, subjectId, { db = supabase, resolve = resolveReportSubjectOwner } = {}) {
  if (subjectType === "post" || subjectType === "comment") return resolve(subjectType, subjectId, { db });
  const one = async (q) => (await rows(q.limit(1)))[0] || null;
  const subaccountOwner = async (subaccountId) => (subaccountId == null ? null
    : one(db.from("verse_sub_accounts").select("id, user_id").eq("id", String(subaccountId))));
  if (subjectType === "main_dm_message") {
    const m = await one(db.from("main_messages").select("id, sender_id").eq("id", String(subjectId)));
    return m ? { ownerUserId: m.sender_id ?? null, ownerSubaccountId: null, originArchitecture: "main", verseType: null } : null;
  }
  if (subjectType === "verse_dm_message" || subjectType === "verse_chat_message") {
    const table = subjectType === "verse_dm_message" ? "dm_messages" : "verse_chat_messages";
    const m = await one(db.from(table).select("id, sender_subaccount_id").eq("id", String(subjectId)));
    if (!m) return null;
    const sub = await subaccountOwner(m.sender_subaccount_id);
    return { ownerUserId: sub?.user_id ?? null, ownerSubaccountId: m.sender_subaccount_id ?? null, originArchitecture: "verse", verseType: null };
  }
  if (subjectType === "user_profile") {
    const p = await one(db.from("user_profiles").select("user_id").eq("user_id", String(subjectId)));
    return p ? { ownerUserId: p.user_id ?? null, ownerSubaccountId: null, originArchitecture: "main", verseType: null } : null;
  }
  if (subjectType === "verse_profile") {
    const sub = await subaccountOwner(subjectId);
    return sub ? { ownerUserId: sub.user_id ?? null, ownerSubaccountId: sub.id ?? null, originArchitecture: "verse", verseType: null } : null;
  }
  return null;
}

const OUTCOMES = new Set(["removed", "already_removed", "not_found", "failed"]);
async function settle(promise) {
  try {
    const r = await promise;
    return OUTCOMES.has(r?.outcome) ? { outcome: r.outcome, ...(r.code ? { code: r.code } : {}) } : { outcome: "failed", code: "unknown_outcome" };
  } catch (error) {
    const code = /^[a-z0-9_]{1,80}$/.test(String(error?.code || "")) ? error.code : "removal_failed";
    return { outcome: "failed", code };
  }
}

/**
 * Find the copies first (a removal can change what is live), then remove each
 * named item and each copy through `removeSubject`. `complete` is true only when
 * every NAMED item is removed or was already removed: only then may the notice
 * close as `removed`. Copy outcomes are recorded whatever they are, with the
 * items only a person can remove.
 */
export async function removeTakedownContent({ reference, named, findCopies, removeSubject, now = () => new Date() }) {
  const found = await findCopies(named);
  const subjects = [];
  for (const s of named) subjects.push({ ...s, via: "named", ...(await settle(removeSubject(s))) });
  for (const c of found.copies) subjects.push({ ...c, via: "copy", ...(await settle(removeSubject(c))) });
  const done = (s) => s.outcome === "removed" || s.outcome === "already_removed";
  const copies = subjects.filter((s) => s.via === "copy");
  return {
    complete: subjects.filter((s) => s.via === "named").every(done),
    record: {
      version: TAKEDOWN_REMOVAL_VERSION, reference, decidedAt: now().toISOString(),
      namedObjects: found.namedObjects, imageHashes: found.hashes, unhashedObjects: found.unhashedObjects,
      subjects, manual: found.manual, copiesTruncated: found.truncated,
      copiesRemoved: copies.filter(done).length, copiesOutstanding: copies.filter((s) => !done(s)).length + found.manual.length,
    },
  };
}
