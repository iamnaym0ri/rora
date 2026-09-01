import { useEffect, useId, useRef } from "react";
import { Ban, Ellipsis, Flag, Info, LogOut, MessageSquareOff, Users } from "lucide-react";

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
 */
export default function ConversationMenu({
  kind = "dm",
  displayName = "this person",
  onCloseDm,
  onOpenGroup,
  onLeaveGroup,
  onBlock,
  onReport,
  disabled = false,
}) {
  const detailsRef = useRef(null);
  const menuId = useId();

  useEffect(() => {
    const closeFromOutside = (event) => {
      const details = detailsRef.current;
      if (!details?.open || details.contains(event.target)) return;
      details.open = false;
    };
    const closeFromEscape = (event) => {
      if (event.key === "Escape" && detailsRef.current?.open) detailsRef.current.open = false;
    };
    window.addEventListener("pointerdown", closeFromOutside);
    window.addEventListener("keydown", closeFromEscape);
    return () => {
      window.removeEventListener("pointerdown", closeFromOutside);
      window.removeEventListener("keydown", closeFromEscape);
    };
  }, []);

  const runAndClose = (handler) => {
    if (detailsRef.current) detailsRef.current.open = false;
    handler?.();
  };

  const isGroup = kind === "group";
  const shortName = String(displayName || "").trim() || "this person";

  return (
    <details ref={detailsRef} className="main-conversation-menu">
      <summary
        className="main-vc-icon-btn main-conversation-menu-trigger"
        aria-label="Conversation options"
        aria-haspopup="menu"
        aria-controls={menuId}
        title="Conversation options"
      >
        <Ellipsis size={16} aria-hidden="true" />
      </summary>

      <div className="main-conversation-menu-popover" id={menuId} role="menu">
        {isGroup ? (
          <>
            <button type="button" role="menuitem" onClick={() => runAndClose(onOpenGroup)}>
              <Users size={14} aria-hidden="true" /> Group details
            </button>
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
            <button type="button" role="menuitem" className="is-danger" onClick={() => runAndClose(onReport)}>
              <Flag size={14} aria-hidden="true" /> Report this user
            </button>
          </>
        )}
      </div>
    </details>
  );
}

/** The confirmation a close has to pass. Closing is reversible; erasure is not. */
export function CloseDmConfirm({ displayName, busy, onCancel, onConfirm }) {
  const shortName = String(displayName || "this person").trim();
  return (
    <div className="rora-mod-overlay" role="dialog" aria-modal="true" aria-label="Close conversation" onMouseDown={busy ? undefined : onCancel}>
      <div className="rora-mod-card" onMouseDown={(event) => event.stopPropagation()}>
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
    </div>
  );
}
