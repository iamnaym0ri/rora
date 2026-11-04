// Whole-Verse content metrics, distinct from likes on the Verse's Main card.
// No persisted aggregate or authority cache. Bounds yield unavailable, never a
// partial total. Public previews use anonymous released-content authority;
// the owner panel supplies its already authenticated viewer identity.
import { supabase } from '../../shared/db.js';
import { visiblePostReferences } from '../../roraArch/services/mainPostAccess.js';
import { canonicalVerseType } from '../../roraArch/contracts/versePostReadRule.js';
import { filterContentList } from '../../moderationArch/moderation/readFilter.js';

const unavailable = () => Object.assign(new Error('Verse metrics unavailable'), { code: 'verse_metrics_unavailable' });
export function metricCount(value) {
  if (!(typeof value === 'number' || (typeof value === 'string' && /^\d+$/.test(value)))) throw unavailable();
  const count = Number(value);
  if (!Number.isSafeInteger(count) || count < 0) throw unavailable();
  return count;
}
const released = row => row
  && !row.metadata?.reader?.archivedAt && !row.metadata?.showcase?.archivedAt
  && (!row._moderation?.moderationState || row._moderation.moderationState === 'visible')
  && !['own_content', 'under_review_notice', 'removed_notice', 'stripped'].includes(row._moderation?.viewerVisibility);
const moderate = (items, viewerUserId) => filterContentList(items, { subjectType: 'post', viewerUserId, failOnUnavailable: true });

export async function readVersePostMetrics(verseId, { viewerId = null } = {}) {
  const id = metricCount(verseId);
  if (!id || (viewerId != null && (!metricCount(viewerId)))) throw unavailable();
  const publicOnly = viewerId == null;
  const { data: verse, error } = await supabase.from('verses')
    .select('verse_id,is_predefined,template_key').eq('verse_id', id).maybeSingle();
  if (error || !verse) throw unavailable();
  const labels = [String(id)];
  // Name-keyed historical posts belong only to their canonical predefined
  // Verse. Self-Verses never inherit their recipe/template's other posts.
  if (verse.is_predefined === true) {
    const type = canonicalVerseType(verse.template_key);
    if (!type) throw unavailable();
    labels.push(type);
    if (type === 'aesthetics') labels.push('aesthetic');
    const aliases = await supabase.from('media_legacy_context_aliases')
      .select('context_label', { count: 'exact' }).eq('verse_type', type).limit(200);
    if (aliases.error || !Array.isArray(aliases.data) || metricCount(aliases.count) !== aliases.data.length) throw unavailable();
    for (const alias of aliases.data) if (typeof alias.context_label === 'string' && !/^\d+$/.test(alias.context_label)) labels.push(alias.context_label);
  }
  const scope = [...new Set(labels)];
  let publicGuard;
  if (publicOnly) {
    ({ requirePublicPreviewVerse: publicGuard } = await import('../../shareArch/shareService.js'));
    await publicGuard(id);
  }
  const candidates = new Map();
  let expected = null;
  // Offset advances by the actual returned rows, accommodating db-max-rows
  // smaller than our page. Exact counts distinguish EOF from truncation.
  for (let page = 0; page < 50; page += 1) {
    const result = await supabase.from('rora_posts').select('id,like_count', { count: 'exact' })
      .in('verse_id', scope).not('verse_type', 'is', null)
      .order('id', { ascending: true }).range(candidates.size, candidates.size + 399);
    if (result.error || !Array.isArray(result.data)) throw unavailable();
    const total = metricCount(result.count);
    if (total > 5000 || (expected != null && total !== expected)) throw unavailable();
    expected = total;
    for (const row of result.data) {
      const postId = metricCount(row.id);
      if (!postId || candidates.has(String(postId))) throw unavailable();
      candidates.set(String(postId), row.like_count);
    }
    if (candidates.size === expected) break;
    if (!result.data.length || candidates.size > expected) throw unavailable();
  }
  if (candidates.size !== expected) throw unavailable();
  let postCount = 0, likeCount = 0;
  const keys = [...candidates.keys()];
  for (let start = 0; start < keys.length; start += 150) {
    const allowed = await visiblePostReferences(keys.slice(start, start + 150), viewerId, { accessOnly: true, moderate });
    for (const [postId, row] of allowed) {
      if (!candidates.has(postId) || !scope.includes(String(row.verse_id)) || row.verse_type == null
        || !released(row) || (publicOnly && row.visibility !== 'public')) continue;
      postCount += 1;
      likeCount = metricCount(likeCount + metricCount(candidates.get(postId)));
    }
  }
  if (publicGuard) await publicGuard(id);
  return { postCount, likeCount };
}
