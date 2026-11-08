// Feed post IDs are integers. Native work/persona IDs and seed assets have
// different contracts; this helper must never be used to coerce those IDs.
export const isLocalPostId = value => typeof value === 'string' && value.startsWith('local:');
export const isFeedPostId = value => /^[1-9]\d*$/.test(String(value)) && Number.isSafeInteger(Number(value));

// Defense at transport for legacy consumers as well as the modern phone UI.
// No local projection coordinate is a server post, report or share target.
export function localPostRequest(config, origin = 'https://app.rorasocial.com') {
  let url;
  try { url = new URL(config.url || '/', new URL(config.baseURL || origin, origin)); }
  catch { return false; } // Leave malformed transport options to Axios.
  let path; try { path = decodeURIComponent(url.pathname); } catch { return false; }
  if (!/^\/(verses|rora|moderation)(\/|$)/.test(path)) return false;
  if (/\/(?:posts|items)\/local:[^/]+(?:\/|$)/.test(path)) return true;
  let data = config.data;
  if (typeof data === 'string') { try { data = JSON.parse(data); } catch { data = null; } }
  for (const bag of [config.params, Object.fromEntries(url.searchParams), data]) {
    if (!bag || typeof bag !== 'object') continue;
    if (isLocalPostId(bag.postId) || isLocalPostId(bag.post_id)) return true;
    if (['post', 'verse_post'].includes(bag.subjectType || bag.target_type || bag.targetType || bag.type)
      && [bag.subjectId, bag.target_id, bag.targetId, bag.id].some(isLocalPostId)) return true;
  }
  // Older feed cards Number() their local ID, producing NaN (JSON null).
  if (path === '/verses/feed/event' && !isFeedPostId(data?.postId)) return true;
  return false;
}
