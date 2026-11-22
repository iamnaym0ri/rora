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
    // The server's own headers decide (refinement list 02 A2): media it marks
    // cacheable (versioned URLs, max-age) comes from the device cache when seen
    // before; what it marks `no-store` is fetched every time, as before.
    cache: 'default',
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
 * One credentialed fetch per URL, shared by every consumer that shows it.
 *
 * Concurrent requests for a URL join the same in-flight load. The object URL is
 * revoked only after the last holder releases it AND `graceMs` has passed, so a
 * list that unmounts and remounts (a loading flip, a route re-entry) reuses the
 * bytes instead of fetching them again. An account change purges everything at
 * once, with no grace. Failures are never cached, so `retry()` fetches again.
 * Replacing an object mints a new reference, so a URL key cannot show stale bytes.
 */
export function createSharedProtectedMediaLoader({ load = loadProtectedMedia, boundary = null, graceMs = 60_000 } = {}) {
  const entries = new Map();
  let boundToBoundary = false;

  function drop(source, entry) {
    clearTimeout(entry.timer);
    if (entries.get(source) === entry) entries.delete(source);
    entry.abort.abort();
    entry.promise.then((result) => result.revoke(), () => {});
  }

  const sharedLoad = function sharedLoad(source, { signal } = {}) {
    if (!boundToBoundary && boundary?.onReset) {
      boundary.onReset(() => { for (const [key, entry] of [...entries]) drop(key, entry); });
      boundToBoundary = true;
    }
    let entry = entries.get(source);
    if (!entry) {
      const abort = new AbortController();
      const created = { refs: 0, timer: null, abort, result: null, promise: load(source, { signal: abort.signal }) };
      created.promise.then((result) => { created.result = result; }, () => { if (entries.get(source) === created) entries.delete(source); });
      entries.set(source, created);
      entry = created;
    }
    const held = entry;
    clearTimeout(held.timer);
    held.timer = null;
    held.refs += 1;
    let released = false;
    const release = () => {
      if (released) return;
      released = true;
      held.refs -= 1;
      if (held.refs > 0 || entries.get(source) !== held) return;
      held.timer = setTimeout(() => { if (held.refs === 0) drop(source, held); }, graceMs);
    };
    return new Promise((resolve, reject) => {
      const onAbort = () => { release(); reject(new DOMException("Aborted", "AbortError")); };
      if (signal?.aborted) { onAbort(); return; }
      signal?.addEventListener("abort", onAbort, { once: true });
      held.promise.then(
        (result) => { signal?.removeEventListener("abort", onAbort); if (!released) resolve({ url: result.url, revoke: release }); },
        (error) => { signal?.removeEventListener("abort", onAbort); release(); reject(error); },
      );
    });
  };
  // The object URL of bytes already held for `source` (in use, or within its
  // grace), or null: a renderer coming back shows them on its first frame
  // instead of a blank one while its own request joins the entry (list 02 A2).
  sharedLoad.peek = (source) => {
    const entry = entries.get(source);
    return entry?.result?.url && !entry.abort.signal.aborted ? entry.result.url : null;
  };
  return sharedLoad;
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
