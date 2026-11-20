import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  ArrowUpRight, Ban, Bell, BellOff, Clock3, EllipsisVertical, Flag, LoaderCircle, MessageCircleX, UserCheck, Users,
} from "lucide-react";
import useDismissLayer from "../../../platform/useDismissLayer.js";
import { readLayoutViewport, toLayoutRect } from "../../../displayScale/displayScale.js";
import CenteredActionDialog, { ActionDialogPoints } from "../../components/CenteredActionDialog.jsx";
import { closeDmPoints, MUTE_OPTIONS, MUTED_FOREVER } from "../lib/conversationActions.js";
import "./conversationActions.css";

const MENU_ICONS = {
  "close-dm": MessageCircleX,
  block: Ban,
  unblock: UserCheck,
  mute: BellOff,
  unmute: Bell,
  report: Flag,
  "group-details": Users,
  "enter-verse": ArrowUpRight,
};

const GAP_PX = 8;
const EDGE_PX = 8;

/**
 * Release 2.2.19n (owner, 20 Nov: N16): the conversation's ⋮, at the far right of a phone's chat header. It opens a
 * small menu beside itself (Close DM, Block, Mute, Report for a DM; lib/conversationActions.js builds the items),
 * never the half sheet it replaced.
 *
 * The menu stays put while the chat moves under it (an arriving message scrolls the list) and follows its button when
 * the viewport changes (the keyboard, a rotation). A tap anywhere else closes it without reaching what is underneath,
 * as do Escape and Android Back; focus goes back to the ⋮. Choosing an item closes it first, then the item opens its
 * own centred dialog, which returns focus to the ⋮ in turn.
 */
export function ConversationOptionsMenu({ items = [], onSelect, label = "Conversation options", triggerClassName = "" }) {
  const triggerRef = useRef(null);
  const popoverRef = useRef(null);
  const menuId = useId();
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState(null);

  const close = useCallback(() => {
    setOpen(false);
    triggerRef.current?.focus({ preventScroll: true });
  }, []);
  useDismissLayer(open, close);

  const place = useCallback(() => {
    // Measured in viewport pixels, written in layout pixels (large-display root zoom), as the desktop menu does.
    const trigger = toLayoutRect(triggerRef.current?.getBoundingClientRect());
    if (!trigger) return;
    const viewport = readLayoutViewport();
    const height = popoverRef.current?.offsetHeight || 0;
    const below = trigger.bottom + GAP_PX;
    const top = below + height <= viewport.height - EDGE_PX ? below : Math.max(EDGE_PX, trigger.top - GAP_PX - height);
    setPosition({ top: Math.round(top), right: Math.round(Math.max(EDGE_PX, viewport.width - trigger.right)) });
  }, []);

  useLayoutEffect(() => {
    if (open) place();
  }, [open, place]);

  useEffect(() => {
    if (!open) return undefined;
    const viewport = window.visualViewport;
    window.addEventListener("resize", place);
    viewport?.addEventListener("resize", place);
    // The menu pattern: focus moves to the first item, so a keyboard or a screen reader starts inside the menu.
    const frame = window.requestAnimationFrame(() => {
      popoverRef.current?.querySelector('[role="menuitem"]:not(:disabled)')?.focus({ preventScroll: true });
    });
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("resize", place);
      viewport?.removeEventListener("resize", place);
    };
  }, [open, place]);

  const choose = (item) => {
    if (item.disabled) return;
    setOpen(false);
    // The dialog the item opens returns focus to what had it when it opened: the ⋮.
    triggerRef.current?.focus({ preventScroll: true });
    onSelect?.(item.key, item);
  };

  const onMenuKeyDown = (event) => {
    const nodes = [...(popoverRef.current?.querySelectorAll('[role="menuitem"]:not(:disabled)') || [])];
    const index = nodes.indexOf(document.activeElement);
    const move = (next) => {
      event.preventDefault();
      nodes[(next + nodes.length) % nodes.length]?.focus({ preventScroll: true });
    };
    if (event.key === "Escape" || event.key === "Tab") {
      event.preventDefault();
      event.stopPropagation();
      close();
    } else if (event.key === "ArrowDown") move(index + 1);
    else if (event.key === "ArrowUp") move(index < 0 ? -1 : index - 1);
    else if (event.key === "Home") move(0);
    else if (event.key === "End") move(-1);
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className={`main-chat-menu-trigger${triggerClassName ? ` ${triggerClassName}` : ""}${open ? " is-open" : ""}`}
        aria-label={label}
        title={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => setOpen((value) => !value)}
      >
        <EllipsisVertical size={18} strokeWidth={2.2} aria-hidden="true" />
      </button>
      {open && typeof document !== "undefined" ? createPortal(
        <div className="main-chat-menu-layer" role="presentation" onClick={close}>
          <div
            ref={popoverRef}
            id={menuId}
            className="main-chat-menu"
            role="menu"
            aria-label={label}
            style={position ? { top: position.top, right: position.right } : { visibility: "hidden" }}
            onClick={(event) => event.stopPropagation()}
            onKeyDown={onMenuKeyDown}
          >
            {items.map((item) => {
              const Icon = MENU_ICONS[item.key] || EllipsisVertical;
              return (
                <button
                  key={item.key}
                  type="button"
                  role="menuitem"
                  className={`main-chat-menu-item${item.tone === "danger" ? " is-danger" : ""}`}
                  data-menu-item={item.key}
                  disabled={item.disabled}
                  onClick={() => choose(item)}
                >
                  <Icon size={18} strokeWidth={2} aria-hidden="true" />
                  <span className="main-chat-menu-copy">
                    <span className="main-chat-menu-label">{item.label}</span>
                    {item.detail ? <small className="main-chat-menu-detail">{item.detail}</small> : null}
                  </span>
                </button>
              );
            })}
          </div>
        </div>,
        document.body,
      ) : null}
    </>
  );
}

/** N17: "Close DMs With" / "@username", what closing does, and the Close DM button. */
export function CloseDmDialog({ open, who, busy = false, onClose, onConfirm }) {
  return (
    <CenteredActionDialog
      open={open}
      onClose={onClose}
      busy={busy}
      title="Close DMs With"
      handle={who}
      role="alertdialog"
      className="main-close-dm-dialog"
      footer={(
        <button type="button" className="rora-action-dialog-primary is-danger" onClick={onConfirm} disabled={busy}>
          {busy ? "Closing…" : "Close DM"}
        </button>
      )}
    >
      <ActionDialogPoints points={closeDmPoints(who)} label="What happens" />
    </CenteredActionDialog>
  );
}

/** N19: how long to mute, five lengths and "Until I unmute"; one tap mutes for that long. */
export function MuteDialog({ open, who, group = false, busyDuration = null, onClose, onMute }) {
  const busy = Boolean(busyDuration);
  return (
    <CenteredActionDialog
      open={open}
      onClose={onClose}
      busy={busy}
      title="Mute"
      handle={who}
      className="main-mute-dialog"
      lede={group
        ? "You won't be alerted to new messages in this group. No one is told."
        : "You won't be alerted to their new messages. They aren't told."}
    >
      <p className="rora-action-dialog-section" aria-hidden="true">How long?</p>
      <div className="rora-action-dialog-options" role="group" aria-label={`Mute ${who} for`}>
        {MUTE_OPTIONS.map((option) => {
          const working = busyDuration === option.duration;
          const Icon = option.duration === MUTED_FOREVER ? BellOff : Clock3;
          return (
            <button
              key={option.duration}
              type="button"
              className={`rora-action-dialog-option${working ? " is-busy" : ""}`}
              data-mute-duration={option.duration}
              aria-label={option.duration === MUTED_FOREVER ? `Mute ${who} until you unmute` : `Mute ${who} for ${option.label}`}
              disabled={busy}
              onClick={() => onMute?.(option.duration)}
            >
              <Icon size={18} strokeWidth={2} aria-hidden="true" />
              <span>{option.label}</span>
              {working ? <LoaderCircle size={17} className="rora-action-dialog-spinner" aria-hidden="true" /> : null}
            </button>
          );
        })}
      </div>
    </CenteredActionDialog>
  );
}
