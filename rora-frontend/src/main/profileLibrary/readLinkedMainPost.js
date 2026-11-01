const positiveId = value => /^[1-9][0-9]*$/.test(String(value)) && Number.isSafeInteger(Number(value));

export function linkedMainPostError(error) {
  if (error?.code === 'post_missing' || [401, 403, 404].includes(error?.response?.status)) return 'This post is no longer available in this profile.';
  return 'This post could not be opened. Try again.';
}

// Only this authorized, typed source can satisfy a Main-post link. Aggregate
// profile.content is a Verse library, whose numeric IDs are a different domain.
export async function readLinkedMainPost({ get, profileUserId, postId, signal }) {
  if (!positiveId(profileUserId) || !positiveId(postId)) throw Object.assign(new Error('Invalid post'), { code: 'post_missing' });
  const cursors = new Set();
  const deadline = Date.now() + 18000;
  let before;
  for (let page = 0; page < 8; page += 1) {
    signal?.throwIfAborted();
    const timeout = deadline - Date.now();
    if (timeout <= 0) throw new Error('Post lookup timed out');
    const { data } = await get(`/rora/main/profile/${profileUserId}/posts`, {
      params: { limit: 24, ...(before ? { before } : {}) }, signal, timeout,
    });
    signal?.throwIfAborted();
    if (Number(data?.profileUserId) !== Number(profileUserId) || !Array.isArray(data?.items)) throw new Error('Invalid profile posts response');
    if (data.restricted) throw Object.assign(new Error('Restricted profile'), { code: 'post_missing' });
    const row = data.items.find(item => String(item?.id) === String(postId));
    if (row) {
      if (Number(row.author?.userId) !== Number(profileUserId) || row.postType !== 'post'
        || row.unavailable || !(row.publication?.status === 'published' || data.isOwnProfile === true && row.publication?.status === 'in_review')) {
        throw Object.assign(new Error('Post unavailable'), { code: 'post_missing' });
      }
      // Adapt MainContentRow to the existing Profile renderer, retaining its
      // projected media and policy. Never turn a withheld owner notice into UI.
      return { ...row, text: row.caption || row.textContent || '',
        likeCount: row.counters?.likeCount || 0, commentCount: row.counters?.commentCount || 0 };
    }
    if (!data.hasMore) throw Object.assign(new Error('Post missing'), { code: 'post_missing' });
    if (!data.nextCursor || cursors.has(data.nextCursor)) throw new Error('Post cursor did not advance');
    before = data.nextCursor;
    cursors.add(before);
  }
  throw new Error('Post lookup page limit');
}
