import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createProtectedMediaController, isProtectedMediaUrl, nativeMediaMode } from "./nativeMedia.js";
import { nativeSessionBoundary } from "./sessionBoundary.js";

/**
 * The one hook renderers use to turn a server-minted media URL into a `src`.
 *
 *   web, or a URL the API does not serve → `{ state: "ready", url: src }`, no work
 *   native image on the API origin      → credentialed fetch, blob URL, revoked
 *                                          on unmount, on `src` change and on
 *                                          account change
 *   native video on the API origin      → `{ state: "unsupported" }` (Phase 4)
 *
 * `retry()` re-requests after a failure. Reads are idempotent, so a retry can
 * never duplicate anything.
 */
export function useProtectedMedia(src, { kind = "image" } = {}) {
  const source = String(src || "");
  const mode = nativeMediaMode(kind);
  const gated = mode !== "direct" && isProtectedMediaUrl(source);
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState({ state: gated ? (mode === "blob" ? "loading" : "unsupported") : "ready", url: gated ? "" : source, source });
  const controllerRef = useRef(null);

  const controller = useMemo(() => {
    if (!gated || mode !== "blob") return null;
    return createProtectedMediaController({ boundary: nativeSessionBoundary });
  }, [gated, mode]);
  controllerRef.current = controller;

  useEffect(() => {
    if (!gated) return undefined;
    if (mode !== "blob" || !controller) {
      setResult({ state: "unsupported", url: "", source });
      return undefined;
    }
    let live = true;
    setResult({ state: "loading", url: "", source });
    controller.request(source)
      .then((url) => { if (live && url) setResult({ state: "ready", url, source }); })
      .catch((error) => { if (live && error?.name !== "AbortError") setResult({ state: "error", url: "", source, status: error?.status || 0 }); });
    return () => {
      live = false;
      controller.release();
    };
  }, [gated, mode, controller, source, attempt]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  if (!gated) return { state: "ready", url: source, retry, gated: false };
  // A source that changed since the last effect settled must not show the
  // previous source's bytes for a frame.
  if (result.source !== source) return { state: mode === "blob" ? "loading" : "unsupported", url: "", retry, gated: true };
  return { ...result, retry, gated: true };
}

export default useProtectedMedia;
