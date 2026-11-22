import StarBurst from "../../../components/engagement/StarBurst.jsx";
import { useDoubleTapAction } from "../../../utils/useDoubleTapAction.js";
import { SHOWCASE_DOUBLE_TAP_MS } from "./showcaseWorkStar.js";
import useShowcaseWorkStar from "./useShowcaseWorkStar.js";
import "./showcaseWorkTap.css";

/**
 * One work on the wall or in a reel, as a button: a double tap stars it (never un-stars), a single tap opens it after
 * the double-tap window. A keyboard press opens at once. Everything else (class, style, label, data attributes,
 * children) is the caller's, as on the button it replaces.
 */
export default function ShowcaseWorkTap({ work, isPublic = false, onOpen, className = "", burstSize = 72, children, ...rest }) {
  const star = useShowcaseWorkStar(work, { enabled: !isPublic });
  const open = () => onOpen?.(work);
  const tap = useDoubleTapAction({
    enabled: star.active,
    maxDelay: SHOWCASE_DOUBLE_TAP_MS,
    onSingleTap: open,
    onDoubleTap: star.doubleTap,
  });
  return (
    <button
      type="button"
      {...rest}
      className={`${className} sw-star-tap`.trim()}
      data-star-tap={star.active ? "true" : undefined}
      onClick={(event) => (event.detail === 0 ? open() : tap.onClick(event))}
      onDoubleClick={tap.onDoubleClick}
      onTouchStart={tap.onTouchStart}
      onTouchMove={tap.onTouchMove}
      onTouchEnd={tap.onTouchEnd}
      onTouchCancel={tap.onTouchCancel}
    >
      {children}
      <StarBurst burst={star.burst} size={burstSize} />
    </button>
  );
}
