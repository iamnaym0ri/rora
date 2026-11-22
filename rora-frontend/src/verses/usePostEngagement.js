import { useCallback, useContext, useRef, useSyncExternalStore } from 'react';
import axios from '../axios.jsx';
import { AuthContext } from '../authContext.js';
import useBackgroundRefresh from '../components/discussion/useBackgroundRefresh.js';
import { visibleVerseEngagement } from '../main/engagement/visibleVerseEngagement.js';
import { POST_COUNTS_RELEASE, validPostCount } from '../main/feed/postCounts.js';
import { failRora } from '../platform/confirmRora.js';
import { postEngagementFields, versePostCountId } from './postCountsStore.js';
import { storeFor } from './versePostCountClient.js';

// Placeholders until a stamped read arrives: the normalized counts, and what
// the API row itself says (liked state only from the row, never a default).
function baselinesOf(post) {
  const counts = Object.fromEntries(['likeCount', 'commentCount', 'saveCount']
    .map(field => [field, post?.[field]]).filter(([, value]) => validPostCount(value)));
  return { ...counts, ...postEngagementFields(post?.raw ?? post) };
}

export function likeFailureMessage(error) {
  if (error?.response?.data?.code === 'VERSE_MEMBERSHIP_REQUIRED') return 'Join this Verse to like its posts.';
  return 'Couldn’t update the like. Try again.';
}

// 2.2.17 item 3 (owner): like, comment and save state for one Verse post,
// shared with every other surface showing the same post (feed tile, post
// focus, profile viewer). Changes show at once and retract if the server
// refuses them. `post` is a normalized post with its API row in `raw`.
export default function usePostEngagement(post, { verseType, verseId, poll = true } = {}) {
  const account = useContext(AuthContext)?.user?.id;
  const id = versePostCountId(post);
  const store = account != null && id ? storeFor(account) : null;
  const ref = useRef(null);
  const seed = useRef(post); seed.current = post;
  const subscribe = useCallback(listener => store
    ? store.watch(id, listener,
      () => poll && document.visibilityState !== 'hidden' && visibleVerseEngagement(ref.current),
      baselinesOf(seed.current))
    : () => {}, [store, id, poll]);
  const snapshot = useCallback(() => store?.snapshot(id), [store, id]);
  const state = useSyncExternalStore(subscribe, snapshot, snapshot);
  useBackgroundRefresh(({ reason } = {}) => store?.read(Date.now(), { reason }), poll && POST_COUNTS_RELEASE.enabled && Boolean(store));

  const target = useRef({ verseType, verseId }); target.current = { verseType, verseId };
  const toggleLike = useCallback(async (want) => {
    if (!store) return { ok: false };
    const send = () => axios.post(`/verses/posts/${encodeURIComponent(id)}/like`, target.current);
    const outcome = await store.toggleLike(id, send, typeof want === 'boolean' ? { want } : {});
    if (outcome && !outcome.ok && outcome.error) failRora(likeFailureMessage(outcome.error));
    return outcome;
  }, [store, id]);
  const stamp = useCallback(() => store?.stamp() ?? 0, [store]);
  const observe = useCallback((fields, at) => store?.observe(id, fields, at), [store, id]);
  const beginSave = useCallback(delta => store?.begin(id, 'saveCount', delta) ?? null, [store, id]);
  const settleSave = useCallback((token, applied) => store?.settle(token, { applied }), [store]);
  const setSaved = useCallback(saved => store?.observe(id, { savedByMe: Boolean(saved) }, store.stamp()), [store, id]);

  const count = (field, fallback) => state?.[field] ?? (Number(fallback) || 0);
  return {
    ref,
    tracked: Boolean(store),
    liked: state?.likedByMe ?? Boolean(post?.likedByMe),
    likeKnown: typeof state?.likedByMe === 'boolean',
    likeCount: count('likeCount', post?.likeCount),
    commentCount: count('commentCount', post?.commentCount),
    saveCount: count('saveCount', post?.saveCount),
    saved: state?.savedByMe,
    toggleLike, stamp, observe, beginSave, settleSave, setSaved,
  };
}
