// MAIN-B5 round 2 deploy verification, §5 signed-in reads without a session: R's own read paths
// (backend-logic tree c11fbb69 = R's) with the backend's service role; viewer test account 78, inbox test
// accounts 78, 64, 50. Reads only (selects and STABLE RPCs). Prints ids, counts, keys and labels only.
const W = '/home/iamnaym0ri/projects/rora-main-b4/backend-logic';
const VIEWER = 78;
const at = () => new Date().toISOString();
const { loadVerseCards, verseCardCounts, projectCardEngagement } = await import(`${W}/roraArch/services/verseEngagementService.js`);
const verseModel = await import(`${W}/verseArch/verseModel.js`);
const { LIBRARY_SHELVES } = await import(`${W}/roraArch/contracts/librarySections.js`);
const { listInboxV2 } = await import(`${W}/roraArch/services/inboxConversationService.js`);
{ const cards = await loadVerseCards([303, 1], VIEWER); const counts = await verseCardCounts(cards, VIEWER);
  for (const id of [303, 1]) {
    const item = cards.has(id) ? projectCardEngagement(cards.get(id), counts.get(id)) : null;
    console.log(JSON.stringify({ at: at(), read: `Verse ${id} engagement card, viewer ${VIEWER}`, visible: !!item, viewer: item?.viewer ?? null, stats: item?.stats ?? null,
      commentsMembersOnly: item?.commentsMembersOnly ?? null, anonymous: item?.anonymous ?? null, isRora: item?.isRora ?? null })); } }
{ const page = await verseModel.fetchDiscoverUserVerses({ query: '', templateKey: null, limit: 30, recipeKey: null, section: 'predefined', offset: 0, returnPage: true });
  const items = page.verses || page.items || [];
  console.log(JSON.stringify({ at: at(), read: 'GET /verses/discover?section=predefined', count: items.length,
    verses: items.map((v) => ({ id: v.verse_id ?? v.id, section: v.library_section ?? null })),
    librarySections: page.librarySections ?? null, libraryShelves: (page.libraryShelves || []).map((s) => s.key ?? s) })); }
console.log(JSON.stringify({ at: at(), read: 'LIBRARY_SHELVES contract at R', shelves: LIBRARY_SHELVES.map((s) => s.key ?? s) }));
for (const account of [78, 64, 50]) { const r = await listInboxV2(account, {});
  const hits = []; const walk = (o, p) => { if (!o || typeof o !== 'object') return; for (const [k, v] of Object.entries(o)) { if (/idempotency/i.test(k)) hits.push(`${p}.${k}`); walk(v, `${p}.${k}`); } };
  walk(r.events, 'events');
  console.log(JSON.stringify({ at: at(), read: `inbox v2 projection, viewer ${account}`, version: r.version, items: r.events.length, kinds: [...new Set(r.events.map((e) => e.itemKind))],
    idempotencyKeyFields: hits.length })); }
process.exit(0);
