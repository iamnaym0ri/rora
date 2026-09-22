import { VideoOff } from "lucide-react";
import { useProtectedMedia } from "../../platform/useProtectedMedia.js";

/**
 * A drop-in `<video>` for server-minted media.
 *
 * On the web it is the `<video>` it replaces. In the bundled app a protected
 * video cannot be carried as a blob (no Range, no streaming — see
 * `platform/nativeMedia.js`), and an element that would silently never play
 * is the one thing this must not render. Until the streaming path lands
 * (Phase 4), it says so in plain words and keeps the box the video would have
 * taken, so the post around it does not collapse.
 *
 * Every `<video>` attribute passes straight through.
 */
export default function ProtectedVideo({ src, className = "", style, aspectRatio, width, height, children, ...rest }) {
  const media = useProtectedMedia(src, { kind: "video" });
  const ratio = aspectRatio
    || (Number(width) > 0 && Number(height) > 0 ? `${Number(width)} / ${Number(height)}` : undefined);
  const resolvedStyle = ratio ? { aspectRatio: ratio, ...(style || {}) } : style;

  if (media.state === "unsupported" || media.state === "error") {
    return (
      <div
        className={`${className ? `${className} ` : ""}rora-media rora-media-video-unavailable`.trim()}
        style={resolvedStyle}
        role="status"
        data-media-state={media.state}
        data-media-gated="true"
      >
        <div className="rora-media-state">
          <VideoOff size={22} aria-hidden="true" />
          <span>Video isn’t available in the app yet. It still plays on the web.</span>
        </div>
      </div>
    );
  }

  return (
    <video
      {...rest}
      src={media.url || undefined}
      className={className || undefined}
      style={resolvedStyle}
      width={width}
      height={height}
      data-media-state={media.state}
    >
      {children}
    </video>
  );
}
