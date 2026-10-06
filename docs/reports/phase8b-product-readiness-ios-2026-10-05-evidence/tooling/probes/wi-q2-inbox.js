// W-I Q2: inbox v2 snapshot + counts + Messages rail + badge (contract r2). Loading reads nothing. Never prints tokens/cursors.
const g = async u => { try { const r = await fetch('https://api.rorasocial.com' + u, {credentials: 'include', cache: 'no-store'}); return {s: r.status, j: await r.json().catch(() => null)}; } catch (e) { return {s: 0, e: String(e)}; } };
const v = await g('/rora/main/inbox/v2?filter=all&limit=100'), c = await g('/rora/main/inbox/v2/unread-count'), m = await g('/rora/main/messages/unread-summary'), b = await g('/rora/main/push/badge');
const ev = (v.j && v.j.events) || [], dm = ev.filter(e => e.itemKind === 'conversation');
return {at: new Date().toISOString(), v2: v.s, account: v.j && v.j.account, rows: ev.length, dupIds: ev.length - new Set(ev.map(e => e.id)).size,
  dm: dm.map(e => ({id: e.id, kind: e.conversation && e.conversation.kind, unread: e.unreadCount, label: e.countLabel, status: e.status, ack: e.acknowledged, user: e.actor_username, title: e.conversation && e.conversation.title, pic: (e.conversation && e.conversation.avatar) || e.actor_pfp ? 'ref' : null, body: e.body_preview, msg: e.message, senders: e.senderSummary && e.senderSummary.senderCount})),
  counts: v.j && v.j.counts, v2count: c.j, rail: m.j, badge: b.j};
