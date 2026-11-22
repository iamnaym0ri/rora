import { isNativeTrial } from './native.js';
import { nativeMediaStore } from './persistentMediaCache.js';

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
export async function loadProtectedMedia(source, { signal, expect = 'image/', fetchImpl = fetch, urlApi = URL, store = nativeMediaStore() } = {}) {
  const url = String(source || '');
  if (!/^https:\/\//i.test(url)) throw new TypeError('Protected media must be an https resource');
  const wrongKind = () => new TypeError('Protected media is not the expected kind');
  const matches = (type) => !expect || String(type || '').toLowerCase().startsWith(expect);

  // List 02 follow-up: what this account kept from an earlier visit (platform/persistentMediaCache.js) shows with no
  // request at all. An object known to be of another kind is refused without fetching it again.
  if (store) {
    let kept = null;
    try { kept = await store.get(url); } catch { kept = null; }
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    if (kept?.negative && !matches(kept.type)) throw wrongKind();
    if (kept?.blob && matches(kept.type || kept.blob.type)) return objectUrlFor(kept.blob, urlApi);
  }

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
    // A refused re-check: the object was removed or restricted, so nothing kept for it may show again.
    if (store && [404, 410].includes(response.status)) void store.drop(url).catch(() => {});
    const error = new Error('Protected media is unavailable');
    error.status = response.status;
    throw error;
  }
  const cacheControl = response.headers?.get?.('cache-control') || '';
  const headerType = response.headers?.get?.('content-type') || '';
  // The server decides the type; this only refuses to hand a caller something
  // it did not ask for, so a mislabelled object cannot become a script tag. A
  // labelled mismatch is refused before its body is read (a video asked for as
  // a picture is not downloaded only to be refused).
  if (headerType && !matches(headerType)) {
    try { await response.body?.cancel?.(); } catch { /* nothing to release */ }
    if (store) void store.putNegative(url, { cacheControl, type: headerType.split(';')[0].trim() }).catch(() => {});
    throw wrongKind();
  }

  const blob = await response.blob();
  if (!matches(blob?.type)) throw wrongKind();
  if (store) void store.put(url, blob, { cacheControl, type: blob.type }).catch(() => {});
  return objectUrlFor(blob, urlApi);
}

function objectUrlFor(blob, urlApi) {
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

/**
 * List 02 follow-up (owner, 22 Nov 2026): in the app, a plain `<img>` whose `src` is Rora media (an avatar or a
 * picture rendered without ProtectedImage) goes through the same loader, so what the app kept shows with no request.
 *
 * The `src` is taken before the browser sees it (the `src` property and `setAttribute('src')` of images), resolved
 * through `load` (the shared loader: the persistent store first, else one credentialed fetch), and the element gets
 * the object URL. A failure hands the element its original URL, so it fails (or loads) exactly as it did before.
 * Anything that is not Rora media (blob:, data:, bundled assets, other sites) passes straight through. One hold per
 * URL is kept (bounded); an account change drops them all. The website never installs this.
 */
export function installNativeImageRouting({ load, toSource, boundary = null, win = typeof window !== 'undefined' ? window : null, maxHeld = 400 } = {}) {
  if (!win?.HTMLImageElement || !win.Element || win.__roraImageRouting) return false;
  const proto = win.HTMLImageElement.prototype;
  const descriptor = Object.getOwnPropertyDescriptor(proto, 'src');
  const nativeSetAttribute = win.Element.prototype.setAttribute;
  if (!descriptor?.set || !descriptor.get) return false;
  win.__roraImageRouting = true;
  const tokens = new WeakMap();
  const held = new Map();
  boundary?.onReset?.(() => { held.clear(); });
  const holdFor = (source) => {
    const existing = held.get(source);
    if (existing) { held.delete(source); held.set(source, existing); return existing.promise; }
    const entry = {};
    entry.promise = load(source).then((result) => { entry.release = result.revoke; return result.url; });
    entry.promise.catch(() => { if (held.get(source) === entry) held.delete(source); });
    held.set(source, entry);
    while (held.size > maxHeld) {
      const [oldest, old] = held.entries().next().value;
      held.delete(oldest);
      old.release?.();
    }
    return entry.promise;
  };
  const route = (img, value, assign) => {
    const source = toSource(value);
    if (!source) { tokens.delete(img); assign(value); return; }
    const token = {};
    tokens.set(img, token);
    holdFor(source).then(
      (url) => { if (tokens.get(img) === token) assign(url); },
      () => { if (tokens.get(img) === token) assign(source); },
    );
  };
  Object.defineProperty(proto, 'src', {
    configurable: true, enumerable: descriptor.enumerable, get: descriptor.get,
    set(value) { route(this, value, (next) => descriptor.set.call(this, next)); },
  });
  win.Element.prototype.setAttribute = function setAttribute(name, value) {
    if (this instanceof win.HTMLImageElement && String(name).toLowerCase() === 'src') {
      route(this, value, (next) => nativeSetAttribute.call(this, 'src', next));
      return undefined;
    }
    return nativeSetAttribute.call(this, name, value);
  };
  return true;
}
