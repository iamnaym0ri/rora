import { parseInternalDestination, parseOAuthReturn } from './urlPolicy.js';
/** OS launch and warm callbacks sometimes deliver the same URL twice. Memory
 * only; OAuth codes and invitation tokens never enter durable storage/logging. */
export function createLinkDeliveryGuard({ siteOrigin, linkOrigins = [], now = Date.now, windowMs = 3000 } = {}) {
  const seen = new Map();
  return value => {
    const oauth = parseOAuthReturn(value);
    const path = oauth ? null : parseInternalDestination(value, siteOrigin, linkOrigins);
    if (!oauth && !path) return null;
    const key = oauth ? value : path;
    const time = now();
    for (const [url, at] of seen) if (time - at >= windowMs) seen.delete(url);
    if (seen.has(key)) return null;
    if (seen.size >= 20) seen.delete(seen.keys().next().value);
    seen.set(key, time);
    return oauth ? { kind: 'oauth', value } : { kind: 'destination', path };
  };
}
export async function dispatchProductDestination(path, { navigate, openBrowser, siteOrigin, state }) {
  const safe = parseInternalDestination(path, siteOrigin);
  if (!safe) return false;
  // Track A owns the preview renderer. Until its branch is integrated, use its
  // canonical signed-out browser page rather than mount a missing app route or
  // invent a duplicate claim/join flow. OS association still arrives here.
  if (/^\/p\//.test(safe) || isBrowserShare(safe, siteOrigin)) await openBrowser(new URL(safe, siteOrigin).href);
  else navigate(safe, state ? { state } : undefined);
  return true;
}

export function isBrowserShare(path, siteOrigin) {
  const url = new URL(path, siteOrigin);
  return url.pathname.startsWith('/s/') && url.searchParams.get('rora_web') === '1';
}
