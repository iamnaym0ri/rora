import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useProtectedMedia } from "../../../platform/useProtectedMedia.js";
import ProtectedImage from "../../../components/media/ProtectedImage.jsx";
import ProtectedVideo from "../../../components/media/ProtectedVideo.jsx";
import { rememberMediaSize, sizedImageStyle } from "../lib/mediaSizes.js";

// How long the local preview and the server's copy cross (list 01 item 4).
export const MEDIA_SWAP_MS = 200;

// The server's picture, fetched (protected media) and decoded before it is
// shown, so the swap never shows an empty or half-drawn frame.
function useDecodedServerImage(src) {
  const media = useProtectedMedia(src || "", { kind: "image" });
  const [decoded, setDecoded] = useState(null);
  const url = src && media.state === "ready" ? media.url : "";
  useEffect(() => {
    if (!url) return undefined;
    let live = true;
    const image = new Image();
    image.src = url;
    (typeof image.decode === "function" ? image.decode() : new Promise((resolve, reject) => { image.onload = resolve; image.onerror = reject; }))
      .then(() => {
        if (!live) return;
        rememberMediaSize(src, image.naturalWidth, image.naturalHeight);
        setDecoded({ url });
      })
      .catch(() => { if (live) setDecoded({ url, failed: true }); });
    return () => { live = false; };
  }, [url, src]);
  const mine = decoded?.url === url ? decoded : null;
  return { url: mine && !mine.failed ? url : "", failed: Boolean(src) && (media.state === "error" || media.state === "unsupported" || Boolean(mine?.failed)) };
}

/**
 * A DM picture or video (release 2.2.19q, list 01).
 *
 * With a local preview (a send from this screen, until the server's copy is
 * shown): the bubble shows the preview at once, dimmed, with a quiet progress
 * line, at the size it keeps. When the server's copy is ready it is fetched and
 * decoded behind the preview, the box is held at the size it has, and the two
 * cross in about 200 ms: no blank frame, no size change, no flash. A send that
 * stopped keeps the existing failed state (`failed`: no progress line).
 *
 * Without one (history): the ordinary protected picture or video. A server copy
 * that cannot be loaded asks its message to be read again, once
 * (`onUnavailable`).
 *
 * `size` (refinement list 02 A2, mediaSizes.js): the message's width and
 * height, or the size it had when last seen. The box is drawn at it from the
 * first frame, before any bytes arrive; every picture or video shown records
 * its size for the next time.
 */
export default function MessageMediaSwap({ kind = "image", src, preview = null, size = null, quiet = false, alt = "", sending = false, failed = false, loadingOnError = false, onUnavailable, videoLabel }) {
  const [previewSrc] = useState(preview || null);
  const [phase, setPhase] = useState(preview ? "local" : "plain");
  const [box, setBox] = useState(null);
  const [videoReady, setVideoReady] = useState(false);
  const boxRef = useRef(null);
  const reported = useRef("");
  const video = kind === "video";
  // The server's copy behind the preview: only once it is a different source.
  const serverSrc = phase !== "plain" && src && src !== previewSrc ? src : "";
  const image = useDecodedServerImage(!video ? serverSrc : "");
  const serverReady = video ? Boolean(serverSrc) && videoReady : Boolean(image.url);
  // Dimmed with the progress line only while there is something to wait for:
  // the send on its way or being checked, or the server's copy loading. A send
  // whose server copy is the very same source (a GIPHY GIF) is simply shown.
  // `quiet` (a GIPHY GIF, list 02 A8c): never dimmed; its server copy may be
  // another of GIPHY's renditions, which simply crosses in.
  const waiting = !quiet && phase === "local" && !failed && (sending || Boolean(serverSrc));

  const reportOnce = useCallback(() => {
    if (loadingOnError || !src || reported.current === src) return;
    reported.current = src;
    onUnavailable?.();
  }, [loadingOnError, src, onUnavailable]);

  // Ready behind the preview: hold the box where it is, then cross.
  useLayoutEffect(() => {
    if (phase !== "local" || !serverReady) return;
    const rect = boxRef.current?.getBoundingClientRect();
    if (rect?.width && rect?.height) setBox({ width: rect.width, height: rect.height });
    setPhase("crossing");
  }, [phase, serverReady]);
  useEffect(() => {
    if (phase !== "crossing") return undefined;
    const timer = window.setTimeout(() => setPhase("done"), MEDIA_SWAP_MS + 40);
    return () => window.clearTimeout(timer);
  }, [phase]);
  // The server's picture cannot be loaded: the ordinary picture takes over
  // (its own unavailable state), and the message is read again once.
  useEffect(() => {
    if (phase === "local" && !video && image.failed) {
      setPhase("plain");
      reportOnce();
    }
  }, [phase, video, image.failed, reportOnce]);

  // History: a server copy that fails is reported once per source.
  const plain = useProtectedMedia(phase === "plain" ? src : "", { kind });
  useEffect(() => {
    if (phase === "plain" && plain.state === "error") reportOnce();
  }, [phase, plain.state, reportOnce]);

  const rememberVideo = (event) => rememberMediaSize(src, event.currentTarget.videoWidth, event.currentTarget.videoHeight);
  const rememberImage = (event) => rememberMediaSize(src, event.currentTarget.naturalWidth, event.currentTarget.naturalHeight);
  if (phase === "plain") {
    return video
      ? <ProtectedVideo key={`${src}:${loadingOnError}`} src={src} loadingOnError={loadingOnError} onError={reportOnce} keepWhenShown
        aspectRatio={size ? `${size.width} / ${size.height}` : undefined} onLoadedMetadata={rememberVideo}
        controls playsInline preload="metadata" aria-label={videoLabel} />
      : <ProtectedImage key={`${src}:${loadingOnError}`} src={src} loadingOnError={loadingOnError} alt={alt}
        style={sizedImageStyle(size)} onLoad={rememberImage}
        referrerPolicy="no-referrer" onError={reportOnce} />;
  }

  // Held at the measured size once the server's copy is in: nothing around it
  // can squeeze or stretch the box when the preview leaves the flow.
  // Before that, a known size draws the box at once (list 02 A8b: a GIF from the
  // picker is never 0 px tall for a frame).
  const sizeStyle = box ? { width: `${box.width}px`, height: `${box.height}px`, minWidth: `${box.width}px`, flex: "none" }
    : size && !video ? { width: `${size.width}px` } : undefined;
  const localStyle = size ? { width: "100%", height: "auto", aspectRatio: `${size.width} / ${size.height}` } : undefined;
  return (
    <span ref={boxRef} className={`main-chat-media-swap is-${phase}${waiting ? " is-waiting" : ""}${video ? " is-video" : ""}${failed ? " is-failed" : ""}`}
      style={sizeStyle} data-swap-phase={phase} aria-busy={waiting ? "true" : undefined}>
      {phase !== "done" ? (video
        ? <video className="main-chat-media-swap-local" src={previewSrc} muted playsInline preload="metadata" aria-label={videoLabel} style={localStyle} />
        : <img className="main-chat-media-swap-local" src={previewSrc} alt={alt} draggable={false} style={localStyle} />) : null}
      {serverSrc ? (video
        ? <ProtectedVideo className="main-chat-media-swap-server" src={serverSrc} controls={phase === "done"} playsInline keepWhenShown
          preload="auto" aria-label={videoLabel} onLoadedData={() => setVideoReady(true)} />
        : image.url ? <img className="main-chat-media-swap-server" src={image.url} alt={alt} referrerPolicy="no-referrer" /> : null) : null}
      {waiting ? <span className="main-chat-media-swap-progress" aria-hidden="true" /> : null}
    </span>
  );
}
