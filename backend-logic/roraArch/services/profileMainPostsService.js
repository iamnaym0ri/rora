import { supabase } from '../../shared/db.js';
import { logger } from '../../shared/logger.js';
import * as content from '../models/mainContentModel.js';
import { isBlocked } from '../models/blockModel.js';
import { findActiveDeactivation } from '../models/accountLifecycleModel.js';
import { filterLifecycleContent } from '../models/lifecycleVisibility.js';
import { filterContactContent } from './contactBoundary.js';
import { canViewUserProfile } from '../contracts/profileVisibility.js';
import { buildCursor, toMainContentRow } from '../contracts/mainContentContract.js';
import { classifyContent, mayAccess, shouldBlur } from '../contracts/contentEligibility.js';
import { viewerFor } from './contentAccessService.js';
import { getSubjectStatesBatch } from '../../moderationArch/moderation/repository.js';
import { publicationReviewFromState } from '../../moderationArch/moderation/publicationReview.js';
import { projectMediaUrl } from '../../mediaArch/mediaProjection.js';

const SCAN_PAGE = 80;
const MAX_SCAN = 400;
const positiveId = value => /^\d+$/.test(String(value)) && Number.isSafeInteger(Number(value)) && Number(value) > 0;

// This is a management list for the author and a discovery list for everyone
// else. It uses the same persisted audience, contact, lifecycle, moderation,
// age and byte authorities as canonical Main references; it never grants a
// new ability to read held bytes (the author's own held media follow the existing G1 owner view). Removed or
// unavailable owner rows are notices only; the author's own post held for a check carries its content (#286).
export async function listProfileMainPosts(req, res) {
  const profileUserId = Number(req.params.userId);
  const userId = Number(req.session.user.id);
  const isOwnProfile = profileUserId === userId;
  const rawLimit = req.query.limit ?? '20';
  const limit = Number(rawLimit);
  const before = req.query.before || null;
  const cursor = before ? content.parseCursorRaw(before) : null;
  if (!positiveId(req.params.userId) || !positiveId(rawLimit) || limit > 40
      || (before && (!cursor || !positiveId(cursor.id) || !Number.isFinite(Date.parse(cursor.createdAt))))
      || req.query.since != null || req.query.type != null || req.query.authorUserId != null) {
    return res.status(400).json({ error: 'Invalid profile posts query' });
  }

  try {
    const [{ data: account, error: accountError }, { data: profile, error: profileError }, hidden] = await Promise.all([
      supabase.from('rora').select('id').eq('id', profileUserId).maybeSingle(),
      supabase.from('user_profiles').select('privacy_settings').eq('user_id', profileUserId).maybeSingle(),
      supabase.rpc('account_content_hidden_v1', { p_user_id: profileUserId }),
    ]);
    if (accountError) throw accountError;
    if (profileError) throw profileError;
    if (hidden.error) throw hidden.error;
    if (!account || hidden.data === true || (!isOwnProfile && (await findActiveDeactivation(profileUserId) || await isBlocked(userId, profileUserId)))) {
      return res.status(404).json({ error: 'Profile not available' });
    }
    const base = { profileUserId, isOwnProfile, items: [], hasMore: false, nextCursor: null, restricted: false };
    const { allowed } = await canViewUserProfile(userId, profileUserId, profile?.privacy_settings || {}, { strict: true });
    if (!allowed) return res.json({ ...base, restricted: true });

    const selected = [];
    let scanCursor = before;
    let hasMore = false;
    let scanned = 0;
    while (scanned < MAX_SCAN && selected.length <= limit) {
      const page = await content.listContent({ limit: SCAN_PAGE, before: scanCursor, authorUserId: profileUserId, viewerUserId: userId });
      if (!page.rows.length) { hasMore = false; break; }
      scanned += page.rows.length;
      scanCursor = buildCursor(page.rows[page.rows.length - 1]);
      hasMore = page.hasMore;
      const contactAllowed = await filterContactContent(page.rows, userId, 'post');
      const available = await filterLifecycleContent(contactAllowed, 'post');
      // A failed required lookup propagates as 500, never as an empty success
      // or an assertion that an unreviewed post was published.
      const states = await getSubjectStatesBatch('post', available.map(row => row.id));
      for (const row of available) {
        const state = states.get(String(row.id));
        const visibility = state?.visibility_state || 'visible';
        const pending = state?.decision_state === 'pending_review';
        const classification = classifyContent(row.metadata);
        const access = mayAccess(classification, viewerFor(req));
        const readable = visibility === 'visible' && !pending && access.allowed;
        if (!isOwnProfile && !readable) continue;
        const inReview = pending && ['soft_hidden', 'quarantined'].includes(visibility);
        // Owner rule #286 (1 Nov): scanning is invisible. The author's own post that is held for a check (by the
        // machine or a person) is the author's normal post: its own content, rendered as posted. Only a refusal or
        // removal is a notice. Everyone else still receives nothing until it clears (skipped above).
        const ownHeld = isOwnProfile && inReview && access.allowed;
        selected.push({ row, readable, ownHeld, classification,
          publication: { status: inReview ? 'in_review' : visibility === 'removed' ? 'removed' : readable ? 'published' : 'unavailable', canDelete: isOwnProfile },
          // PS-FUNC-API-065: stage + the owner admission view. Only the author ever
          // reaches a held row (others skip unreadable rows above).
          review: inReview && isOwnProfile ? publicationReviewFromState(state) : null,
        });
        if (selected.length > limit) break;
      }
      if (!hasMore) break;
    }

    const chosen = selected.slice(0, limit);
    const { userMap, profileMap } = await content.resolveAuthors(chosen.length ? [profileUserId] : []);
    const author = userMap[profileUserId];
    const authorProfile = profileMap[profileUserId];
    const authorInfo = {
      userId: profileUserId, username: author?.username || 'user', displayName: author?.name || author?.username || 'user',
      pfp: projectMediaUrl(authorProfile?.profile_picture || ''), profileVisibility: authorProfile?.privacy_settings?.profileVisibility || 'public',
    };
    const liked = await content.checkLikedBatch(chosen.filter(item => item.readable).map(item => item.row.id), userId);
    const items = chosen.map(({ row, readable, ownHeld, classification, publication, review }) => {
      // Shape an explicit clean row for a notice. Do not spread persisted
      // metadata, mentions, captions or counters into withheld owner content.
      // The author's own held post is not withheld from its author (#286).
      const shown = readable || ownHeld;
      const source = shown ? row : { id: row.id, user_id: row.user_id, post_type: row.post_type, created_at: row.created_at };
      return { ...toMainContentRow(source, authorInfo, readable && liked.has(row.id)),
        sensitive: shown && shouldBlur(classification, viewerFor(req), false),
        publication, ...(review ? { review } : {}), unavailable: !shown,
      };
    });
    const more = selected.length > limit || hasMore;
    // A full visible page resumes after its last item. If the bounded scan
    // ends among withheld rows, resume after the last examined candidate;
    // even an empty page can therefore make progress without leaking rows.
    const nextCursor = more ? (selected.length > limit ? items[items.length - 1].cursor : scanCursor) : null;
    return res.json({ ...base, items, hasMore: more, nextCursor });
  } catch (err) {
    logger.error({ err, context: 'profileMainPosts.list' }, 'Failed to list profile Main posts');
    return res.status(500).json({ error: 'Failed to list profile posts' });
  }
}
