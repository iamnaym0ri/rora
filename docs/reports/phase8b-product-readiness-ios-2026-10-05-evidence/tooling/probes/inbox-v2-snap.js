const api = 'https://api.rorasocial.com';
const j = async p => { const r = await fetch(api + p, {credentials: 'include'}); let b = null; try { b = await r.json(); } catch {} return {s: r.status, b}; };
const list = await j('/rora/main/inbox/v2?filter=all&limit=50');
const count = await j('/rora/main/inbox/v2/unread-count');
const badge = await j('/rora/main/push/badge');
const ev = (list.b && list.b.events) || [];
return {at: new Date().toISOString(), status: list.s, version: list.b && list.b.version, account: list.b && list.b.account,
  counts: list.b && list.b.counts, hasMore: list.b && list.b.hasMore, tokenPresent: !!(list.b && list.b.snapshotToken),
  rows: ev.length, kinds: ev.reduce((m, e) => (m[e.itemKind + ':' + e.event_type] = (m[e.itemKind + ':' + e.event_type] || 0) + 1, m), {}),
  dmRows: ev.filter(e => e.itemKind === 'conversation').map(e => ({id: e.id, kind: e.conversation && e.conversation.kind, title: e.conversation && e.conversation.title,
    actor: e.actor_username, avatar: e.conversation && e.conversation.avatar ? 'protected-ref' : null, unreadCount: e.unreadCount, countLabel: e.countLabel, status: e.status, acknowledged: e.acknowledged, message: e.message, senders: e.senderSummary && e.senderSummary.senderCount, bodyPreview: e.body_preview})),
  unreadCount: count, badge: badge};
