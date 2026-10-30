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
//
// Continuation (iMac #1377 R3): one decision removes at most MAX_COPIES copies,
// and some copies need a person. Each decision is one RUN, recorded
// append-only (migration 06, takedown_removal_runs). A run is COMPLETE only
// when every named item and every copy is removed (or already was), every
// copy only a person can remove has been attested by the operator (in this
// run or an earlier one), and nothing was left beyond the batch or the scan;
// only a complete run closes the notice. Otherwise it stays open with its
// original deadline, and the next decision continues: the copy lookup skips
// items already removed, so each run moves past the last one, and each item is
// checked before it is removed (never removed twice blindly).
import { supabase } from "../../shared/db.js";
import { resolveReportSubjectOwner } from "../moderation/reportContext.js";
import { subjectReviewObjects } from "./subjectMediaReviewService.js";

export const TAKEDOWN_REMOVAL_VERSION = "takedown-removal-2026-10-30.2";
// Non-consensual intimate imagery is unlawful to publish (TAKE IT DOWN Act).
export const TAKEDOWN_REASON_CODES = Object.freeze(["illegal_content"]);
export const MAX_NAMED_SUBJECTS = 20;
export const MAX_COPIES = 200;
// Paged reads (PostgREST answers at most 1,000 rows a request); the scan stops
// at MAX_SCAN_ROWS per lookup and then says so (scanLimited), never silently.
const PAGE = 500;
export const MAX_SCAN_ROWS = 20_000;
const CHUNK = 100;
export const MAX_MANUAL_RESOLVED = 200;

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
/** Every row of an ordered query, page by page, up to MAX_SCAN_ROWS ({ rows, limited }). */
async function paged(build) {
  const out = [];
  for (let from = 0; from < MAX_SCAN_ROWS; from += PAGE) {
    const page = await rows(build().range(from, from + PAGE - 1));
    out.push(...page);
    if (page.length < PAGE) return { rows: out, limited: false };
  }
  return { rows: out, limited: true };
}
const chunks = (list, size = CHUNK) => { const out = []; for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size)); return out; };
const manualKey = (m) => `${m.sourceTable}:${m.sourceId}`;

/** The operator's attestations that copies only a person can remove were removed: [{sourceTable, sourceId}] (optional). */
export function parseManualResolved(input) {
  if (input == null) return [];
  if (!Array.isArray(input) || input.length > MAX_MANUAL_RESOLVED) throw fail(400, "takedown_manual_invalid", "List at most 200 items removed by hand");
  const out = new Map();
  for (const item of input) {
    const sourceTable = String(item?.sourceTable || "");
    const sourceId = String(item?.sourceId ?? "").trim();
    if (!/^[a-z_]{1,64}$/.test(sourceTable) || !/^[A-Za-z0-9_-]{1,64}$/.test(sourceId)) throw fail(400, "takedown_manual_invalid", "An item removed by hand is not valid");
    out.set(`${sourceTable}:${sourceId}`, { sourceTable, sourceId });
  }
  return [...out.values()];
}

/**
 * Every live item that shows the same image as a named item. Read-only.
 * Returns { namedObjects, hashes, unhashedObjects, copies: [{subjectType, subjectId}],
 * alreadyRemoved, remaining, manual: [{sourceTable, sourceId, reason}], truncated,
 * scanLimited }. `copies` is the next batch (at most MAX_COPIES) of copies not yet
 * removed; `remaining` counts those left beyond it. Never returns a key or hash.
 */
export async function findIdenticalCopies(named, { db = supabase, objectsOf = subjectReviewObjects } = {}) {
  const objects = [];
  for (const s of named) {
    const { items } = await objectsOf(s.subjectType, s.subjectId, { db });
    for (const it of items || []) objects.push({ bucket: it.bucket, objectKey: it.objectKey });
  }
  const result = { namedObjects: objects.length, hashes: 0, unhashedObjects: 0, copies: [], alreadyRemoved: 0, remaining: 0, manual: [], truncated: false, scanLimited: false };
  if (!objects.length) return result;

  const stages = [];
  for (const keys of chunks([...new Set(objects.map((o) => o.objectKey))])) {
    stages.push(...await rows(db.from("media_upload_stages").select("bucket, object_key, sha256").in("object_key", keys)));
  }
  const hashes = new Set();
  for (const o of objects) {
    const stage = stages.find((x) => x.bucket === o.bucket && x.object_key === o.objectKey && HEX.test(String(x.sha256 || "")));
    if (stage) hashes.add(stage.sha256);
    else result.unhashedObjects += 1;
  }
  result.hashes = hashes.size;
  if (!hashes.size) return result;
  const hashList = [...hashes];

  // Every staged upload with that hash, then the live ones in the registry.
  const matched = await paged(() => db.from("media_upload_stages").select("object_id, bucket, object_key").in("sha256", hashList).order("object_key", { ascending: true }));
  result.scanLimited ||= matched.limited;
  const objectIds = [...new Set(matched.rows.filter((m) => m.object_id).map((m) => String(m.object_id)))];
  const registry = [];
  for (const ids of chunks(objectIds)) registry.push(...await rows(db.from("owned_media_objects").select("id, bucket, object_key, deleted_at").in("id", ids)));
  const live = registry.filter((o) => o.deleted_at == null).map((o) => ({ bucket: o.bucket, objectKey: o.object_key }));
  const refs = [];
  for (const keys of chunks([...new Set(live.map((k) => k.objectKey))])) {
    const page = await paged(() => db.from("media_storage_references").select("bucket, object_key, source_table, source_id, active")
      .in("object_key", keys).eq("active", true).order("source_table", { ascending: true }).order("source_id", { ascending: true }));
    result.scanLimited ||= page.limited;
    refs.push(...page.rows);
  }

  const named_ = new Set(named.map((s) => `${s.subjectType}:${String(s.subjectId).toLowerCase()}`));
  const seen = new Set();
  const candidates = [];
  for (const r of refs) {
    if (!live.some((k) => k.bucket === r.bucket && k.objectKey === r.object_key)) continue;
    const subjectType = Object.hasOwn(TABLE_SUBJECT, String(r.source_table)) ? TABLE_SUBJECT[r.source_table] : null;
    if (subjectType) {
      const key = `${subjectType}:${String(r.source_id).toLowerCase()}`;
      if (named_.has(key) || seen.has(key)) continue;
      seen.add(key);
      candidates.push({ subjectType, subjectId: String(r.source_id) });
    } else {
      const key = `${r.source_table}:${r.source_id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      result.manual.push({ sourceTable: String(r.source_table), sourceId: String(r.source_id), reason: "no_moderation_subject" });
    }
  }
  // Copies an earlier run (or anything else) already removed are skipped, so each run moves on.
  const removed = new Set();
  const byType = new Map();
  for (const c of candidates) byType.set(c.subjectType, [...(byType.get(c.subjectType) || []), c.subjectId]);
  for (const [subjectType, ids] of byType) {
    for (const part of chunks(ids)) {
      for (const st of await rows(db.from("moderation_subject_state").select("subject_type, subject_id, visibility_state").eq("subject_type", subjectType).in("subject_id", part))) {
        if (st.visibility_state === "removed") removed.add(`${subjectType}:${String(st.subject_id).toLowerCase()}`);
      }
    }
  }
  for (const c of candidates) {
    if (removed.has(`${c.subjectType}:${c.subjectId.toLowerCase()}`)) { result.alreadyRemoved += 1; continue; }
    if (result.copies.length < MAX_COPIES) result.copies.push(c);
    else result.remaining += 1;
  }
  result.truncated = result.remaining > 0;
  // Channel Hub attachments are staged separately and carry their own hash.
  const hub = await paged(() => db.from("channel_hub_message_attachments").select("id, message_id").in("sha256", hashList).order("id", { ascending: true }));
  result.scanLimited ||= hub.limited;
  for (const h of hub.rows) {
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
 * One removal RUN. Find the copies first (a removal can change what is live),
 * then remove each named item and each copy of this batch through
 * `removeSubject` (which checks the item's state first). `complete` is true
 * only when nothing is outstanding: every named item and every copy removed or
 * already removed, every copy only a person can remove attested (`attested` in
 * this run, `priorAttested` from earlier runs of the notice), no copy left
 * beyond the batch, the scan not cut short. Only a complete run may close the
 * notice; any other run is recorded and the notice stays open.
 */
export async function removeTakedownContent({ reference, named, findCopies, removeSubject, attested = [], priorAttested = [], note = null, now = () => new Date() }) {
  const found = await findCopies(named);
  const subjects = [];
  for (const s of named) subjects.push({ ...s, via: "named", ...(await settle(removeSubject(s))) });
  for (const c of found.copies) subjects.push({ ...c, via: "copy", ...(await settle(removeSubject(c))) });
  const done = (s) => s.outcome === "removed" || s.outcome === "already_removed";
  const copies = subjects.filter((s) => s.via === "copy");
  // An attestation counts only for an item this lookup lists as needing a person.
  const listed = new Set(found.manual.map(manualKey));
  const thisRun = attested.filter((m) => listed.has(manualKey(m)));
  const resolved = new Set([...priorAttested, ...thisRun].map(manualKey));
  const manual = found.manual.map((m) => ({ ...m, resolved: resolved.has(manualKey(m)) }));
  const namedOutstanding = subjects.filter((s) => s.via === "named" && !done(s)).length;
  const copiesOutstanding = copies.filter((s) => !done(s)).length + manual.filter((m) => !m.resolved).length + found.remaining;
  const complete = namedOutstanding === 0 && copiesOutstanding === 0 && !found.truncated && !found.scanLimited;
  return {
    complete,
    record: {
      version: TAKEDOWN_REMOVAL_VERSION, reference, decidedAt: now().toISOString(), ...(note ? { note } : {}),
      namedObjects: found.namedObjects, imageHashes: found.hashes, unhashedObjects: found.unhashedObjects,
      subjects, manual, manualResolved: thisRun, copiesTruncated: found.truncated, scanLimited: found.scanLimited,
      copiesRemoved: copies.filter(done).length, copiesAlreadyRemoved: found.alreadyRemoved, copiesRemaining: found.remaining,
      namedOutstanding, copiesOutstanding, complete,
    },
  };
}
