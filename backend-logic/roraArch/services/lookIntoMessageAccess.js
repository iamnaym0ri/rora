// Native Look Into actor and send authority. Main account and Verse persona
// identity remain separate; no membership or message is created here.
import { supabase } from '../../shared/db.js';
import { fetchSubAccountUser, fetchVerseById, isSubAccMemberOfThread } from '../../verseArch/verseModel.js';
import { looksLikeSelfVerseLookInto } from './lookIntoInstanceContext.js';
import { isCapable } from '../contracts/verseCapabilityGate.js';
import { isActiveVerseStatus } from '../../verseArch/lifecycle/verseLifecycleStatus.js';

export const lookIntoAccessError = (status, code, message = code) => Object.assign(new Error(message), { status, code, lookIntoAccess: true });

function coerceVerseId(value) {
  if (value == null || value === "") return null;
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return null;
  return n;
}

/**
 * Instance-native Look Into actor resolution (Phase 5).
 *
 * Self-verses (`verseKey === aesthetic_club`) are resolved by `(user_id, verse_id)`
 * via the canonical membership-aware resolver `fetchSubAccountUser` — NEVER by
 * `(user_id, versetype)`, which collapses every self-verse onto `aesthetic_club`
 * and (with two self-verses) returns nothing and 403s. A self-verse request with
 * no `verseId` FAILS CLOSED (no first-row fallback, no template-keyed lookup).
 * Predefined verses keep the exact legacy `(user_id, versetype)` lookup.
 *
 * Returns `{ ok, status, error, code }` on failure, or
 * `{ ok:true, subaccount, verseRow, isSelf }` on success.
 *
 * @param {{ userId:number, verseKey:string, verseId?:number|null,
 *           select?:string }} args
 */
export async function resolveLookIntoActor({ userId, verseKey, verseId = null, select = "id" }) {
  const isSelf = looksLikeSelfVerseLookInto({ verseKey });

  if (isSelf) {
    const vid = coerceVerseId(verseId);
    if (vid == null) {
      return {
        ok: false,
        status: 400,
        error: "verseId is required for this verse",
        code: "self_verse_verse_id_required",
      };
    }
    // (user_id, verse_id) -> membership -> subaccount (Phase 10B fence honored
    // inside fetchSubAccountUser: no versetype-keyed fallback for self-verses).
    const subaccount = await fetchSubAccountUser(userId, verseKey, vid);
    if (!subaccount) {
      return { ok: false, status: 403, error: "No active subaccount for this verse", code: "no_subaccount" };
    }
    const verseRow = await fetchVerseById(vid);
    return { ok: true, subaccount, verseRow: verseRow || null, isSelf: true };
  }

  // Predefined: legacy versetype lookup (safe — one verse per key).
  const { data: subaccount } = await supabase
    .from("verse_sub_accounts")
    .select(select)
    .eq("user_id", userId)
    .eq("versetype", verseKey)
    .is("deactivated_at", null)
    .maybeSingle();

  if (!subaccount) {
    return { ok: false, status: 403, error: "No active subaccount for this verse", code: "no_subaccount" };
  }
  return { ok: true, subaccount, verseRow: null, isSelf: false };
}

// Complete, bounded membership reads. An API row cap or an unresolved owner is
// not evidence that the remaining participants are unblocked. Restrictions
// remain separate from blocks and never gate delivery.
export async function assertLookIntoDmSendAllowed({ userId, threadId, subaccountId }, db = supabase) {
  const unavailable = () => lookIntoAccessError(403, 'block_check_unavailable');
  const actor = Number(userId);
  if (!Number.isSafeInteger(actor) || actor <= 0) throw unavailable();
  const { data: members, count, error } = await db.from('dm_members')
    .select('subaccount_id', { count: 'exact' }).eq('thread_id', threadId)
    .neq('subaccount_id', subaccountId).limit(1000);
  if (error || !Array.isArray(members) || !Number.isSafeInteger(count) || count !== members.length) throw unavailable();
  const ids = [...new Set(members.map(row => Number(row.subaccount_id)))];
  if (ids.some(id => !Number.isSafeInteger(id) || id <= 0)) throw unavailable();
  // Batches keep GET URLs and provider work bounded even for a large group.
  for (let offset = 0; offset < ids.length; offset += 100) {
    const batch = ids.slice(offset, offset + 100);
    const { data: peers, error: peerError } = await db.from('verse_sub_accounts').select('id,user_id').in('id', batch);
    if (peerError || !Array.isArray(peers) || peers.length !== batch.length
      || new Set(peers.map(row => Number(row.id))).size !== batch.length
      || peers.some(row => !batch.includes(Number(row.id)) || !Number.isSafeInteger(Number(row.user_id)) || Number(row.user_id) <= 0)) throw unavailable();
    const users = [...new Set(peers.map(row => Number(row.user_id)))].filter(id => id !== actor);
    if (!users.length) continue;
    const list = users.join(',');
    const { data: blocks, error: blockError } = await db.from('user_blocks').select('id').eq('kind', 'block')
      .or(`and(user_id.eq.${actor},blocked_user_id.in.(${list})),and(blocked_user_id.eq.${actor},user_id.in.(${list}))`).limit(1);
    if (blockError || !Array.isArray(blocks)) throw unavailable();
    if (blocks.length) throw lookIntoAccessError(403, 'blocked_user');
  }
}

// A staged upload must resolve the same native seat and thread at both ends of
// a potentially long body read. A template key alone never identifies a self
// Verse. New callers also check the thread's stored Verse type and lifecycle.
export async function authorizeLookIntoMessageTarget({ userId, verseKey, verseId = null, threadId }, db = supabase) {
  const actor = Number(userId);
  if (!Number.isSafeInteger(actor) || actor <= 0) throw lookIntoAccessError(401, 'unauthenticated');
  if (!isCapable(verseKey, 'verse.messaging.reply')) throw lookIntoAccessError(400, 'reply_not_supported');
  const { data: hidden, error: accountError } = await db.rpc('account_is_hidden', { p_user_id: actor });
  if (accountError || hidden !== false) throw lookIntoAccessError(403, 'media_owner_unavailable');
  const resolved = await resolveLookIntoActor({ userId: actor, verseKey, verseId,
    select: 'id,user_id,verse_id,versetype,deactivated_at' });
  if (!resolved.ok) throw lookIntoAccessError(resolved.status, resolved.code, resolved.error);
  const sa = resolved.subaccount;
  const actualVerse = sa.verse_id == null ? null : Number(sa.verse_id);
  if (!Number.isSafeInteger(Number(sa.id)) || Number(sa.id) <= 0 || Number(sa.user_id) !== actor
    || sa.deactivated_at || sa.versetype !== verseKey
    || (actualVerse !== null && (!Number.isSafeInteger(actualVerse) || actualVerse <= 0))
    || (verseId != null && Number(verseId) !== actualVerse)
    || (resolved.isSelf && (!isActiveVerseStatus(resolved.verseRow?.status)
      || Number(resolved.verseRow?.verse_id) !== actualVerse))) {
    throw lookIntoAccessError(403, 'attachment_target_unavailable');
  }
  const { data: thread, error: threadError } = await db.from('dm_threads')
    .select('id,verse_type').eq('id', threadId).maybeSingle();
  if (threadError || !thread || String(thread.id) !== threadId || thread.verse_type !== verseKey
    || !(await isSubAccMemberOfThread({ threadId, subAccId: sa.id }))) {
    throw lookIntoAccessError(403, 'attachment_target_unavailable');
  }
  await assertLookIntoDmSendAllowed({ userId: actor, threadId, subaccountId: sa.id }, db);
  return { userId: actor, verseKey, verseId: actualVerse, threadId, subaccountId: Number(sa.id) };
}

