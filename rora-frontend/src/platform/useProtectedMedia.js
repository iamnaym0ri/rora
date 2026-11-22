import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { apiOrigin, createProtectedMediaController, createSharedProtectedMediaLoader, installNativeImageRouting, isProtectedMediaUrl, isTransientMediaFailure, nativeMediaMode } from "./nativeMedia.js";
import { nativeSessionBoundary } from "./sessionBoundary.js";

// One fetch per URL per document, shared by every renderer showing it; purged
// outright on an account change.
const sharedProtectedMedia = createSharedProtectedMediaLoader({ boundary: nativeSessionBoundary });
// Refinement list 03 (owner, I3: Joined feed pictures "unavailable", and back later). A failed load used to stay
// failed for as long as its tile was mounted: one network hiccup or busy answer was an "unavailable" picture until the
// tile scrolled away and back. A transient failure (nativeMedia.isTransientMediaFailure) is now tried once more after
// a moment, quietly (the tile stays loading), and a failure still shown is tried again when the network or the app
// comes back. A refusal of the object (403, 404, 410, the wrong kind) stays unavailable, as before.
export const MEDIA_RETRY_MS = 600;

// List 02 follow-up: in the app, plain <img> elements showing Rora media use the same loader (and so the media the
// app kept across launches). The website keeps the browser's own cache.
if (nativeMediaMode("image") === "blob") {
  installNativeImageRouting({
    load: (source) => sharedProtectedMedia(source),
    toSource: (value) => (isProtectedMediaUrl(value) ? new URL(String(value), apiOrigin()).href : null),
    boundary: nativeSessionBoundary,
  });
}

/**
 * The one hook renderers use to turn a server-minted media URL into a `src`.
 *
 *   web, or a URL the API does not serve → `{ state: "ready", url: src }`, no work
 *   native image on the API origin      → credentialed fetch, blob URL, revoked
 *                                          on unmount, on `src` change and on
 *                                          account change
 *   native video on the API origin      → credentialed CORS media streaming
 *
 * `retry()` re-requests after a failure. Reads are idempotent, so a retry can
 * never duplicate anything.
 */
export function useProtectedMedia(src, { kind = "image" } = {}) {
  const rawSource = String(src || "");
  const source = isProtectedMediaUrl(rawSource) ? new URL(rawSource, apiOrigin()).href : rawSource;
  const mode = nativeMediaMode(kind);
  const gated = mode !== "direct" && isProtectedMediaUrl(source);
  const [attempt, setAttempt] = useState(0);
  // Bytes still held for this source show on the first frame (list 02 A2).
  const held = gated && mode === "blob" ? sharedProtectedMedia.peek?.(source) || "" : "";
  const [result, setResult] = useState(() => (held
    ? { state: "ready", url: held, source }
    : { state: gated ? (mode === "blob" ? "loading" : "unsupported") : "ready", url: gated ? "" : source, source }));
  const controllerRef = useRef(null);

  const controller = useMemo(() => {
    if (!gated || mode !== "blob") return null;
    return createProtectedMediaController({ boundary: nativeSessionBoundary, load: sharedProtectedMedia });
  }, [gated, mode]);
  controllerRef.current = controller;

  useEffect(() => {
    if (!gated || mode === "stream") return undefined;
    if (mode !== "blob" || !controller) {
      setResult({ state: "unsupported", url: "", source });
      return undefined;
    }
    let live = true;
    let retried = false;
    let timer = null;
    // Already held: shown as it is while this request joins it (no blank frame).
    const kept = sharedProtectedMedia.peek?.(source);
    setResult((old) => (kept
      ? (old.source === source && old.url === kept ? old : { state: "ready", url: kept, source })
      : { state: "loading", url: "", source }));
    const run = () => controller.request(source)
      .then((url) => { if (live && url) setResult({ state: "ready", url, source }); })
      .catch((error) => {
        if (!live || error?.name === "AbortError") return;
        if (!retried && isTransientMediaFailure(error)) {
          retried = true;
          timer = setTimeout(() => { timer = null; if (live) void run(); }, MEDIA_RETRY_MS);
          return;
        }
        setResult({ state: "error", url: "", source, status: error?.status || 0, transient: isTransientMediaFailure(error) });
      });
    void run();
    return () => {
      live = false;
      if (timer) clearTimeout(timer);
      controller.release();
    };
  }, [gated, mode, controller, source, attempt]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  // A transient failure still shown is tried again when the network or the app comes back.
  const transientFailure = result.state === "error" && result.source === source && result.transient === true;
  useEffect(() => {
    if (!transientFailure || typeof window === "undefined") return undefined;
    const again = () => { if (document.visibilityState !== "hidden") retry(); };
    window.addEventListener("online", again);
    document.addEventListener("visibilitychange", again);
    return () => {
      window.removeEventListener("online", again);
      document.removeEventListener("visibilitychange", again);
    };
  }, [transientFailure, retry]);

  if (!gated || mode === "stream") return { state: "ready", url: source, retry, gated, streaming: gated && mode === "stream" };
  // A source that changed since the last effect settled must not show the
  // previous source's bytes for a frame.
  if (result.source !== source) {
    return held ? { state: "ready", url: held, retry, gated: true } : { state: mode === "blob" ? "loading" : "unsupported", url: "", retry, gated: true };
  }
  return { ...result, retry, gated: true };
}

export default useProtectedMedia;
