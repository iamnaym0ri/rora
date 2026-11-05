/* eslint-disable no-control-regex -- OS URL validation deliberately rejects control bytes. */
import { parseContentHandoff } from './contentLinks.js';
const ROUTES = [
  /^\/(?:app|login|register|forgot-password|settings|verse-settings|profile|terms|privacy|contact|appeal)\/?$/,
  /^\/register\/complete\/?$/,
  /^\/legal\/(?:history|upcoming)\/?$/,
  /^\/main\/(?:feed|messages|verses|overview)\/?$/,
  /^\/main\/[^/]+\/preview\/?$/,
  /^\/(?:join|profile|showcase)\/[^/]+\/?$/,
  // Track A's outreach preview (cross-track contract, A2a). Signed-out and
  // read-only: the token buys a view of ONE draft and mutates nothing. The
  // exact 43-char token shape is the same one the backend enforces. The
  // privilege portal's unrelated /p/<token> lives on the API host, which the
  // exact-origin check below rejects on its own.
  /^\/p\/[A-Za-z0-9_-]{43}\/?$/,
  /^\/s\/(?:post|verse-post|verse|board|profile|tracker)\/[^/]+(?:\/[^/]+)?\/?$/,
  /^\/verse\/[^/]+(?:\/[^/]+)*\/?$/,
];
// The official app host serves the same routes as the website, and the platform
// association files claim both, so the OS hands this app links on either. Each
// extra origin must be an exact HTTPS origin; anything else is ignored, and the
// API host is never one of them.
const isLinkOrigin = (origin, url) => {
  try { const link = new URL(origin); return link.protocol === 'https:' && link.origin === origin && url.origin === origin; } catch { return false; }
};
export function parseInternalDestination(value, siteOrigin, linkOrigins = []) {
  if (typeof value === 'string' && value.startsWith('roratrial:')) value = parseContentHandoff(value);
  if (typeof value !== 'string' || value.length > 2048 || /[\\\u0000-\u0020]/.test(value)
    || /%(?:2f|5c|2e|00)/i.test(value) || /\/(?:\.|\.\.)(?:\/|$)/.test(value) || value.startsWith('//')) return null;
  try {
    const site = new URL(siteOrigin);
    const url = new URL(value, site);
    const accepted = url.origin === site.origin || linkOrigins.some(origin => isLinkOrigin(origin, url));
    if (site.protocol !== 'https:' || !accepted || url.username || url.password || url.hash) return null;
    if (!ROUTES.some(pattern => pattern.test(url.pathname))) return null;
    if (/^\/s\/(?:post|verse-post)\//.test(url.pathname) && !/^\/s\/(?:post|verse-post)\/[1-9][0-9]{0,18}\/?$/.test(url.pathname)) return null;
    // Query state is data only; provider credentials/redirect targets cannot be
    // smuggled through the OS URL dispatcher. Product APIs still authorize reads.
    const params = new URLSearchParams();
    for (const key of ['invite', 'inviteToken', 'invite_token', 'room', 'channel', 'threadId', 'tab']) {
      const value = url.searchParams.get(key);
      if (value && value.length <= 512 && !/[\u0000-\u001f\\]/.test(value)) params.set(key, value);
    }
    for (const key of ['post', 'sharedPost']) {
      const id = url.searchParams.get(key);
      if (/^(?:\/main\/feed|\/profile\/[^/]+)\/?$/.test(url.pathname) && id !== null) {
        if (!/^[1-9][0-9]{0,18}$/.test(id) || url.searchParams.getAll(key).length !== 1) return null;
        params.set(key, id);
      }
    }
    if (params.has('post') && params.has('sharedPost')) return null;
    // Only these Verse consumers accept a post identifier. Keep it an opaque,
    // bounded integer string across both native receipt and dispatch. Ambiguous
    // or malformed identifiers are dropped, never forwarded to another route.
    const focusKeys = ['focusPostId', 'postId'].filter(key => url.searchParams.has(key));
    if (focusKeys.length === 1) {
      const key = focusKeys[0], ids = url.searchParams.getAll(key);
      const consumes = /^\/verse\/[^/]+\/feed\/item\/?$/.test(url.pathname)
        || (key === 'focusPostId' && /^\/verse\/[^/]+\/feed\/?$/.test(url.pathname));
      if (consumes && ids.length === 1 && /^[1-9][0-9]{0,18}$/.test(ids[0])) params.set(key, ids[0]);
    }
    if (url.pathname.startsWith('/s/') && url.searchParams.get('rora_web') === '1') params.set('rora_web', '1');
    return url.pathname + (params.size ? `?${params}` : '');
  } catch { return null; }
}
/**
 * A mail link the app may hand to the phone's mail app (Contact, Child
 * safety, Delete account, the share sheet's Email). Only `mailto:`, bounded,
 * with no raw whitespace or control bytes; nothing here widens which web
 * links the app opens (externalHttps stays https-only).
 */
export function mailtoHref(value) {
  if (typeof value !== 'string' || value.length > 2048 || /[\\\u0000- \u007f]/.test(value)) return null;
  try {
    const url = new URL(value);
    return url.protocol === 'mailto:' ? url.href : null;
  } catch { return null; }
}
export function externalHttps(value) {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password || /[\u0000-\u0020\\]/.test(value)) return null;
    return url.href;
  } catch { return null; }
}
// Resource links retain their existing HTTP(S) contract. This does not widen
// native browser/OAuth destinations, which continue to use externalHttps.
export function externalHttp(value) {
  if (typeof value !== 'string') return null;
  try {
    const url = new URL(value);
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password
      || /[\u0000-\u0020\u007f\\]/.test(value)) return null;
    return url.href;
  } catch { return null; }
}
export function parseOAuthReturn(value) {
  try {
    const url = new URL(value);
    if (url.protocol !== 'roratrial:' || url.hostname !== 'oauth' || url.pathname !== '/return'
      || url.username || url.password || url.port || url.hash) return null;
    const fields = ['attempt', 'state', 'code', 'error'];
    if ([...url.searchParams.keys()].some(key => !fields.includes(key)) || fields.some(key => url.searchParams.getAll(key).length > 1)) return null;
    const result = Object.fromEntries(fields.map(key => [key, url.searchParams.get(key) || '']));
    if (![result.attempt, result.state].every(value => /^[A-Za-z0-9_-]{43}$/.test(value))) return null;
    if (result.error) return result.error === 'mobile_browser_step_required' && !result.code ? result : null;
    return /^[A-Za-z0-9_-]{43}$/.test(result.code) ? result : null;
  } catch { return null; }
}
