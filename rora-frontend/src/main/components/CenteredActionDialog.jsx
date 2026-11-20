import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Bell, BellOff, Eye, EyeOff, History, MessageCircle, MessageCircleOff, MessagesSquare, Settings, ShieldCheck,
  Trash2, UserMinus, X,
} from "lucide-react";
import useDismissLayer from "../../platform/useDismissLayer.js";
import { exitMs } from "../../platform/motionPreference.js";
import useModalFocus from "../mobile/useModalFocus.js";
import useBodyScrollLock from "../mobile/useBodyScrollLock.js";
import "./centeredActionDialog.css";

// The icons the confirmations' lines name (lib/conversationActions.js keeps the words, this file the pictures).
const POINT_ICONS = {
  hidden: EyeOff,
  visible: Eye,
  message: MessageCircle,
  "no-message": MessageCircleOff,
  reopen: History,
  delete: Trash2,
  unfriend: UserMinus,
  "no-alerts": BellOff,
  alerts: Bell,
  private: ShieldCheck,
  chat: MessagesSquare,
  settings: Settings,
};

/** A short "what happens" list: one small icon per line, as Instagram's confirmations show them. */
export function ActionDialogPoints({ points = [], label }) {
  return (
    <ul className="rora-action-dialog-points" aria-label={label}>
      {points.map((point) => {
        const Icon = POINT_ICONS[point.icon] || MessageCircle;
        return (
          <li key={point.text}>
            <span className="rora-action-dialog-point-icon" aria-hidden="true"><Icon size={16} strokeWidth={2} /></span>
            <span className="rora-action-dialog-point-text">{point.text}</span>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * Release 2.2.19n (owner, 20 Nov: N17–N21): one small centred dialog for the conversation's actions, on phones too
 * (the app's other overlays become bottom sheets there; the owner asked for these in the centre).
 *
 * Its title is centred on two lines, the action, then who it is about ("Close DMs With" / "@username"). An X top
 * right, a tap outside, Escape and Android Back close it; none of them does while the action is in flight. It follows
 * the modal contract: focus moves in (to the X, never to the action), the app behind is inert, Tab stays inside, and
 * focus returns to the ⋮ that opened it. With reduced motion it fades instead of zooming.
 */
export default function CenteredActionDialog({
  open,
  onClose,
  busy = false,
  title,
  handle = "",
  lede = null,
  footer = null,
  className = "",
  role = "dialog",
  closeLabel = "Close",
  children,
}) {
  const [present, setPresent] = useState(open);
  useEffect(() => {
    if (open) { setPresent(true); return undefined; }
    const timer = window.setTimeout(() => setPresent(false), exitMs(160));
    return () => window.clearTimeout(timer);
  }, [open]);
  const visible = Boolean(open || present);
  const closing = visible && !open;

  const busyRef = useRef(busy);
  busyRef.current = busy;
  const requestClose = () => {
    if (busyRef.current || !open) return;
    onClose?.();
  };

  const layerRef = useRef(null);
  const cardRef = useRef(null);
  const scrimPressed = useRef(false);
  const titleId = useId();
  const ledeId = useId();
  const bodyId = useId();

  useBodyScrollLock(visible);
  useDismissLayer(visible, requestClose);
  useModalFocus({ active: visible, containerRef: cardRef, layerRef, onEscape: requestClose });

  if (!visible || typeof document === "undefined") return null;
  return createPortal(
    <div
      ref={layerRef}
      className={`rora-action-dialog-layer${closing ? " is-closing" : ""}`}
      role="presentation"
      // Only a tap that starts and ends on the dim backdrop closes it: a press inside the card that is released
      // outside (selecting a line of text) must not.
      onPointerDown={(event) => { scrimPressed.current = event.target === event.currentTarget; }}
      onClick={(event) => {
        const fromScrim = scrimPressed.current && event.target === event.currentTarget;
        scrimPressed.current = false;
        if (fromScrim) requestClose();
      }}
    >
      <section
        ref={cardRef}
        className={`rora-action-dialog${className ? ` ${className}` : ""}`}
        role={role}
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={lede ? ledeId : bodyId}
        aria-busy={busy || undefined}
        tabIndex={-1}
      >
        <button type="button" className="rora-action-dialog-close" aria-label={closeLabel} onClick={requestClose} disabled={busy || closing}>
          <X size={18} strokeWidth={2.2} aria-hidden="true" />
        </button>
        <header className="rora-action-dialog-head">
          <h2 id={titleId} className="rora-action-dialog-title">
            <span className="rora-action-dialog-action">{title}</span>
            {handle ? <span className="rora-action-dialog-handle">{handle}</span> : null}
          </h2>
          {lede ? <p id={ledeId} className="rora-action-dialog-lede">{lede}</p> : null}
        </header>
        <div id={bodyId} className="rora-action-dialog-body">{children}</div>
        {footer ? <footer className="rora-action-dialog-foot">{footer}</footer> : null}
      </section>
    </div>,
    document.body,
  );
}
