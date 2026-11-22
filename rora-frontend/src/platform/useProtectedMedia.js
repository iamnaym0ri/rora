import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { apiOrigin, createProtectedMediaController, createSharedProtectedMediaLoader, installNativeImageRouting, isProtectedMediaUrl, nativeMediaMode } from "./nativeMedia.js";
import { nativeSessionBoundary } from "./sessionBoundary.js";

// One fetch per URL per document, shared by every renderer showing it; purged
// outright on an account change.
const sharedProtectedMedia = createSharedProtectedMediaLoader({ boundary: nativeSessionBoundary });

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
    // Already held: shown as it is while this request joins it (no blank frame).
    const kept = sharedProtectedMedia.peek?.(source);
    setResult((old) => (kept
      ? (old.source === source && old.url === kept ? old : { state: "ready", url: kept, source })
      : { state: "loading", url: "", source }));
    controller.request(source)
      .then((url) => { if (live && url) setResult({ state: "ready", url, source }); })
      .catch((error) => { if (live && error?.name !== "AbortError") setResult({ state: "error", url: "", source, status: error?.status || 0 }); });
    return () => {
      live = false;
      controller.release();
    };
  }, [gated, mode, controller, source, attempt]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  if (!gated || mode === "stream") return { state: "ready", url: source, retry, gated, streaming: gated && mode === "stream" };
  // A source that changed since the last effect settled must not show the
  // previous source's bytes for a frame.
  if (result.source !== source) {
    return held ? { state: "ready", url: held, retry, gated: true } : { state: mode === "blob" ? "loading" : "unsupported", url: "", retry, gated: true };
  }
  return { ...result, retry, gated: true };
}

export default useProtectedMedia;
