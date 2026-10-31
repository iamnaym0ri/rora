import { useState } from 'react';
import { useProtectedMedia } from "../../platform/useProtectedMedia.js";
import { DEFAULT_PFP_URL } from "../../main/utils/profileDefaults.js";
import { isProfilePictureMedia } from "../../utils/avatarMedia.js";

const UNAVAILABLE_SRC = "/media-unavailable.svg";

/**
 * A drop-in `<img>` for server-minted media.
 *
 * On the web it renders exactly the `<img>` it replaces: same `src`, same
 * classes, no wrapper, so no existing layout moves. In the bundled app it
 * carries the protected bytes through the credentialed fetch → blob path the
 * WebView will actually accept, fades in when they arrive, releases them when
 * it unmounts or the account changes, and swaps in the same "unavailable"
 * picture the web fallback uses when the server refuses.
 *
 * `aspectRatio` (a number, or `"w / h"`) reserves the box before the bytes
 * arrive so a list does not jump as each picture decodes. Pass it wherever the
 * payload knows the intrinsic size; leave it off where the CSS already fixes
 * the box (avatars, thumbnails).
 */
export default function ProtectedImage({
  src,
  alt = "",
  className = "",
  style,
  aspectRatio,
  width,
  height,
  onLoad,
  onError,
  loadingOnError = false,
  ...rest
}) {
  const media = useProtectedMedia(src, { kind: "image" });
  const [failedSource, setFailedSource] = useState(null);
  const ratio = aspectRatio
    || (Number(width) > 0 && Number(height) > 0 ? `${Number(width)} / ${Number(height)}` : undefined);
  const resolvedStyle = ratio ? { aspectRatio: ratio, ...(style || {}) } : style;
  const failed = media.state === "error" || media.state === "unsupported" || failedSource === src;
  const stillLoading = loadingOnError && failed
    && (loadingOnError !== 'not-found' || !media.status || media.status === 404);
  // A profile picture the server cannot serve is the default avatar, not the
  // generic "unavailable" picture.
  const fallbackSrc = failed && isProfilePictureMedia(src, { className }) ? DEFAULT_PFP_URL : UNAVAILABLE_SRC;

  return (
    <img
      {...rest}
      src={stillLoading ? undefined : failed ? fallbackSrc : (media.url || undefined)}
      alt={stillLoading ? '' : alt}
      aria-label={stillLoading ? alt : rest['aria-label']}
      className={`${className ? `${className} ` : ""}rora-media-inline`.trim()}
      style={stillLoading ? { width: 210, height: 128, maxWidth: '100%', ...resolvedStyle } : resolvedStyle}
      width={width}
      height={height}
      data-media-state={stillLoading ? 'loading' : media.state}
      data-media-gated={media.gated ? "true" : undefined}
      onLoad={onLoad}
      onError={event => { if (loadingOnError) setFailedSource(src); onError?.(event); }}
    />
  );
}
