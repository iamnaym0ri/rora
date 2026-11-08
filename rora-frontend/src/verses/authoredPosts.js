import { nativeSessionBoundary } from '../platform/sessionBoundary.js';
import { postMediaView } from '../main/contracts/postAdmission.js';

// Only the current author's frozen submissions and Create receipts. Files never enter
// storage or route state; other profiles/Verse scopes cannot read this cache.
export function createAuthoredPosts({ boundary, url = URL, now = Date.now, limit = 8 }) {
  const rows = new Map(), listeners = new Set(), retired = new Set();
  const scopeKey = scope => JSON.stringify([String(scope.account), String(scope.verseId), String(scope.persona)]);
  const current = scope => scope?.account && scope?.verseId && scope?.persona
    && String(boundary.account()) === String(scope.account);
  const remove = (key, reason) => {
    const row = rows.get(key);
    if (row && reason && (row.urls.length || reason === 'removed')) retired.forEach(fn => fn({ coordinate: row.coordinate, post: row.post, reason }));
    row?.urls.forEach(value => url.revokeObjectURL(value)); rows.delete(key);
  };
  const notify = () => listeners.forEach(fn => fn());
  boundary.onReset(() => { [...rows.keys()].forEach(remove); notify(); });
  function read(scope, canonicalIds = new Set()) {
    if (!current(scope)) return [];
    for (const [key, row] of rows) if (now() - row.at > 10 * 60_000) {
      remove(key, row.scope === scopeKey(scope) && canonicalIds.has(String(row.post.id)) ? null : 'expired');
    }
    return [...rows.values()].filter(row => row.scope === scopeKey(scope)).map(row => row.post).reverse();
  }
  return {
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    onRetired(fn) { retired.add(fn); return () => retired.delete(fn); },
    has(scope, id) { return current(scope) && rows.has(`${scopeKey(scope)}:${id}`); },
    rememberCanonical(scope, post) {
      if (!current(scope) || !post?.id || postMediaView(post).removed) return;
      const key = `${scopeKey(scope)}:${post.id}`; remove(key);
      const caption = post.caption ?? post.text ?? post.text_content ?? '';
      rows.set(key, { scope: scopeKey(scope), coordinate: { ...scope }, urls: [], at: now(), post: {
        ...post, caption, text: caption, subacc_id: scope.persona,
        author: { ...post.author, subAccId: scope.persona }, media: post.media || [],
      } });
      while (rows.size > limit) remove(rows.keys().next().value, 'evicted');
      notify();
    },
    remember(scope, { id, caption, visibility, media = [], author, ...fields }) {
      if (!current(scope) || !id) return;
      const key = `${scopeKey(scope)}:${id}`; remove(key);
      const urls = [];
      const post = { ...fields, id, caption, text: caption, visibility, subacc_id: scope.persona,
        author: { ...author, subAccId: scope.persona }, created_at: new Date(now()).toISOString(),
        media: media.map(item => {
          const src = item.file ? url.createObjectURL(item.file) : item.url;
          if (item.file) urls.push(src);
          return { url: src, type: item.kind || 'image', isCover: item.isCover, alt: item.alt || '' };
        }) };
      rows.set(key, { scope: scopeKey(scope), coordinate: { ...scope }, post, urls, at: now() });
      while (rows.size > limit) remove(rows.keys().next().value, 'evicted');
      notify();
    },
    settle({ account, verseId }, operationId, canonical) {
      if (String(boundary.account()) !== String(account)) return;
      for (const [key, row] of [...rows]) {
        if (row.post.composerOperationId !== operationId || String(row.coordinate?.account) !== String(account)
          || String(row.coordinate?.verseId) !== String(verseId)) continue;
        if (!canonical?.id) continue;
        rows.delete(key);
        const removed = postMediaView(canonical).removed;
        if (removed) row.urls.forEach(value => url.revokeObjectURL(value));
        const next = { ...row.post, ...canonical,
          caption: canonical.caption ?? canonical.text ?? canonical.text_content ?? row.post.caption,
          media: removed ? [] : row.post.media, composerOperationId: operationId };
        const newKey = `${row.scope}:${canonical.id}`;
        remove(newKey);
        rows.set(newKey, { ...row, post: next, urls: removed ? [] : row.urls });
        notify();
        return next;
      }
      return null;
    },
    refuse(coordinate, operationId) {
      return this.settle(coordinate, operationId, { id: `local:${operationId}`,
        caption: '', text: '', moderation: { moderationState: 'removed', viewerVisibility: 'removed_notice' } });
    },
    forget(scope, id) { if (current(scope)) { remove(`${scopeKey(scope)}:${id}`); notify(); } },
    read,
    merge(scope, canonical) {
      const byId = new Map(canonical.map(post => [String(post.id), post]));
      const own = read(scope, new Set(byId.keys()));
      const result = own.map(local => {
        const server = byId.get(String(local.id)); byId.delete(String(local.id));
        if (server && postMediaView(server).removed) {
          remove(`${scopeKey(scope)}:${local.id}`, 'removed'); return server;
        }
        // A collection response started before the terminal receipt may arrive
        // later. It cannot resurrect content the receipt has removed.
        if (postMediaView(local).removed) return local;
        // Server authority/removal wins. While it accepts the author's row,
        // keep the author's exact local bytes until the bounded cache expires.
        return server ? { ...server, media: local.media, coverUrl: undefined, cover_url: undefined,
          imageUrl: undefined, image_url: undefined, thumbUrl: undefined, thumb_url: undefined } : local;
      });
      return [...result, ...byId.values()];
    },
  };
}
export const authoredPosts = createAuthoredPosts({ boundary: nativeSessionBoundary });
