import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import ProtectedImage from "../../components/media/ProtectedImage.jsx";
import { NOTICE_SHOW_MS } from "./aestheticNotices.js";
import TrackerSticker from "./trackerStickers.jsx";
import "../../main/messages/notifications/main-dm-island.css";

// Release 2.2.18 (owner item 17): "show the notification via an island like the message island in rora main but for
// notification, add deep linking to it too." The same island as Main's DM island (its look, its swipe up to dismiss,
// its pause while touched), showing a new DM or a new notification from inside the Aesthetic Verse. A tap opens what
// it is about.
const LEAVE_MS = 260;
const SWIPE_PX = 36;
const TAP_SLOP_PX = 8;

export default function AestheticNoticeIsland({ notice, onOpen, onDismiss }) {
  const [shown, setShown] = useState(null);
  const [leaving, setLeaving] = useState(false);
  const [drag, setDrag] = useState(0);
  const [held, setHeld] = useState(false);
  const dragStart = useRef(null);
  const dragged = useRef(false);

  useEffect(() => {
    if (notice) {
      setShown(notice);
      setLeaving(false);
      setDrag(0);
      return;
    }
    if (shown && !leaving) setLeaving(true);
  // `shown` and `leaving` follow `notice`; they are not inputs.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [notice]);

  useEffect(() => {
    if (!leaving) return undefined;
    const timer = setTimeout(() => { setShown(null); setLeaving(false); setDrag(0); }, LEAVE_MS);
    return () => clearTimeout(timer);
  }, [leaving]);

  useEffect(() => {
    if (!notice || held) return undefined;
    const timer = setTimeout(() => onDismiss?.(), NOTICE_SHOW_MS);
    return () => clearTimeout(timer);
  }, [held, notice, onDismiss]);

  if (!shown || typeof document === "undefined") return null;

  const onPointerDown = (event) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    dragStart.current = { y: event.clientY, id: event.pointerId };
    dragged.current = false;
    setHeld(true);
  };
  const onPointerMove = (event) => {
    if (!dragStart.current || dragStart.current.id !== event.pointerId) return;
    const moved = event.clientY - dragStart.current.y;
    if (Math.abs(moved) > TAP_SLOP_PX) dragged.current = true;
    setDrag(Math.min(0, moved));
  };
  const onPointerEnd = (event) => {
    setHeld(false);
    if (!dragStart.current || dragStart.current.id !== event.pointerId) return;
    const moved = event.clientY - dragStart.current.y;
    dragStart.current = null;
    if (moved <= -SWIPE_PX) onDismiss?.();
    else setDrag(0);
  };
  const style = drag ? { transform: `translate3d(-50%, ${drag}px, 0)`, transition: "none", opacity: Math.max(0.2, 1 + drag / 140) } : undefined;
  const label = shown.kind === "dm" ? `New message from ${shown.name}` : shown.name;

  return createPortal(
    <aside
      className={`main-dm-island av-notice-island${leaving ? " is-leaving" : ""}`}
      data-role="aesthetic-notice-island"
      data-kind={shown.kind}
      style={style}
      aria-label={shown.kind === "dm" ? "New direct message" : "New notification"}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerEnd}
      onPointerCancel={onPointerEnd}
      onKeyDown={(event) => { if (event.key === "Escape") { event.preventDefault(); onDismiss?.(); } }}
    >
      <button
        className="main-dm-island-open"
        type="button"
        disabled={leaving}
        aria-label={`${label}. Open. Swipe up to dismiss.`}
        onClick={() => {
          if (dragged.current) { dragged.current = false; return; }
          onOpen?.(shown);
        }}
      >
        {shown.tracker ? (
          <span
            className="main-dm-island-avatar av-notice-island__tracker"
            aria-hidden="true"
            style={{
              "--sk-1": shown.tracker.gradient?.[0] || shown.tracker.accent,
              "--sk-2": shown.tracker.gradient?.[1] || shown.tracker.accent,
              "--sk-3": shown.tracker.gradient?.[2] || shown.tracker.gradient?.[1] || shown.tracker.accent,
              "--notice-accent": shown.tracker.accent,
            }}
          >
            <TrackerSticker name={shown.tracker.sticker} />
          </span>
        ) : shown.avatar
          ? <ProtectedImage className="main-dm-island-avatar" src={shown.avatar} alt="" />
          : <span className="main-dm-island-avatar" aria-hidden="true">{(shown.name || "?").charAt(0).toUpperCase()}</span>}
        <span className="main-dm-island-copy" role="status" aria-live="polite" aria-atomic="true">
          <strong>{shown.name}</strong>
          {shown.preview ? <span>{shown.preview}</span> : null}
        </span>
      </button>
    </aside>,
    document.body,
  );
}
