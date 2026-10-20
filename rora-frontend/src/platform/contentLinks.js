/* eslint-disable no-control-regex -- Content URLs reject control bytes. */
// Content handoffs are a separate, bounded namespace from OAuth callbacks.
const ID = '[1-9][0-9]{0,18}';
export function contentSharePath(value) {
  if (typeof value !== 'string' || value.length > 512 || /[\\\s?#]/.test(value) || /%(?:2f|5c|2e|00)/i.test(value)) return null;
  const numeric = new RegExp(`^/s/(post|verse-post|verse)/(${ID})(?:/[^/]+)?/?$`).exec(value);
  if (numeric) {
    if (numeric[1] !== 'verse' && value.replace(/\/$/, '') !== `/s/${numeric[1]}/${numeric[2]}`) return null;
    return `/s/${numeric[1]}/${numeric[2]}`;
  }
  const profile = /^\/s\/profile\/([^/]{1,192})\/?$/.exec(value);
  if (!profile) return null;
  try {
    const username = decodeURIComponent(profile[1]);
    if (!username || /[\s\\/?#\u0000-\u001f]/.test(username) || username === '.' || username === '..') return null;
    return `/s/profile/${encodeURIComponent(username)}`;
  } catch { return null; }
}

export function parseContentHandoff(value) {
  if (typeof value !== 'string' || !value.startsWith('roratrial://link/s/')) return null;
  const path = value.slice('roratrial://link'.length);
  const canonical = contentSharePath(path);
  // Custom handoffs have no decorative slug or trailing slash.
  return canonical === path ? canonical : null;
}

export function contentHandoffUrl(path) {
  const canonical = contentSharePath(path);
  return canonical ? `roratrial://link${canonical}` : null;
}

export function contentDestination(type, id, share) {
  if (!contentSharePath(`/s/${type}/${id}`)) return null;
  if (type === 'verse-post') return `/main/feed?sharedPost=${id}`;
  if (type === 'profile') return `/profile/${encodeURIComponent(decodeURIComponent(id))}`;
  if (type === 'post') return share?.creator?.username ? `/profile/${encodeURIComponent(share.creator.username)}?post=${id}` : null;
  const path = share?.destination?.inAppPath;
  return type === 'verse' && /^\/main\/[^/?#\\]+\/preview$/.test(path || '') ? path : null;
}
