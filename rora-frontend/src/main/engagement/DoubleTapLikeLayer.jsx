import { useRef } from 'react';
import { useDoubleTapAction } from '../../utils/useDoubleTapAction.js';

// Release 2.2.19n (owner, 20 Nov: N22, "allow liking by double tapping on a verse post in profile section, same with
// uliking, make it clean and updates dynamically"): a layer over a picture where a double tap likes, and on a liked
// post unlikes, at once. The caller's store moves the heart and the count and puts them back if the server refuses.
// A single tap does nothing. `touch-action: manipulation` (its CSS) keeps iOS's double-tap zoom off the picture.
export default function DoubleTapLikeLayer({ liked = false, enabled = true, onToggle, className = '' }) {
  const likedRef = useRef(liked);
  likedRef.current = liked;
  const tap = useDoubleTapAction({
    enabled,
    maxDelay: 240,
    onDoubleTap: () => onToggle?.(!likedRef.current),
  });
  return (
    <span
      className={`main-double-tap-like-layer${className ? ` ${className}` : ''}`}
      aria-hidden="true"
      onDoubleClick={tap.onDoubleClick}
      onTouchStart={tap.onTouchStart}
      onTouchMove={tap.onTouchMove}
      onTouchEnd={tap.onTouchEnd}
      onTouchCancel={tap.onTouchCancel}
    />
  );
}
