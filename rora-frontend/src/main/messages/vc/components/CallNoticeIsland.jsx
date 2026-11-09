import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertCircle, MicOff, VideoOff, Volume2 } from 'lucide-react';
import { CALL_NOTICE_MS, callNoticeStays, callNoticeTopic } from '../lib/callNotice.js';
import '../../notifications/main-dm-island.css';
import './callNoticeIsland.css';

// Owner, 9 Nov 2026: a call's errors show in an island like the message island
// (MainDmIsland.jsx): the same black pill at the top, dropping in and leaving
// on transform and opacity only, and swiped up to go away. No close button.
const LEAVE_MS = 260, SWIPE_PX = 36, TAP_SLOP_PX = 8;
const ICONS = { camera: VideoOff, microphone: MicOff, audio: Volume2, call: AlertCircle };

// notice: { key, text, action?: { label, run, disabled }, onDismiss? } or null.
export default function CallNoticeIsland({ notice }) {
  const [shown, setShown] = useState(null), [leaving, setLeaving] = useState(false), [drag, setDrag] = useState(0);
  const [dismissed, setDismissed] = useState(null), [held, setHeld] = useState(false);
  const dragStart = useRef(null), dragged = useRef(false);
  const id = notice?.text ? `${notice.key || ''}:${notice.text}` : null;
  // A notice that cleared and came back is a new notice.
  useEffect(() => { if (!id) setDismissed(null); }, [id]);
  const wanted = id && id !== dismissed ? notice : null;
  useEffect(() => {
    if (wanted) {
      if (wanted !== shown || leaving) { setShown(wanted); setLeaving(false); }
      return;
    }
    if (shown && !leaving) { setLeaving(true); setDrag(0); }
  }, [wanted, shown, leaving]);
  useEffect(() => {
    if (!leaving) return undefined;
    const timer = setTimeout(() => { setShown(null); setLeaving(false); setDrag(0); }, LEAVE_MS);
    return () => clearTimeout(timer);
  }, [leaving]);
  const dismiss = () => {
    if (!id) return;
    setDismissed(id);
    notice?.onDismiss?.();
  };
  const dismissRef = useRef(dismiss);
  dismissRef.current = dismiss;
  useEffect(() => {
    if (!wanted || held || callNoticeStays(wanted)) return undefined;
    const timer = setTimeout(() => dismissRef.current(), CALL_NOTICE_MS);
    return () => clearTimeout(timer);
  }, [id, wanted, held]);
  if (!shown) return null;
  const topic = callNoticeTopic(shown.text), Icon = ICONS[topic.icon];
  const onPointerDown = event => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    dragStart.current = { y: event.clientY, id: event.pointerId }; dragged.current = false;
  };
  const onPointerMove = event => {
    if (!dragStart.current || dragStart.current.id !== event.pointerId) return;
    const moved = event.clientY - dragStart.current.y;
    if (Math.abs(moved) > TAP_SLOP_PX && !dragged.current) {
      dragged.current = true;
      // Only a real swipe takes the pointer (a mouse leaves the island mid-swipe; a finger does not). Taking it on
      // press would send a tap on Try again / Settings to the island instead of the button.
      try { event.currentTarget.setPointerCapture?.(event.pointerId); } catch { /* touch keeps it already */ }
    }
    setDrag(Math.min(0, moved));
  };
  const onPointerEnd = event => {
    if (!dragStart.current || dragStart.current.id !== event.pointerId) return;
    const moved = event.clientY - dragStart.current.y;
    dragStart.current = null;
    if (moved <= -SWIPE_PX) dismiss(); else setDrag(0);
  };
  const style = drag ? { transform: `translate3d(-50%, ${drag}px, 0)`, transition: 'none', opacity: Math.max(0.2, 1 + drag / 140) } : undefined;
  return createPortal(<aside className={`main-dm-island call-notice-island${leaving ? ' is-leaving' : ''}`} style={style}
    aria-label="Call notice. Swipe up to dismiss." data-role="call-notice-island"
    onPointerEnter={() => setHeld(true)} onPointerLeave={() => setHeld(false)}
    onFocus={() => setHeld(true)} onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setHeld(false); }}
    onKeyDown={event => { if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); dismiss(); } }}
    onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerEnd} onPointerCancel={onPointerEnd}>
    <div className="call-notice-island-body">
      <span className="main-dm-island-avatar call-notice-island-icon" aria-hidden="true"><Icon size={19} strokeWidth={2} /></span>
      <span className="main-dm-island-copy" role="alert" aria-atomic="true">
        <strong>{topic.title}</strong><span>{shown.text}</span>
      </span>
      {shown.action ? <button type="button" className="call-notice-island-action" disabled={leaving || shown.action.disabled}
        onClick={() => {
          if (dragged.current) { dragged.current = false; return; }
          shown.action.run();
          // An action that hands off (Settings) closes the island: left up, it sat over the screen's top controls on
          // return. Try again keeps it, so the same failure again stays visible.
          if (shown.action.closes) dismiss();
        }}>{shown.action.label}</button> : null}
    </div>
  </aside>, document.body);
}
