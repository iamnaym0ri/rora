import { useCallback, useEffect, useRef, useState } from "react";
import { Reply } from "lucide-react";
import ThreadMessageActions from "./ThreadMessageActions.jsx";
import useMessageGestures from "./useMessageGestures.js";
import { innerControlTarget } from "./innerControl.js";
import { prefersReducedMotion } from "../../platform/motionPreference.js";

// Refinement list 01 (owner, 21 Nov 2026): while a hold builds, the row eases to 97% and brightens a little; as the
// menu opens it settles back. Reduced motion keeps the brighten only. Inline, because a surface's own row rules
// (Rora's phone DM rows) set the row's transition at a weight a shared stylesheet should not outbid. Lifted above
// its neighbours while it moves, so the opening menu is never painted under the next row.
const HOLD_EASE = "cubic-bezier(.2, .7, .2, 1)";
export function holdRowStyle(hold, reducedMotion) {
  if (hold === "press") {
    return {
      ...(reducedMotion ? {} : { transform: "scale(.97)" }),
      filter: "brightness(1.15)",
      transition: `transform .3s ${HOLD_EASE}, filter .3s ease, background-color .16s ease`,
      zIndex: 30,
    };
  }
  if (hold === "settle") {
    return { transition: `transform .2s ${HOLD_EASE}, filter .2s ease, background-color .16s ease`, zIndex: 30 };
  }
  return null;
}

const EDIT_FIELD_SELECTOR = "input, textarea, select, [contenteditable]:not([contenteditable='false'])";

/**
 * Whether this device can point at something without touching it.
 *
 * Two independent questions, and the answer to both can be yes on a laptop
 * with a touchscreen: hover reveals the trigger there AND a tap selects.
 */
function readPointerCapabilities() {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return { touch: false, hover: true };
  }
  return {
    touch: window.matchMedia("(any-pointer: coarse)").matches,
    hover: window.matchMedia("(hover: hover) and (pointer: fine)").matches,
  };
}

/**
 * One row at a time owns the selection.
 *
 * Rows that manage their own selection (every surface that does not pass
 * `onSelectedChange`) would otherwise each keep their own `true`, and tapping
 * down a conversation would leave a trail of selected rows behind.
 */
let releaseActiveRow = null;

function claimRowSelection(release) {
  if (releaseActiveRow && releaseActiveRow !== release) releaseActiveRow(false);
  releaseActiveRow = release;
}

function dropRowSelection(release) {
  if (releaseActiveRow === release) releaseActiveRow = null;
}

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
  // Omitted means "decide from the device": any touch-capable pointer gets
  // tap-to-select, which is how a tablet reaches a control it can never hover.
  selectable,
  selected,
  onSelectedChange,
  rowRef,
  // Extra DOM attributes for the row element — `title`, `data-*`. Passed as
  // one object rather than spread from the rest, so a typo'd action prop lands
  // as an unknown React warning instead of silently becoming a DOM attribute.
  // Not `role="button"`: a row that is a button wraps the controls inside it,
  // swallows their keys, and turns off the row's own touch gestures
  // (useMessageGestures leaves anything inside a [role=button] alone). Give
  // the row's action a control of its own instead (chatBlock's avatar).
  rowAttrs,
  // "left" in Rora's phone DMs, where a swipe right is back (useMessageGestures).
  replySwipe = "right",
  ...actionProps
}) {
  const rowElementRef = useRef(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [pointer, setPointer] = useState(readPointerCapabilities);
  const [selfSelected, setSelfSelected] = useState(false);
  const controlled = typeof onSelectedChange === "function";
  // A surface can force selection on (Rora Main does it for its phone layout,
  // which tests drive by viewport alone); a touch-capable pointer turns it on
  // everywhere else, which is what gives tablets a way in.
  const selectionEnabled = !!selectable || pointer.touch;
  // ...but a TAP only selects where the surface has not already claimed the
  // row's click. The Verse chat rooms open the sender's profile from the whole
  // row; stealing that tap to reveal an ellipsis would trade a primary action
  // for a secondary one. Those rows still reach the menu by long press, which
  // selects the row on the way.
  const tapSelects = selectionEnabled && typeof onRowClick !== "function";
  const isSelected = controlled ? !!selected : selfSelected;

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return undefined;
    const queries = ["(any-pointer: coarse)", "(hover: hover) and (pointer: fine)"]
      .map((query) => window.matchMedia(query));
    const sync = () => setPointer(readPointerCapabilities());
    for (const query of queries) query.addEventListener?.("change", sync);
    return () => { for (const query of queries) query.removeEventListener?.("change", sync); };
  }, []);

  const applySelected = useCallback((next) => {
    if (controlled) {
      onSelectedChange(next);
      return;
    }
    setSelfSelected(next);
  }, [controlled, onSelectedChange]);

  // Self-managed selection releases when another row claims it, and when a tap
  // lands anywhere outside this row.
  useEffect(() => {
    if (controlled || !selfSelected) return undefined;
    const release = (next) => setSelfSelected(!!next);
    claimRowSelection(release);
    const closeFromOutside = (event) => {
      const row = event.target instanceof Element ? event.target.closest(".rora-msg-swipe") : null;
      if (row && row.contains(event.target) && rowElementRef.current === row) return;
      setSelfSelected(false);
    };
    window.addEventListener("pointerdown", closeFromOutside);
    return () => {
      window.removeEventListener("pointerdown", closeFromOutside);
      dropRowSelection(release);
    };
  }, [controlled, selfSelected]);

  const openMenu = useCallback(() => {
    if (selectionEnabled) applySelected(true);
    setMenuOpen(true);
  }, [applySelected, selectionEnabled]);

  useEffect(() => {
    if (!isSelected) setMenuOpen(false);
  }, [isSelected]);

  const canSwipeReply = !!actionProps.canReply && typeof actionProps.onReply === "function";
  const { handlers, offset, armed, consumeSyntheticClick, consumeCardClick, hold, touchRecently } = useMessageGestures({
    enabled: touchEnabled && showActions,
    canReply: canSwipeReply,
    onReply: actionProps.onReply,
    onLongPress: showActions ? openMenu : undefined,
    onTap: tapSelects ? () => applySelected(!isSelected) : undefined,
    direction: replySwipe,
  });
  const shift = replySwipe === "left" ? -offset : offset;

  const handleRowClick = (event) => {
    const interactive = event.target instanceof Element
      ? event.target.closest("button, a, input, textarea, select, summary, details, [role='button']")
      : null;
    // Suppression belongs only to the delayed click produced by the row tap.
    // Let real controls through even if they are tapped inside that short
    // suppression window; otherwise the newly revealed ellipsis is inert.
    if (!interactive && consumeSyntheticClick()) {
      event.preventDefault();
      return;
    }
    // The row's own action (a Verse chat row opens the sender's profile) is
    // for the row, never for a control inside it: the actions, Reply, a link,
    // a mention, the edit field.
    if (!innerControlTarget(event.target, event.currentTarget)) onRowClick?.(event);
    if (!tapSelects || event.defaultPrevented) return;
    if (!interactive) applySelected(!isSelected);
  };

  // A swipe or hold that started on a shared-post card is the row's: the card's own click (open the post) is
  // swallowed before it runs.
  const handleRowClickCapture = (event) => {
    if (!consumeCardClick()) return;
    event.preventDefault();
    event.stopPropagation();
  };

  // A touch hold never opens the OS menu over a message (Android's long-press contextmenu, a link's or picture's);
  // the hold is Rora's menu. An edit field keeps its own, and a mouse's right click is untouched.
  const handleContextMenu = (event) => {
    if (!touchEnabled || !touchRecently()) return;
    if (event.target instanceof Element && event.target.closest(EDIT_FIELD_SELECTOR)) return;
    event.preventDefault();
  };

  const holdStyle = holdRowStyle(hold, hold ? prefersReducedMotion() : false);
  const rowStyle = offset > 0
    ? { ...(style || {}), transform: `translate3d(${shift}px, 0, 0)` }
    : holdStyle ? { ...(style || {}), ...holdStyle } : style;

  const attachRow = (node) => {
    rowElementRef.current = node;
    if (typeof rowRef === "function") rowRef(node);
    else if (rowRef && typeof rowRef === "object") rowRef.current = node;
  };

  return (
    <Tag
      ref={attachRow}
      {...(rowAttrs || {})}
      {...handlers}
      onClick={handleRowClick}
      onClickCapture={handleRowClickCapture}
      onContextMenu={handleContextMenu}
      // No `aria-selected`: it is only valid on options, rows, grid cells and
      // tabs, and an article, div or li is none of those. Selection here only
      // reveals the actions, which assistive technology reaches directly.
      className={`rora-msg-swipe${className ? ` ${className}` : ""}${selectionEnabled && isSelected ? " is-selected" : ""}`}
      data-offset={offset > 0 ? "true" : undefined}
      data-hold={hold || undefined}
      style={rowStyle}
    >
      {canSwipeReply ? (
        <span
          className="rora-msg-swipe-hint"
          data-armed={armed ? "true" : "false"}
          data-side={replySwipe === "left" ? "right" : undefined}
          style={{ opacity: offset > 6 ? 1 : 0 }}
          aria-hidden="true"
        >
          <Reply size={15} />
        </span>
      ) : null}

      {children}

      {/* After the message, so a screen reader reads the message before its
          actions and Tab reaches them in the same order. The actions are
          absolutely positioned (threadActions.css), so where they sit in the
          DOM does not move them on screen. */}
      {showActions ? (
        <ThreadMessageActions {...actionProps} open={menuOpen} onOpenChange={setMenuOpen} />
      ) : null}
    </Tag>
  );
}
