import { isNativeTrial } from './native.js';

/**
 * Getting protected bytes into a bundled app's DOM.
 *
 * ─── The incompatibility this exists to fix ────────────────────────────────
 *
 * Private media answers with `Cross-Origin-Resource-Policy: same-site`
 * (backend `mediaArch/mediaContract.js`). A bundled document is served from
 * `https://localhost` or `capacitor://localhost`; the bytes come from the API
 * origin. Those are NOT the same site, so the WebView refuses the response
 * before anything else is considered.
 *
 * That refusal has nothing to do with cookies, and this is the part worth being
 * precise about: cookie availability and resource-policy enforcement are
 * separate gates. An `<img src>` in a bundled app can carry a perfectly good
 * session cookie and still be dropped on CORP alone. So "the cookie works on
 * device" would never have been the answer, and no amount of deferring to
 * device testing closes it.
 *
 * ─── Why a fetch, and why that is not a loophole ───────────────────────────
 *
 * CORP governs `no-cors` subresource loads — which is what `<img src>` is. A
 * credentialed `fetch` is a CORS request, so it is governed by CORS instead,
 * and CORS already has an exact, credentialed allowlist that the app's origin
 * is in. Nothing is relaxed to make this work: the backend keeps `same-site`
 * for everyone, the audience check still runs per request, and the app simply
 * asks in a mode the browser is willing to answer.
 *
 * The bytes then live as a `blob:` URL owned by this document, revoked when the
 * consumer is done with it. No capability URL is retained.
 *
 * ─── The part this does NOT solve ──────────────────────────────────────────
 *
 * Video. A blob is the whole resource in memory, so it cannot serve Range
 * requests and cannot stream. Loading a long video this way is a memory
 * problem, not a fix. `nativeMediaMode()` reports `blob` for images and
 * `unsupported` for video precisely so callers cannot quietly get this wrong;
 * the video path is a stated Phase 8 decision, not something pretended closed.
 */

/** Only images are safe to carry as a blob. See the note above about Range. */
const BLOB_SAFE = /^image\//i;

/**
 * How this platform should fetch a protected resource of this kind.
 *
 * `direct` — an ordinary `src`, which is correct on web: same-site, so CORP is
 * satisfied and the browser streams it.
 * `blob`   — fetch with credentials, render from a blob URL.
 * `unsupported` — known not to work here; the caller must show an honest state
 * rather than an element that will silently never load.
 */
export function nativeMediaMode(contentKind = 'image') {
  if (!isNativeTrial()) return 'direct';
  return BLOB_SAFE.test(String(contentKind || '')) || contentKind === 'image' ? 'blob' : 'unsupported';
}

/**
 * Fetch a protected resource and hand back a revocable object URL.
 *
 * Returns `{ url, revoke }`. The caller MUST call `revoke()`; an un-revoked
 * blob keeps the bytes alive for the life of the document, which on a phone is
 * the whole session.
 */
export async function loadProtectedMedia(source, { signal, expect = 'image/' } = {}) {
  const url = String(source || '');
  if (!/^https:\/\//i.test(url)) throw new TypeError('Protected media must be an https resource');

  const response = await fetch(url, {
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

  const objectUrl = URL.createObjectURL(blob);
  let revoked = false;
  return {
    url: objectUrl,
    revoke() {
      if (revoked) return;
      revoked = true;
      URL.revokeObjectURL(objectUrl);
    },
  };
}
