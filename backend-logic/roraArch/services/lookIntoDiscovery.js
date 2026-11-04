// Shared candidate discovery for Look Into rows and unread reads. This is not
// a replacement for recipe-native target authority or message moderation.
import { supabase } from '../../shared/db.js';
import { TERMINAL_STATUS_IN_LIST } from '../../verseArch/lifecycle/verseLifecycleStatus.js';
import { buildLookIntoInstanceContext } from './lookIntoInstanceContext.js';
import { LOOK_INTO_MEDIUM, resolveLookIntoCommunicationProfile } from '../contracts/lookIntoCommunicationContract.js';

const PAGE = 500;
const MAX_ROWS = 10_000;
const ID_BATCH = 100;
const unavailable = () => Object.assign(new Error('Look Into discovery unavailable'), { code: 'look_into_discovery_unavailable' });

// Stable ordering + exact cardinality prevents a provider row ceiling being
// mistaken for a complete result. A changed count or duplicate across pages
// refuses this read; this is not a transaction/snapshot across HTTP requests.
export async function readLookIntoRows(build, keys) {
  let expected = null;
  const rows = [], seen = new Set();
  while (expected === null || rows.length < expected) {
    let query = build();
    for (const key of keys) query = query.order(key, { ascending: true });
    const { data, count, error } = await query.range(rows.length, rows.length + PAGE - 1);
    if (error) throw error;
    if (!Array.isArray(data) || !Number.isSafeInteger(count) || count < 0 || count > MAX_ROWS
      || (expected !== null && expected !== count)) throw unavailable();
    expected = count;
    if (data.length !== Math.min(PAGE, expected - rows.length)) throw unavailable();
    for (const row of data) {
      if (!row || keys.some(key => row[key] == null || String(row[key]) === '')) throw unavailable();
      const key = JSON.stringify(keys.map(k => String(row[k])));
      if (seen.has(key)) throw unavailable();
      seen.add(key);
      rows.push(row);
    }
  }
  return rows;
}

// Bound URL size as well as each response. The global budget includes all
// batches; excessive fan-out is unavailable, never a successful partial list.
export async function readLookIntoRowsByIds(ids, build, keys, idColumn) {
  const unique = [...new Set(ids.map(String))];
  if (unique.length > MAX_ROWS) throw unavailable();
  const rows = [];
  for (let offset = 0; offset < unique.length; offset += ID_BATCH) {
    const batch = unique.slice(offset, offset + ID_BATCH);
    const found = await readLookIntoRows(() => build(batch), keys);
    if (found.some(row => !batch.includes(String(row[idColumn])))) throw unavailable();
    if (rows.length + found.length > MAX_ROWS) throw unavailable();
    rows.push(...found);
  }
  return rows;
}

export async function discoverLookInto(userId, { withThreadPreviews = false } = {}) {
  const actor = Number(userId);
  if (!Number.isSafeInteger(actor) || actor <= 0) throw unavailable();
  const subaccounts = await readLookIntoRows(() => supabase.from('verse_sub_accounts')
    .select('id, user_id, versetype, verse_id', { count: 'exact' }).eq('user_id', actor)
    .is('deactivated_at', null).is('purged_at', null), ['id']);
  if (subaccounts.some(sa => Number(sa.user_id) !== actor)) throw unavailable();
  const verseIds = subaccounts.map(sa => sa.verse_id).filter(id => id != null);
  const verses = await readLookIntoRowsByIds(verseIds, ids => supabase.from('verses')
    .select('verse_id, slug, is_predefined, template_key, compiled_payload, owner_user_id, status, governance', { count: 'exact' })
    .in('verse_id', ids).not('status', 'in', TERMINAL_STATUS_IN_LIST), ['verse_id'], 'verse_id');
  const versesById = new Map(verses.map(v => [Number(v.verse_id), v]));
  const contextBySubaccount = new Map(), communicationBySubaccount = new Map();
  const servableSubaccounts = subaccounts.filter(sa => sa.verse_id == null || versesById.has(Number(sa.verse_id)));
  for (const sa of servableSubaccounts) {
    const context = buildLookIntoInstanceContext({ verse: versesById.get(Number(sa.verse_id)) || null,
      subaccount: sa, participant: { userId: actor, subaccountId: sa.id },
      legacy: { verseType: sa.versetype, versetype: sa.versetype } });
    contextBySubaccount.set(String(sa.id), context);
    communicationBySubaccount.set(String(sa.id), resolveLookIntoCommunicationProfile({
      recipeKey: context.lookIntoContext.recipeKey, isPredefined: context.lookIntoContext.isPredefined === true,
    }));
  }
  const dmSeats = servableSubaccounts.filter(sa => communicationBySubaccount.get(String(sa.id))?.medium === LOOK_INTO_MEDIUM.DIRECT_MESSAGE);
  const allMemberships = await readLookIntoRowsByIds(dmSeats.map(sa => sa.id), ids => supabase.from('dm_members')
    .select('thread_id, subaccount_id, last_read_at', { count: 'exact' }).in('subaccount_id', ids),
  ['subaccount_id', 'thread_id'], 'subaccount_id');
  const ids = allMemberships.map(m => m.thread_id);
  const columns = withThreadPreviews
    ? 'id, title, last_message_text, last_message_text_enc, last_message_at, last_sender_subaccount_id, verse_type, is_group'
    : 'id, verse_type';
  const [threads, allDmMembers] = await Promise.all([
    readLookIntoRowsByIds(ids, batch => supabase.from('dm_threads')
      .select(columns, { count: 'exact' }).in('id', batch), ['id'], 'id'),
    withThreadPreviews ? readLookIntoRowsByIds(ids, batch => supabase.from('dm_members')
      .select('thread_id, subaccount_id', { count: 'exact' }).in('thread_id', batch),
    ['thread_id', 'subaccount_id'], 'thread_id') : [],
  ]);
  const threadsMap = new Map(threads.map(t => [String(t.id), t]));
  const seatsById = new Map(dmSeats.map(sa => [String(sa.id), sa]));
  const membershipsBySa = new Map();
  for (const m of allMemberships) {
    const sa = seatsById.get(String(m.subaccount_id));
    const thread = threadsMap.get(String(m.thread_id));
    if (!sa || !thread || thread.verse_type !== sa.versetype) continue;
    const key = String(sa.id);
    if (!membershipsBySa.has(key)) membershipsBySa.set(key, []);
    membershipsBySa.get(key).push(m);
  }
  return { servableSubaccounts, versesById, contextBySubaccount, communicationBySubaccount, membershipsBySa, threadsMap, allDmMembers };
}
