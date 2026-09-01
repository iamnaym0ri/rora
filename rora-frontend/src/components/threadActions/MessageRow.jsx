import { useCallback, useState } from "react";
import { Reply } from "lucide-react";
import ThreadMessageActions from "./ThreadMessageActions.jsx";
import useMessageGestures from "./useMessageGestures.js";

/**
 * A message row with its actions and touch gestures already attached.
 *
 * A component rather than a hook because every surface renders its rows inside
 * a `.map()`, and a hook cannot be called in a loop. Each row is its own
 * component instance, which is also what gives each one its own menu-open
 * state — a single shared one would open every row's menu at once.
 *
 * The element is caller-chosen (`as`), because the six surfaces disagree:
 * Rora Main uses `<article>`, the Verse chat rooms a `<div>`, the phone
 * runtime a `<li>`. Only the behaviour is shared, never the markup.
 */
export default function MessageRow({
  as: Tag = "div",
  className = "",
  style,
  children,
  touchEnabled = true,
  showActions = true,
  onRowClick,
  rowRef,
  // Extra DOM attributes for the row element — `role`, `tabIndex`, `title`,
  // `onKeyDown`. Passed as one object rather than spread from the rest, so a
  // typo'd action prop lands as an unknown React warning instead of silently
  // becoming a DOM attribute.
  rowAttrs,
  ...actionProps
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const openMenu = useCallback(() => setMenuOpen(true), []);

  const canSwipeReply = !!actionProps.canReply && typeof actionProps.onReply === "function";
  const { handlers, offset, armed } = useMessageGestures({
    enabled: touchEnabled && showActions,
    canReply: canSwipeReply,
    onReply: actionProps.onReply,
    onLongPress: showActions ? openMenu : undefined,
  });

  return (
    <Tag
      ref={rowRef}
      {...(rowAttrs || {})}
      {...handlers}
      onClick={onRowClick}
      className={`rora-msg-swipe${className ? ` ${className}` : ""}`}
      data-offset={offset > 0 ? "true" : undefined}
      style={offset > 0 ? { ...(style || {}), transform: `translate3d(${offset}px, 0, 0)` } : style}
    >
      {canSwipeReply ? (
        <span
          className="rora-msg-swipe-hint"
          data-armed={armed ? "true" : "false"}
          style={{ opacity: offset > 6 ? 1 : 0 }}
          aria-hidden="true"
        >
          <Reply size={15} />
        </span>
      ) : null}

      {showActions ? (
        <ThreadMessageActions {...actionProps} open={menuOpen} onOpenChange={setMenuOpen} />
      ) : null}

      {children}
    </Tag>
  );
}
