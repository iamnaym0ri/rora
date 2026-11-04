import { requirePublicPreviewVerse } from '../../shareArch/shareService.js';
import { visiblePostReferences } from '../../roraArch/services/mainPostAccess.js';
import { publicSiteOrigin } from '../../shareArch/publicOrigin.js';
import { logger } from '../../shared/logger.js';

const positiveId = value => /^[1-9]\d*$/.test(String(value)) && Number.isSafeInteger(Number(value));
const livePublicWork = row => row?.visibility === 'public'
  && !row.metadata?.reader?.archivedAt && !row.metadata?.showcase?.archivedAt
  && (!row._moderation?.moderationState || row._moderation.moderationState === 'visible')
  && !['own_content', 'under_review_notice', 'removed_notice', 'stripped'].includes(row._moderation?.viewerVisibility);

// A presentation capability never grants access. Reuse the crawler's strict
// public/live/released Verse guard and the batched anonymous post read, while
// leaving the caller's already-authorized work/owner-held rendering intact.
export async function canShareRecipeVerse(verse) {
  if (!positiveId(verse?.verse_id) || verse?.visibility !== 'public' || verse?.status !== 'active' || !publicSiteOrigin()) return false;
  try {
    await requirePublicPreviewVerse(verse.verse_id);
    return true;
  } catch (err) {
    logger.debug({ code: err?.code, verseId: verse.verse_id, where: 'recipe.shareCapability' }, 'Public share unavailable');
    return false;
  }
}

export async function recipeWorkShareMap(context, rows) {
  const result = new Map();
  const candidates = (rows || []).filter(row => positiveId(row?.id)
    && String(row.verse_id) === String(context.verseId) && livePublicWork(row));
  if (!candidates.length || !await canShareRecipeVerse(context.verse)) return result;
  try {
    const publicRows = await visiblePostReferences(candidates.map(row => Number(row.id)), null, { accessOnly: true });
    const origin = publicSiteOrigin();
    if (!origin) return result;
    for (const row of candidates) {
      const approved = publicRows.get(String(row.id));
      if (!approved || approved.verse_type == null || String(approved.verse_id) !== String(context.verseId)
        || !livePublicWork(approved)) continue;
      const id = String(row.id);
      // Cosmetic slug contains no owner-only revision/title. The existing
      // resolver rechecks current authority and supplies public item metadata.
      result.set(id, { type: 'verse-post', id, url: `${origin}/s/verse-post/${id}/work` });
    }
  } catch (err) {
    result.clear();
    logger.debug({ code: err?.code, verseId: context.verseId, where: 'recipe.workShareCapability' }, 'Public work share unavailable');
  }
  return result;
}

export function recipeWorkShareProjection(share = null) {
  return { capabilities: { canShare: share != null }, share };
}
