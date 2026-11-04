import { contentPolicyId } from './contentPolicy.js';

export function galleryVideo(item) {
  return item?.kind === 'video' || /^video(?:\/|$)/i.test(String(item?.type || item?.mimeType || ''))
    || /\.(mp4|webm|ogg|mov|m4v)(?:[?#]|$)/i.test(String(item?.url || ''));
}

// A Main placement does not turn Verse media into Main-owned media.
export function postImageVerseId(post, mainPost = false) {
  const id = post?.verse?.verseId ?? post?.verseId ?? post?.verse_id ?? post?.content?.verseId;
  if (id !== undefined && id !== null) return contentPolicyId(id) || 0;
  if (post?.verse || post?.verseType || post?.verseSlug || post?.content?.verseType
    || ['verse_post', 'reader_work', 'showcase_work'].includes(post?.content?.contentType)) return 0;
  return mainPost || post?.content?.contentType === 'post' ? null : 0;
}

export function postImageScope(post, verseId, scope = '') {
  return JSON.stringify([scope, verseId, post?.packetId ?? post?.rawPostId ?? post?.id ?? post?.content?.contentId]);
}
