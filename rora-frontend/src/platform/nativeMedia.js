import { isNativeTrial } from './native.js';

/** Images retain the Phase 2 blob adapter. Video uses the WebView media stack
 * in credentialed CORS mode: native streaming/Range without a JavaScript blob.
 * Same session, exact server origins, same-site CORP and per-request authority.
 */
export function nativeMediaMode(contentKind = 'image') {
  if (!isNativeTrial()) return 'direct';
  if (contentKind === 'video' || /^video\//i.test(contentKind)) return 'stream';
  return contentKind === 'image' || /^image\//i.test(contentKind) ? 'blob' : 'unsupported';
}

/** The API origin the bundled app talks to, from the build configuration. */
export function apiOrigin() {
  const base = import.meta.env?.VITE_BACKEND_URL || import.meta.env?.VITE_API_BASE_URL || '';
  try { return new URL(base).origin; } catch { return ''; }
}

/**
 * Is this URL one the API serves — and therefore one a bundled WebView must
 * fetch rather than embed?
 *
 * The rule is by ORIGIN, not by path: every byte route on the API answers
 * with the same resource policy, and a public object fetched with credentials
 * costs nothing. Anything else (a CDN, an external site, a `blob:` or `data:`
 * URL the document already owns) stays a plain `src`. Only recognized relative media routes resolve on the API; bundled static
 * assets remain on the document origin.
 */
export function isProtectedMediaUrl(source, origin = apiOrigin()) {
  const value = String(source || '').trim();
  if (!value || !origin) return false;
  if (/^(blob|data):/i.test(value)) return false;
  if (value.startsWith('/') && !value.startsWith('//')) {
    // Bundled /icons, /avatars and other static assets stay on this document.
    return /^\/(?:media\/|verses\/\d+\/(?:resources|reader|showcase|channel-hub)\/)/.test(value);
  }
  try { return new URL(value).origin === origin; } catch { return false; }
}

/**
 * Fetch a protected resource and hand back a revocable object URL.
 *
 * Returns `{ url, revoke }`. The caller MUST call `revoke()`; an un-revoked
 * blob keeps the bytes alive for the life of the document, which on a phone is
 * the whole session.
 */
export async function loadProtectedMedia(source, { signal, expect = 'image/', fetchImpl = fetch, urlApi = URL } = {}) {
  const url = String(source || '');
  if (!/^https:\/\//i.test(url)) throw new TypeError('Protected media must be an https resource');

  const response = await fetchImpl(url, {
    method: 'GET',
    // The byte route re-checks this viewer's audience, moderation and lifecycle
    // on every request. Without the session it has nobody to check.
    credentials: 'include',
    cache: 'no-store',
    signal,
  });
  if (!response.ok) {
    const error = new Error('Protected media is unavailable');
    error.status = response.status;
    throw error;
  }

  const blob = await response.blob();
  // The server decides the type; this only refuses to hand a caller something
  // it did not ask for, so a mislabelled object cannot become a script tag.
  if (expect && !String(blob?.type || '').toLowerCase().startsWith(expect)) {
    throw new TypeError('Protected media is not the expected kind');
  }

  const objectUrl = urlApi.createObjectURL(blob);
  let revoked = false;
  return {
    url: objectUrl,
    revoke() {
      if (revoked) return;
      revoked = true;
      urlApi.revokeObjectURL(objectUrl);
    },
  };
}

/**
 * One in-flight protected load, owned by one consumer.
 *
 * Pure logic, no React: `request(source)` fetches, `release()` aborts anything
 * in flight and revokes anything held. The controller also registers its own
 * release with the account boundary, so an account switch tears every held
 * blob down without any consumer having to remember to — and a late response
 * from the previous account is dropped, never displayed, because the boundary
 * generation it was captured under no longer matches.
 */
export function createProtectedMediaController({ load = loadProtectedMedia, boundary = null, abortController = () => new AbortController() } = {}) {
  let held = null;
  let controller = null;
  let unregister = null;
  let sequence = 0;

  function release() {
    sequence += 1;
    if (controller) { controller.abort(); controller = null; }
    if (held) { held.revoke(); held = null; }
    if (unregister) { unregister(); unregister = null; }
  }

  async function request(source) {
    release();
    const mine = sequence;
    const generation = boundary?.capture?.();
    controller = abortController();
    if (boundary?.register) unregister = boundary.register(release);
    let result;
    try {
      result = await load(source, { signal: controller.signal });
    } catch (error) {
      if (mine !== sequence) return null;
      throw error;
    }
    // Stale: released, re-requested, or the account changed underneath us.
    if (mine !== sequence || (boundary?.current && !boundary.current(generation))) {
      result.revoke();
      return null;
    }
    held = result;
    return result.url;
  }

  return { request, release, get holding() { return held !== null; } };
}
