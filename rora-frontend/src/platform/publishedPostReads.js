import { composerPostReceipt, composerPostSlot } from './composerPostReceipt.js';
import { readTextPostReceipt } from './textPostReceipt.js';
import { postMediaView } from '../main/contracts/postAdmission.js';

export async function readPublishedPostProjection(http, row, account, live) {
  if (!live() || row.kind !== 'post' || row.target?.kind !== 'verse_post') return null;
  const { data } = await http.get('/verses/feed/item', { timeout: 10000, roraLocalPostOutcome: true,
    headers: { 'Cache-Control': 'no-store' }, params: { verseType: row.target.verseType,
      verseId: row.verseId, postId: row.postId, relatedLimit: 0 } });
  const post = data?.post;
  if (!live() || !post || String(post.id) !== String(row.postId)
    || post.user_id != null && String(post.user_id) !== String(account)
    || post.verse_subaccount_id != null && String(post.verse_subaccount_id) !== String(row.personaId)
    || post.verse_id != null && String(post.verse_id) !== String(row.verseId)) return null;
  return post;
}

// All reads use the existing scoped authority. Failure/absence never permits
// another create, and unavailable image rendition alone is not a refusal.
export async function readPublishedPost(http, record, account, live) {
  if (!live()) return 'unknown';
  if (record.kind === 'showcase') {
    try {
      const { data } = await http.get(`/verses/${encodeURIComponent(record.verseId)}/showcase/works/${encodeURIComponent(record.postId)}`,
        { timeout: 10000, headers: { 'Cache-Control': 'no-store' }, roraLocalShowcaseOutcome: true });
      if (!live() || String(data?.work?.id) !== String(record.postId)) return 'unknown';
      return postMediaView(data.work).removed ? 'removed' : 'posted';
    } catch (error) {
      // This private work read deliberately combines hidden and deleted.
      // Say only unavailable, never infer moderation or permission to resend.
      return live() && error?.response?.status === 404 ? 'unavailable' : 'unknown';
    }
  }
  if (record.textOnly) {
    const result = await readTextPostReceipt(http, record, account, 10000);
    if (!live() || String(result.receipt?.data?.postId) !== String(record.postId)) return 'unknown';
    const data = result.receipt.data;
    return data.operation?.state === 'committed_unavailable' ? 'unavailable'
      : postMediaView(data.post).removed ? 'removed' : 'posted';
  }
  const slots = [];
  for (const item of record.items || []) {
    if (!live()) return 'unknown';
    try {
      const base = record.target.kind === 'main_post' ? '/rora/main/content' : '/verses/aesthetic/posts';
      const { data } = await http.post(`${base}/uploads/${record.id}/${item.slot}/status`, { source: item.source }, {
        timeout: 10000, headers: { 'Cache-Control': 'no-store' }, roraLocalPostOutcome: true,
        params: record.target.kind === 'main_post' ? {} : { verseType: record.target.verseType, verseId: record.target.verseId },
      });
      if (!live()) return 'unknown';
      slots.push(composerPostSlot(data, item, Date.now()));
    } catch { slots.push({ state: 'unknown' }); }
  }
  const result = composerPostReceipt(slots);
  return live() && String(result.receipt?.data?.postId) === String(record.postId)
    ? result.receipt.data.postState : 'unknown';
}
