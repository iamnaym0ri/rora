import { normalizeWork } from '../../../blocks/features/reader/readerWork.js';
import { normalizeRuntimeWork } from '../../../blocks/features/showcase/showcaseRuntimeModel.js';

export function lookIntoWorkCoordinate(target) {
  const recipe = target?.recipeKey === 'reader' ? 'reader'
    : ['showcase', 'showcase_wall'].includes(target?.recipeKey) ? 'showcase' : null;
  const verseId = String(target?.verseId || ''), workId = String(target?.workId || '');
  if (target?.surfaceKind !== 'work_discussion' || target?.capabilities?.canPreview === false
    || !recipe || !/^[1-9]\d*$/.test(verseId) || !/^[1-9]\d*$/.test(workId)) return null;
  return { recipe, verseId, workId, path: `/verses/${verseId}/${recipe}/works/${workId}` };
}

// Only the exact native Work read supplies media, never the Feed packet id,
// Verse hero, a resource id converted into a URL, or a duplicate display name.
export function lookIntoWorkProjection(coordinate, work) {
  if (!coordinate || String(work?.id || '') !== coordinate.workId
    || (work?.verseId != null && String(work.verseId) !== coordinate.verseId)) return null;
  if (coordinate.recipe === 'reader') {
    const normalized = normalizeWork(work);
    if (!normalized) return null;
    return { title: normalized.title, detail: normalized.excerpt,
      kicker: normalized.topic || normalized.sourceLabel || 'Reader work', media: work.media };
  }
  const normalized = normalizeRuntimeWork(work);
  return { title: normalized.title, detail: normalized.statement,
    kicker: [normalized.medium, normalized.year].filter(Boolean).join(' · ') || 'Showcase work',
    image: normalized.image };
}
