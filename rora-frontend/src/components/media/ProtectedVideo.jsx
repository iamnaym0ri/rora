import { useEffect, useRef, useState } from "react";
import { VideoOff } from "lucide-react";
import { useProtectedMedia } from "../../platform/useProtectedMedia.js";
import { createStreamingMediaController } from "../../platform/mediaLifecycle.js";
import { nativeSessionBoundary } from "../../platform/sessionBoundary.js";
import { isNativeAndroidMedia, keepShownVideo, keepsShownVideos, readStoredVideo, storeVideoAfterFullLoad, videoKeepNow } from "../../platform/nativeMedia.js";

/**
 * Native protected media streams through the same cookie-bearing WebView.
 *
 * Refinement list 03 (owner, I4): a small video this account already loaded in full plays from the app's media store
 * (nativeMedia.readStoredVideo) with no request; the first time it streams as before, and once it has loaded in full
 * it is kept (nativeMedia.storeVideoAfterFullLoad: immutable, at most 20 MB). Kept bytes that will not play fall back
 * to the stream.
 *
 * List 04 item 4 (owner, 23 Nov): `keepWhenShown` (a conversation's videos). Android's WebView never buffers a whole
 * video it has not played, so there such a video is kept once it is on screen with its metadata, one at a time
 * (nativeMedia.keepVideoNow / keepShownVideo). iOS is unchanged. Follow-up 3: only on wifi or ethernet (or an unknown
 * type with Save-Data off); on mobile data or with Save-Data, only after a full load, as on iOS (keepsShownVideos).
 */
export default function ProtectedVideo({ src, poster, ref: suppliedRef, className = "", style, aspectRatio, width, height, children, onError, onLoadedData, loadingOnError = false, keepWhenShown = false, ...rest }) {
  const media = useProtectedMedia(src, { kind: "video" });
  const posterMedia = useProtectedMedia(poster);
  const element = useRef(null);
  const [failure, setFailure] = useState(null);
  const [attempt, setAttempt] = useState(0);
  // The kept copy of a streamed video: { source, url } (a blob URL), { source, url: null } (stream it), or null while
  // the store is being read (nothing is attached until then, so no Range request starts for a kept video).
  const [stored, setStored] = useState(null);
  const failed = failure === media.url;
  const ratio = aspectRatio || (Number(width) > 0 && Number(height) > 0 ? `${Number(width)} / ${Number(height)}` : undefined);
  const storedFor = stored?.source === media.url ? stored : null;

  useEffect(() => {
    if (!media.streaming) return undefined;
    let live = true;
    let held = null;
    setStored(null);
    readStoredVideo(media.url).then((kept) => {
      if (!live) { kept?.revoke(); return; }
      held = kept;
      setStored({ source: media.url, url: kept?.url || null });
    }, () => { if (live) setStored({ source: media.url, url: null }); });
    return () => { live = false; held?.revoke(); };
  }, [media.streaming, media.url, attempt]);

  const playing = storedFor ? storedFor.url || media.url : null;
  useEffect(() => {
    if (!media.streaming || !playing || !element.current) return undefined;
    return createStreamingMediaController(element.current, { source: playing, boundary: nativeSessionBoundary });
  }, [media.streaming, media.url, playing, attempt]);

  // Streamed (not kept yet): once it has loaded in full, keep it for the next open. On Android, a conversation's video
  // once it is on screen with its metadata (list 04 item 4), when the connection is unmetered (follow-up 3).
  const streamingSource = storedFor && !storedFor.url ? media.url : null;
  const keepShown = keepWhenShown && isNativeAndroidMedia();
  useEffect(() => {
    const node = element.current;
    if (!streamingSource || !node) return undefined;
    let asked = false, onScreen = false;
    const check = () => {
      if (asked) return;
      const keep = videoKeepNow(node, { android: keepShown, onScreen });
      if (!keep) return;
      asked = true;
      if (keep === "full") { void storeVideoAfterFullLoad(streamingSource); return; }
      // On mobile data by the time its turn came: not fetched, and a full load may still keep it.
      void keepShownVideo(streamingSource).then((kept) => { if (!kept && !keepsShownVideos()) asked = false; });
    };
    const events = keepShown ? ["progress", "canplaythrough", "ended", "loadedmetadata"] : ["progress", "canplaythrough", "ended"];
    for (const name of events) node.addEventListener(name, check);
    const seen = keepShown && typeof IntersectionObserver === "function"
      ? new IntersectionObserver((entries) => { onScreen = entries.some((entry) => entry.isIntersecting); check(); })
      : null;
    seen?.observe(node);
    return () => { seen?.disconnect(); for (const name of events) node.removeEventListener(name, check); };
  }, [streamingSource, keepShown]);

  return <>
    <video {...rest} poster={posterMedia.url || undefined}
      ref={node => { element.current = node; if (typeof suppliedRef === "function") suppliedRef(node); else if (suppliedRef) suppliedRef.current = node; }}
      crossOrigin={media.streaming ? "use-credentials" : rest.crossOrigin}
      src={media.streaming ? undefined : media.url || undefined}
      className={className || undefined}
      style={ratio ? { aspectRatio: ratio, ...(style || {}) } : style}
      width={width} height={height} data-media-state={failed ? loadingOnError ? 'loading' : "error" : "ready"}
      data-media-stored={storedFor?.url ? "true" : undefined}
      onError={event => {
        // Kept bytes that will not play: stream it instead, as before.
        if (storedFor?.url) { setStored({ source: media.url, url: null }); return; }
        if (loadingOnError || media.streaming && element.current?.getAttribute('src')) setFailure(media.url);
        onError?.(event);
      }}
      onLoadedData={event => { setFailure(null); onLoadedData?.(event); }}
    >{children}</video>
    {failed && !loadingOnError && <div className="rora-media-state" role="status"><VideoOff size={22} aria-hidden="true" />
      <span>Video could not play. Check your connection, access and video format.</span>
      <button type="button" onClick={() => { setFailure(null); setAttempt(n => n + 1); }}>Retry video</button>
    </div>}
  </>;
}
