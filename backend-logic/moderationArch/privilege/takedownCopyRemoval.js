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
// Continuation (iMac #1377 R3, #1387 R3): the work is DURABLE. Before anything
// is removed, every image hash found and every item (named, copy, copy a person
// must remove) is recorded with the notice (migration 06:
// plan_takedown_removal_v1). Later runs search by EVERY recorded hash, so a
// cleared or edited seed or a different named list loses nothing, and work
// through every outstanding item, at most MAX_COPIES copies per run, each
// checked before it is removed (never removed twice blindly). An item settles
// only as removed, gone (a copy that no longer exists), attested (removed by a
// person, on the operator's word) or withdrawn (the operator's explicit scope
// decision, with its reason). record_takedown_removal_v1 counts what is still
// outstanding from the durable work and closes the notice only when nothing is
// and the scan was not cut short. An interrupted run or a lost answer leaves
// its items outstanding for the next run.
import { supabase } from "../../shared/db.js";
import { resolveReportSubjectOwner } from "../moderation/reportContext.js";
import { subjectReviewObjects } from "./subjectMediaReviewService.js";

export const TAKEDOWN_REMOVAL_VERSION = "takedown-removal-2026-10-30.4";
// Non-consensual intimate imagery is unlawful to publish (TAKE IT DOWN Act).
export const TAKEDOWN_REASON_CODES = Object.freeze(["illegal_content"]);
export const MAX_NAMED_SUBJECTS = 20;
export const MAX_COPIES = 200;
// Paged reads (#1392 R3): every multi-row read advances by the rows each answer
// actually carried and stops only at an empty page, so a server row cap
// (PostgREST max-rows) smaller than the page never ends a read early. Reads with
// a unique single-column key are keyset-paged on it (`keyed`), so a row that
// leaves the set between pages can't shift another past a boundary. References
// (a four-column key, rows deleted and re-inserted by sync_media_reference_v1)
// are offset-paged in primary-key order (`stable`): a read that spans more than
// one page is read again and the two must agree, or the scan says so. The scan
// stops at MAX_SCAN_ROWS per lookup and then says so (scanLimited), never
// silently. Hashes go to the lookups in chunks of CHUNK, so any number of
// stored hashes is searched.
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
/** Every row of a filtered query, keyset-paged on its unique column `key`, up to MAX_SCAN_ROWS ({ rows, limited }). */
async function keyed(build, key) {
  const out = [];
  let last = null;
  const page = (size) => { const q = build(); return (last == null ? q : q.gt(key, last)).order(key, { ascending: true }).range(0, size - 1); };
  for (;;) {
    if (out.length >= MAX_SCAN_ROWS) return { rows: out, limited: (await rows(page(1))).length > 0 };
    const got = await rows(page(PAGE));
    if (!got.length) return { rows: out, limited: false };
    out.push(...got);
    last = got[got.length - 1][key];
  }
}
/** Every row of a totally ordered query, offset-paged, up to MAX_SCAN_ROWS ({ rows, limited, pages }). */
async function paged(build) {
  const out = [];
  for (let from = 0, pages = 0; ;) {
    if (out.length >= MAX_SCAN_ROWS) return { rows: out, limited: (await rows(build().range(from, from))).length > 0, pages };
    const page = await rows(build().range(from, from + PAGE - 1));
    if (!page.length) return { rows: out, limited: false, pages };
    out.push(...page);
    pages += 1;
    from += page.length;
  }
}
/** An offset-paged read that spans pages is read twice; if the two differ, a row moved meanwhile: limited. */
async function stable(build, keyOf) {
  const first = await paged(build);
  if (first.pages <= 1) return first;
  const second = await paged(build);
  const a = new Set(first.rows.map(keyOf));
  const same = a.size === new Set(second.rows.map(keyOf)).size && second.rows.every((r) => a.has(keyOf(r)));
  return { rows: second.rows, limited: first.limited || second.limited || !same };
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

const ITEM_KEY = /^([a-z_]{1,40}:[A-Za-z0-9_-]{1,64}|manual:[a-z_]{1,64}:[A-Za-z0-9_-]{1,64})$/;
/** The operator's explicit scope decisions: items withdrawn from the notice, each with its reason (optional). */
export function parseWithdrawals(input) {
  if (input == null) return [];
  if (!Array.isArray(input) || input.length > MAX_MANUAL_RESOLVED) throw fail(400, "takedown_withdrawal_invalid", "List at most 200 withdrawn items");
  const out = new Map();
  for (const item of input) {
    const itemKey = String(item?.itemKey || "");
    const reason = String(item?.reason ?? "").trim();
    if (!ITEM_KEY.test(itemKey) || reason.length < 1 || reason.length > 500) throw fail(400, "takedown_withdrawal_invalid", "A withdrawn item needs its key and a reason (up to 500 characters)");
    out.set(itemKey, { itemKey, reason });
  }
  return [...out.values()];
}
export const subjectKey = (s) => `${s.subjectType}:${String(s.subjectId)}`;
export const manualItemKey = (m) => `manual:${m.sourceTable}:${m.sourceId}`;

/**
 * Every live item that shows the same image as a named item, or as any hash an
 * earlier run of the notice recorded (`knownHashes`). Read-only.
 * Returns { namedObjects, hashes, hashValues, unhashedObjects, copies, removedCopies,
 * alreadyRemoved, manual: [{sourceTable, sourceId, reason}], scanLimited }: `copies`
 * are the copies not yet removed, `removedCopies` those whose moderation state is
 * already removed. `hashValues` goes only to the notice's durable record (never
 * into a response or the run record); nothing else carries a key or hash.
 */
export async function findIdenticalCopies(named, { db = supabase, objectsOf = subjectReviewObjects, knownHashes = [] } = {}) {
  const objects = [];
  for (const s of named) {
    const { items } = await objectsOf(s.subjectType, s.subjectId, { db });
    for (const it of items || []) objects.push({ bucket: it.bucket, objectKey: it.objectKey });
  }
  const result = { namedObjects: objects.length, hashes: 0, hashValues: [], unhashedObjects: 0, copies: [], removedCopies: [], alreadyRemoved: 0, manual: [], scanLimited: false };
  const hashes = new Set((knownHashes || []).filter((h) => HEX.test(String(h || ""))));

  const stages = [];
  for (const keys of chunks([...new Set(objects.map((o) => o.objectKey))])) {
    const page = await keyed(() => db.from("media_upload_stages").select("id, bucket, object_key, sha256").in("object_key", keys), "id");
    result.scanLimited ||= page.limited;
    stages.push(...page.rows);
  }
  for (const o of objects) {
    const stage = stages.find((x) => x.bucket === o.bucket && x.object_key === o.objectKey && HEX.test(String(x.sha256 || "")));
    if (stage) hashes.add(stage.sha256);
    else result.unhashedObjects += 1;
  }
  result.hashes = hashes.size;
  if (!hashes.size) return result;
  const hashList = [...hashes];
  result.hashValues = hashList;

  // Every staged upload with that hash (the hashes in chunks), then the live ones in the registry.
  const matched = [];
  for (const part of chunks(hashList)) {
    const page = await keyed(() => db.from("media_upload_stages").select("id, object_id, bucket, object_key").in("sha256", part), "id");
    result.scanLimited ||= page.limited;
    matched.push(...page.rows);
  }
  const objectIds = [...new Set(matched.filter((m) => m.object_id).map((m) => String(m.object_id)))];
  const registry = [];
  for (const ids of chunks(objectIds)) {
    const page = await keyed(() => db.from("owned_media_objects").select("id, bucket, object_key, deleted_at").in("id", ids), "id");
    result.scanLimited ||= page.limited;
    registry.push(...page.rows);
  }
  const live = registry.filter((o) => o.deleted_at == null).map((o) => ({ bucket: o.bucket, objectKey: o.object_key }));
  const refs = [];
  for (const keys of chunks([...new Set(live.map((k) => k.objectKey))])) {
    // The primary key is the total order (bucket, object_key, source_table, source_id).
    const page = await stable(() => db.from("media_storage_references").select("bucket, object_key, source_table, source_id, active")
      .in("object_key", keys).eq("active", true).order("bucket", { ascending: true }).order("object_key", { ascending: true })
      .order("source_table", { ascending: true }).order("source_id", { ascending: true }),
    (r) => JSON.stringify([r.bucket, r.object_key, r.source_table, String(r.source_id)]));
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
      const page = await keyed(() => db.from("moderation_subject_state").select("subject_type, subject_id, visibility_state").eq("subject_type", subjectType).in("subject_id", part), "subject_id");
      result.scanLimited ||= page.limited;
      for (const st of page.rows) {
        if (st.visibility_state === "removed") removed.add(`${subjectType}:${String(st.subject_id).toLowerCase()}`);
      }
    }
  }
  for (const c of candidates) {
    if (removed.has(`${c.subjectType}:${c.subjectId.toLowerCase()}`)) { result.removedCopies.push(c); result.alreadyRemoved += 1; continue; }
    result.copies.push(c);
  }
  // Channel Hub attachments are staged separately and carry their own hash.
  const hubRows = [];
  for (const part of chunks(hashList)) {
    const hub = await keyed(() => db.from("channel_hub_message_attachments").select("id, message_id").in("sha256", part), "id");
    result.scanLimited ||= hub.limited;
    hubRows.push(...hub.rows);
  }
  for (const h of hubRows) {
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
async function settle_(promise) {
  try {
    const r = await promise;
    return OUTCOMES.has(r?.outcome) ? { outcome: r.outcome, ...(r.code ? { code: r.code } : {}) } : { outcome: "failed", code: "unknown_outcome" };
  } catch (error) {
    const code = /^[a-z0-9_]{1,80}$/.test(String(error?.code || "")) ? error.code : "removal_failed";
    return { outcome: "failed", code };
  }
}

/**
 * One removal RUN over the notice's DURABLE work (#1387 R3):
 *   1. find the copies (by the named items and every hash the notice recorded);
 *   2. `plan` records the hashes and items BEFORE anything is removed and answers
 *      every item of the notice with its state;
 *   3. withdrawals (explicit, with reasons) and the operator's hand-removal
 *      attestations settle their outstanding items; copies the lookup sees as
 *      already removed settle as removed;
 *   4. every outstanding named item and up to MAX_COPIES outstanding copies go
 *      through `removeSubject` (which checks the item first): removed or already
 *      removed settle as removed; a copy that no longer exists as gone; a named
 *      item not found, or any failure, stays outstanding.
 * Returns { settle, record }. The database counts what is still outstanding and
 * decides completeness when the run is recorded (record_takedown_removal_v1).
 */
export async function removeTakedownContent({ reference, named, findCopies, plan, removeSubject, knownHashes = [], knownHashesComplete = true, attested = [], withdrawals = [], note = null, now = () => new Date() }) {
  const found = await findCopies(named, knownHashes);
  // #1392 R3: a run that could not read every stored hash searched only some of them: it says so and can't close.
  const scanLimited = Boolean(found.scanLimited) || knownHashesComplete !== true;
  const items = [
    ...named.map((s) => ({ itemKey: subjectKey(s), kind: "named", detail: { subjectType: s.subjectType, subjectId: String(s.subjectId) } })),
    ...[...found.copies, ...found.removedCopies].map((c) => ({ itemKey: subjectKey(c), kind: "copy", detail: { subjectType: c.subjectType, subjectId: String(c.subjectId) } })),
    ...found.manual.map((m) => ({ itemKey: manualItemKey(m), kind: "manual", detail: { sourceTable: m.sourceTable, sourceId: m.sourceId, reason: m.reason } })),
  ];
  const work = await plan({ hashes: found.hashValues || [], items });
  const open = new Map(work.filter((w) => w.state === "outstanding").map((w) => [w.itemKey, w]));
  const settle = [];
  const settleItem = (itemKey, state, extra = {}) => { if (open.has(itemKey)) { settle.push({ itemKey, state, ...extra }); open.delete(itemKey); } };
  const withdrawn = withdrawals.filter((w) => open.has(w.itemKey));
  for (const w of withdrawn) settleItem(w.itemKey, "withdrawn", { note: w.reason });
  const manualResolved = attested.filter((m) => open.get(manualItemKey(m))?.kind === "manual");
  for (const m of manualResolved) settleItem(manualItemKey(m), "attested", { note: "removed by hand (operator)" });
  let copiesAlreadyRemoved = 0;
  for (const c of found.removedCopies) if (open.has(subjectKey(c))) { settleItem(subjectKey(c), "removed", { note: "already removed" }); copiesAlreadyRemoved += 1; }
  const namedOpen = [...open.values()].filter((w) => w.kind === "named");
  const copyOpen = [...open.values()].filter((w) => w.kind === "copy");
  const batch = [...namedOpen, ...copyOpen.slice(0, MAX_COPIES)];
  const subjects = [];
  for (const w of batch) {
    const subject = { subjectType: w.detail.subjectType, subjectId: String(w.detail.subjectId) };
    const outcome = await settle_(removeSubject(subject));
    subjects.push({ ...subject, via: w.kind === "named" ? "named" : "copy", ...outcome });
    if (outcome.outcome === "removed" || outcome.outcome === "already_removed") settleItem(w.itemKey, "removed");
    else if (outcome.outcome === "not_found" && w.kind === "copy") settleItem(w.itemKey, "gone", { note: "no longer exists" });
  }
  const done = (s) => s.outcome === "removed" || s.outcome === "already_removed";
  const copies = subjects.filter((s) => s.via === "copy");
  const remaining = [...open.values()];
  const namedOutstanding = remaining.filter((w) => w.kind === "named").length;
  const copiesOutstanding = remaining.length - namedOutstanding;
  const copiesRemaining = Math.max(copyOpen.length - MAX_COPIES, 0);
  return {
    settle,
    record: {
      version: TAKEDOWN_REMOVAL_VERSION, reference, decidedAt: now().toISOString(), ...(note ? { note } : {}),
      namedObjects: found.namedObjects, imageHashes: found.hashes, knownHashes: (knownHashes || []).length, knownHashesLimited: knownHashesComplete !== true, unhashedObjects: found.unhashedObjects,
      workItems: work.length, subjects,
      manual: remaining.filter((w) => w.kind === "manual").map((w) => ({ sourceTable: w.detail.sourceTable, sourceId: w.detail.sourceId, reason: w.detail.reason || "no_moderation_subject", itemKey: w.itemKey })),
      outstanding: remaining.slice(0, 200).map((w) => ({ itemKey: w.itemKey, kind: w.kind })),
      manualResolved, withdrawn: withdrawn.map((w) => ({ itemKey: w.itemKey, reason: w.reason })),
      copiesTruncated: copiesRemaining > 0, scanLimited,
      copiesRemoved: copies.filter(done).length, copiesAlreadyRemoved, copiesRemaining,
      // The database recounts these from the durable work when the run is recorded,
      // and refuses to close unless this run searched every hash the notice stores (imageHashes, #1392).
      namedOutstanding, copiesOutstanding, complete: namedOutstanding === 0 && copiesOutstanding === 0 && !scanLimited,
    },
  };
}
