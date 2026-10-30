const uuid = value => typeof value === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value);
const kinds = new Set(['invited', 'accepted', 'declined', 'cancelled', 'expired', 'ended', 'controls_changed', 'data_deleted', 'changed', 'revalidate']);
const parse = value => { try { return typeof value === 'string' ? JSON.parse(value) : value; } catch { return null; } };
// Hints invalidate caches only. Neither a notice nor a local mutation receipt
// supplies settings, a new relationship, or permission to clear a time limit.
export function createParentLinkChanges(boundary) {
  const listeners = new Set(), seen = new Set();
  boundary.onReset(() => seen.clear());
  const current = (account, generation) => Number(account) > 0 && String(boundary.account()) === String(account) && boundary.current(generation);
  const publish = (account, generation, { kind = 'revalidate', linkId = null, origin = null } = {}) => {
    if (!current(account, generation) || !kinds.has(kind) || (linkId !== null && !uuid(linkId))) return false;
    for (const row of listeners) if (row.account === String(account) && row.generation === generation) row.fn({ kind, linkId, origin });
    return true;
  };
  return {
    subscribe(account, fn) { const row = { account: String(account), generation: boundary.capture(), fn }; listeners.add(row); return () => listeners.delete(row); },
    publish,
    observe(account, generation, rows) {
      if (!current(account, generation)) return;
      for (const row of rows || []) {
        if (row?.event_type !== 'platform_notice') continue;
        const payload = parse(row.action_payload), nav = parse(row.nav_target);
        const kind = String(payload?.kind || '').replace(/^parent_link_/, '');
        if (!String(payload?.kind || '').startsWith('parent_link_') || !kinds.has(kind) || !uuid(payload.linkId) || nav?.route !== 'parent_link' || nav.id !== payload.linkId) continue;
        const key = `${row.id}:${row.created_at}:${kind}:${payload.linkId}`;
        if (seen.has(key)) continue;
        seen.add(key); if (seen.size > 500) seen.delete(seen.values().next().value);
        publish(account, generation, { kind, linkId: payload.linkId });
      }
    },
  };
}
