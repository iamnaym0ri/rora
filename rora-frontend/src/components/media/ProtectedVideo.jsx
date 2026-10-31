import { useEffect, useRef, useState } from "react";
import { VideoOff } from "lucide-react";
import { useProtectedMedia } from "../../platform/useProtectedMedia.js";
import { createStreamingMediaController } from "../../platform/mediaLifecycle.js";
import { nativeSessionBoundary } from "../../platform/sessionBoundary.js";

/** Native protected media streams through the same cookie-bearing WebView. */
export default function ProtectedVideo({ src, poster, ref: suppliedRef, className = "", style, aspectRatio, width, height, children, onError, onLoadedData, loadingOnError = false, ...rest }) {
  const media = useProtectedMedia(src, { kind: "video" });
  const posterMedia = useProtectedMedia(poster);
  const element = useRef(null);
  const [failure, setFailure] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const failed = failure === media.url;
  const ratio = aspectRatio || (Number(width) > 0 && Number(height) > 0 ? `${Number(width)} / ${Number(height)}` : undefined);
  useEffect(() => {
    if (!media.streaming || !element.current) return undefined;
    return createStreamingMediaController(element.current, { source: media.url, boundary: nativeSessionBoundary });
  }, [media.streaming, media.url, attempt]);
  return <>
    <video {...rest} poster={posterMedia.url || undefined}
      ref={node => { element.current = node; if (typeof suppliedRef === "function") suppliedRef(node); else if (suppliedRef) suppliedRef.current = node; }}
      crossOrigin={media.streaming ? "use-credentials" : rest.crossOrigin}
      src={media.streaming ? undefined : media.url || undefined}
      className={className || undefined}
      style={ratio ? { aspectRatio: ratio, ...(style || {}) } : style}
      width={width} height={height} data-media-state={failed ? loadingOnError ? 'loading' : "error" : "ready"}
      onError={event => { if (loadingOnError || media.streaming && element.current?.getAttribute('src')) setFailure(media.url); onError?.(event); }}
      onLoadedData={event => { setFailure(null); onLoadedData?.(event); }}
    >{children}</video>
    {failed && !loadingOnError && <div className="rora-media-state" role="status"><VideoOff size={22} aria-hidden="true" />
      <span>Video could not play. Check your connection, access and video format.</span>
      <button type="button" onClick={() => { setFailure(null); setAttempt(n => n + 1); }}>Retry video</button>
    </div>}
  </>;
}
