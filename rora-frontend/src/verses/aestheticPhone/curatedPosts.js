// pexels-as-posts-2026-11-09.1: identity comes from the post, credit from curation.
export function canonicalAestheticPostId(value) {
  const id = String(value ?? '');
  return /^[1-9]\d*$/.test(id) && Number.isSafeInteger(Number(id)) ? id : null;
}

export function curatedPostCredit(post) {
  const credit = post?.curation;
  if (credit?.contract !== 'seed_curation_v1') return null;
  const url = value => /^https?:\/\//i.test(String(value || '')) ? value : null;
  return {
    label: credit.label || 'Curated by Rora',
    text: credit.attributionText || credit.creator?.name || '',
    sourceUrl: url(credit.source?.pageUrl),
    creatorName: credit.creator?.name || '',
    creatorUrl: url(credit.creator?.url),
    licenseName: credit.license?.type || '',
    licenseUrl: url(credit.license?.url),
  };
}

// Current feeds already carry numeric posts. Resolve a held legacy seed through
// the existing focus read, once per page, before exposing any post actions.
export async function resolveAestheticFeedItems(rows, client, options) {
  const pending = new Map();
  return Promise.all(rows.map(row => {
    if (canonicalAestheticPostId(row?.id) || String(row?.id).startsWith('local:')) return row;
    const id = canonicalAestheticPostId(row?.postId) || String(row?.id || '');
    if (!canonicalAestheticPostId(id) && !/^seed:[0-9a-f-]{36}$/i.test(id)) return row;
    if (!pending.has(id)) pending.set(id, client.get('/verses/feed/item', {
      ...options, params: { ...options?.params, postId: id },
    }).then(response => {
      const post = response.data?.post;
      if (!canonicalAestheticPostId(post?.id)) throw new Error('Curated item not available');
      return post;
    }));
    return pending.get(id);
  }));
}
