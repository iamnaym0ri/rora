// READ-ONLY live probe of inbox v2 through the A16's signed-in WebView session.
// GET /rora/main/inbox/v2 (all filters, first page) and /unread-count; legacy /inbox for comparison.
// Prints shapes only: ids, kinds, counts, labels, identity state, avatar presence. No tokens, no bodies.
import { attach } from './cdp.mjs';
import { writeFileSync } from 'node:fs';
const out = { at: new Date().toISOString() };
const s = await attach();
out.route = await s.eval('location.pathname');
const expr = `(async () => {
  const api = 'https://api.rorasocial.com/rora/main';
  const get = async (p) => { const r = await fetch(api + p, { credentials: 'include' }); let b = null; try { b = await r.json(); } catch {} return { status: r.status, b }; };
  const me = await get('/me');
  const result = { me: me.b?.user?.id ?? null, filters: {} };
  for (const f of ['all','unread','requests','content','mentions','social']) {
    const { status, b } = await get('/inbox/v2?filter=' + f + '&limit=50');
    if (status !== 200) { result.filters[f] = { status, code: b?.code ?? null }; continue; }
    result.filters[f] = {
      status, version: b.version, account: b.account, counts: b.counts, hasMore: b.hasMore,
      nextCursorLen: b.nextCursor ? b.nextCursor.length : 0, tokenLen: b.snapshotToken ? b.snapshotToken.length : 0,
      rows: (b.events || []).map((e) => ({
        id: e.id, kind: e.itemKind, type: e.event_type, status: e.status, at: e.created_at, activityId: e.activityId,
        eventId: e.eventId ?? null, unread: e.unreadCount ?? null, label: e.countLabel ?? null, ack: e.acknowledged ?? null,
        conv: e.conversation ? { id: e.conversation.id, kind: e.conversation.kind, title: e.conversation.title, avatar: Boolean(e.conversation.avatar) } : null,
        actorId: e.actor_id ?? null, actorUser: e.actor_username ?? null, actorName: e.actor_display_name ?? null, pfp: Boolean(e.actor_pfp),
        pfpHost: e.actor_pfp ? (() => { try { const u = new URL(e.actor_pfp); return u.host + u.pathname.slice(0, 12); } catch { return 'unparsed'; } })() : null,
        identity: e.identityState ?? null,
        senders: e.senderSummary ? { n: e.senderSummary.senderCount, names: (e.senderSummary.senders || []).map((x) => x.username) } : null,
        message: e.itemKind === 'conversation' ? e.message : (e.message ? '(event text)' : null),
        bodyPreview: e.body_preview == null ? null : '(present!)',
        nav: e.nav_target ? { route: e.nav_target.route ?? null, threadId: e.nav_target.threadId ?? null } : null,
      })),
    };
  }
  const uc = await get('/inbox/v2/unread-count'); result.unreadCountV2 = uc.b;
  const legacyCount = await get('/inbox/unread-count'); result.unreadCountLegacy = legacyCount.b;
  const msgs = await get('/messages/unread-summary'); result.messagesUnread = msgs.b;
  return JSON.stringify(result);
})()`;
const value = JSON.parse(await s.eval(expr));
Object.assign(out, value);
s.close();
const file = process.argv[2];
if (file) writeFileSync(file, JSON.stringify(out, null, 1));
const all = out.filters.all;
console.log(JSON.stringify({ at: out.at, route: out.route, me: out.me, unreadCountV2: out.unreadCountV2, unreadCountLegacy: out.unreadCountLegacy, messagesUnread: out.messagesUnread,
  perFilter: Object.fromEntries(Object.entries(out.filters).map(([k, v]) => [k, v.rows ? { rows: v.rows.length, counts: v.counts, hasMore: v.hasMore, tokenLen: v.tokenLen } : v])) }, null, 1));
console.log('ALL rows:');
for (const r of (all.rows || [])) console.log(JSON.stringify(r));
