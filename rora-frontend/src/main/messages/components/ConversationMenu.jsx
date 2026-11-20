import useDismissLayer from "../../../platform/useDismissLayer.js";
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { readLayoutViewport, toLayoutRect } from "../../../displayScale/displayScale.js";
import { Ban, Bell, BellOff, EllipsisVertical, Flag, Info, LogOut, MessageSquareOff, Users } from "lucide-react";
import { MobileBottomSheet } from "../../mobile/MobileOverlayPrimitives.jsx";

/**
 * The conversation-level menu in the chat header, immediately left of the
 * call buttons.
 *
 * It shows different things for a DM and a group because the two have
 * genuinely different exits: a DM is CLOSED (one-sided, reversible, and it
 * takes the whole thread with it once both sides close), while a group is
 * LEFT (the seat is surrendered and, for an owner, succession has to be
 * settled). Collapsing them into one "remove this conversation" verb would
 * hide the fact that one of them can hand a group to somebody else.
 *
 * Release 2.2.19n (N19): both also offer Mute, or Unmute with when it ends ("Muted until …" in `mutedDetail`), so a
 * mute set on the phone can be lifted here too. The phone has its own ⋮ (ConversationActions.jsx).
 */
export default function ConversationMenu({
  kind = "dm",
  displayName = "this person",
  onCloseDm,
  onOpenGroup,
  onLeaveGroup,
  onBlock,
  onReport,
  mutedDetail = "",
  onMute,
  onUnmute,
  disabled = false,
}) {
  const triggerRef = useRef(null);
  const popoverRef = useRef(null);
  const menuId = useId();
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState({ top: 0, left: 0 });

  const positionMenu = useCallback(() => {
    // Measured in viewport pixels, written as fixed offsets in layout pixels:
    // convert once so the placement survives large-display root zoom.
    const rect = toLayoutRect(triggerRef.current?.getBoundingClientRect());
    if (!rect) return;
    const viewport = readLayoutViewport();
    const width = 280;
    const height = popoverRef.current?.offsetHeight || 150;
    const below = rect.bottom + 7;
    const top = below + height <= viewport.height - 12
      ? below
      : Math.max(12, rect.top - height - 7);
    setPosition({
      top,
      left: Math.max(12, Math.min(rect.right - width, viewport.width - width - 12)),
    });
  }, []);

  useEffect(() => {
    const closeFromOutside = (event) => {
      if (!open) return;
      if (triggerRef.current?.contains(event.target) || popoverRef.current?.contains(event.target)) return;
      setOpen(false);
    };
    const closeFromEscape = (event) => {
      if (event.key === "Escape") setOpen(false);
    };
    const closeFromViewportMove = () => setOpen(false);
    window.addEventListener("pointerdown", closeFromOutside);
    window.addEventListener("keydown", closeFromEscape);
    window.addEventListener("resize", closeFromViewportMove);
    window.addEventListener("scroll", closeFromViewportMove, true);
    return () => {
      window.removeEventListener("pointerdown", closeFromOutside);
      window.removeEventListener("keydown", closeFromEscape);
      window.removeEventListener("resize", closeFromViewportMove);
      window.removeEventListener("scroll", closeFromViewportMove, true);
    };
  }, [open]);

  useLayoutEffect(() => {
    if (open) positionMenu();
  }, [open, positionMenu]);

  const runAndClose = (handler) => {
    setOpen(false);
    handler?.();
  };

  const isGroup = kind === "group";
  const shortName = String(displayName || "").trim() || "this person";
  const muteItem = !onMute && !onUnmute ? null : mutedDetail ? (
    <button type="button" role="menuitem" title={mutedDetail} onClick={() => runAndClose(onUnmute)}>
      <Bell size={14} aria-hidden="true" /> Unmute
    </button>
  ) : (
    <button type="button" role="menuitem" onClick={() => runAndClose(onMute)}>
      <BellOff size={14} aria-hidden="true" /> Mute
    </button>
  );

  const popover = open ? (
    <div
      ref={popoverRef}
      className="main-conversation-menu-popover"
      id={menuId}
      role="menu"
      style={{ top: position.top, left: position.left }}
    >
      {isGroup ? (
        <>
          <button type="button" role="menuitem" onClick={() => runAndClose(onOpenGroup)}>
            <Users size={14} aria-hidden="true" /> Group details
          </button>
          {muteItem}
          <button type="button" role="menuitem" className="is-danger" disabled={disabled} onClick={() => runAndClose(onLeaveGroup)}>
            <LogOut size={14} aria-hidden="true" /> Leave group
          </button>
        </>
      ) : (
        <>
          <button type="button" role="menuitem" disabled={disabled} onClick={() => runAndClose(onCloseDm)}>
            <MessageSquareOff size={14} aria-hidden="true" /> Close DM with {shortName}
          </button>
          <button type="button" role="menuitem" onClick={() => runAndClose(onBlock)}>
            <Ban size={14} aria-hidden="true" /> Block {shortName}
          </button>
          {muteItem}
          <button type="button" role="menuitem" className="is-danger" onClick={() => runAndClose(onReport)}>
            <Flag size={14} aria-hidden="true" /> Report this user
          </button>
        </>
      )}
    </div>
  ) : null;

  return (
    <div className={`main-conversation-menu${open ? " is-open" : ""}`}>
      <button
        ref={triggerRef}
        type="button"
        className="main-vc-icon-btn main-conversation-menu-trigger"
        aria-label="Conversation options"
        aria-haspopup="menu"
        aria-controls={menuId}
        aria-expanded={open}
        title="Conversation options"
        onClick={() => setOpen((value) => !value)}
      >
        <EllipsisVertical size={16} aria-hidden="true" />
      </button>
      {popover && typeof document !== "undefined" ? createPortal(popover, document.body) : null}
    </div>
  );
}

/** The confirmation a close has to pass. Closing is reversible; erasure is not. */
export function CloseDmConfirm({ displayName, busy, onCancel, onConfirm, open = true, mobileMode = false }) {
  // Hardware back cancels; it never confirms, and it waits while a close is
  // already in flight. The phone sheet registers itself.
  useDismissLayer(Boolean(open) && !mobileMode, () => { if (!busy) onCancel?.(); });
  const shortName = String(displayName || "this person").trim();
  if (!open && !mobileMode) return null;

  const card = (
      <div className="rora-mod-card main-close-dm-card" onMouseDown={(event) => event.stopPropagation()}>
        <header className="rora-mod-head">
          <div className="rora-mod-head-copy">
            <h3>Close this DM?</h3>
            <p>{shortName}</p>
          </div>
        </header>
        <div className="rora-mod-body">
          <ul className="rora-mod-consequences">
            <li><Info size={13} aria-hidden="true" /><span>It leaves your message list. {shortName} keeps the conversation and isn't told.</span></li>
            <li><Info size={13} aria-hidden="true" /><span>If {shortName} messages you again, it comes back with the full history.</span></li>
            <li><Info size={13} aria-hidden="true" /><span>You can reopen it any time from their profile — "Talk To {shortName}".</span></li>
            <li><Info size={13} aria-hidden="true" /><span>If {shortName} closes it too, the whole conversation is permanently deleted for both of you.</span></li>
          </ul>
        </div>
        <footer className="rora-mod-foot">
          <button type="button" className="rora-mod-btn" onClick={onCancel} disabled={busy}>Keep it</button>
          <button type="button" className="rora-mod-btn is-primary is-danger" onClick={onConfirm} disabled={busy}>
            {busy ? "Closing…" : "Close DM"}
          </button>
        </footer>
      </div>
  );

  if (mobileMode) {
    return (
      <MobileBottomSheet
        open={open}
        className="main-messages-action-sheet main-close-dm-sheet"
        title="Close this DM?"
        kicker="Conversation"
        onClose={onCancel}
        labelledBy="main-close-dm-mobile-sheet-title"
      >
        {card}
      </MobileBottomSheet>
    );
  }

  return (
    <div className="rora-mod-overlay" role="dialog" aria-modal="true" aria-label="Close conversation" onMouseDown={busy ? undefined : onCancel}>
      {card}
    </div>
  );
}
