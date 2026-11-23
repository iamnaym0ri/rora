import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router';
import { useAuth } from '../../../useAuth.js';
import axios from '../../../axios.jsx';
import { readThrough } from '../../../platform/resourceCache.js';
import ProtectedImage from '../../../components/media/ProtectedImage.jsx';
import { DEFAULT_PFP_URL } from '../../utils/profileDefaults.js';
import { nativeSessionBoundary } from '../../../platform/sessionBoundary.js';
import { subscribeToMessageSignals } from '../../lib/roraRealtimeAdapter.js';
import { activeMainConversation } from './activeMainConversation.js';
import { createMainDmIslandController } from './mainDmIsland.js';
import { ISLAND_THREADS_FRESH_MS, SETTINGS_REREAD_MS, settingsFreshMs } from '../lib/idleReaders.js';
import './main-dm-island.css';

// No close button (owner, 6 Nov): the island is swiped up to go away, and it
// drops in and leaves on transform and opacity only, like the call island.
const LEAVE_MS = 260, SWIPE_PX = 36, TAP_SLOP_PX = 8;
const hasModal = () => [...document.querySelectorAll('[aria-modal="true"],dialog[open]')]
  .some(node => node.getClientRects().length && getComputedStyle(node).visibility !== 'hidden');

export default function MainDmIsland() {
  const { user, accountState } = useAuth();
  const location = useLocation(), navigate = useNavigate();
  const [notice, setNotice] = useState(null), [hovered, setHovered] = useState(false), [focused, setFocused] = useState(false);
  const [obscured, setObscured] = useState(false);
  const [shown, setShown] = useState(null), [leaving, setLeaving] = useState(false), [drag, setDrag] = useState(0);
  const controllerRef = useRef(null), elementRef = useRef(null), returnFocusRef = useRef(null);
  const dragStart = useRef(null), dragged = useRef(false);
  const activeThread = useSyncExternalStore(activeMainConversation.subscribe, activeMainConversation.get);
  const enabled = Boolean(user?.id) && accountState?.status === 'active'
    && /^\/(?:main(?:\/|$)|verse\/|profile(?:\/|$)|settings(?:\/|$)|verse-settings(?:\/|$)|app$)/.test(location.pathname);
  useEffect(() => {
    if (!enabled) return undefined;
    let previous = false;
    const modalChanged = () => {
      const next = hasModal(); setObscured(next);
      if (next === previous) return;
      previous = next;
      controllerRef.current?.suspend();
      if (!next) void controllerRef.current?.refresh();
    };
    const observer = new MutationObserver(modalChanged);
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-modal', 'open', 'hidden', 'style'] });
    modalChanged();
    return () => observer.disconnect();
  }, [enabled]);
  useEffect(() => {
    if (!enabled) return undefined;
    // List 04 item 2: settings are read when the island starts, on resume, after the account's own change (the kept
    // copy is marked due) and every 5 minutes; a ring and the 90 s poll take the kept copy.
    let timer = null, timedPoll = false, settingsDue = true;
    const controller = createMainDmIslandController({
      accountId: user.id, boundary: nativeSessionBoundary,
      visible: () => document.visibilityState === 'visible' && !hasModal(), activeThread: activeMainConversation.get,
      load: async signal => {
        // With their ETags (list 03 part 2): a 304 answers from the kept copy.
        // The timed poll takes a list another reader checked in the last minute
        // (the Messages screen's own floor poll); a ring always reads.
        const freshMs = timedPoll ? ISLAND_THREADS_FRESH_MS : 0;
        const settingsMs = settingsFreshMs({ due: settingsDue });
        timedPoll = false; settingsDue = false;
        const [threads, settings] = await Promise.all([
          readThrough(axios, String(user.id), 'messages.threads', '/rora/main/messages/threads', { signal, timeout: 15000, freshMs }),
          readThrough(axios, String(user.id), 'main.settings', '/rora/main/settings', { signal, timeout: 15000, freshMs: settingsMs }),
        ]);
        return { threads: threads?.threads, enabled: settings?.settings?.notifications?.directMessages === true };
      },
      checkSender: async (senderId, signal) => {
        const { data } = await axios.get(`/rora/main/settings/blocks/relation/${encodeURIComponent(senderId)}`, { signal, timeout: 15000 });
        return data?.relation === null && data?.blockedByTarget === false;
      },
      onNotice: value => {
        const ownsFocus = elementRef.current?.contains(document.activeElement);
        if (value && !ownsFocus) returnFocusRef.current = document.activeElement;
        setHovered(Boolean(value && elementRef.current?.matches(':hover')));
        setFocused(Boolean(value && ownsFocus)); setNotice(value);
      },
    });
    controllerRef.current = controller;
    const ring = event => {
      if (event?.type === 'resync') controller.suspend();
      if (timer !== null) return;
      timer = setTimeout(() => { timer = null; void controller.refresh(); }, 300);
    };
    const subscription = subscribeToMessageSignals({ onSignal: ring });
    const activeUnsubscribe = activeMainConversation.subscribe(() => controller.activeChanged());
    const boundaryUnsubscribe = nativeSessionBoundary.onReset(() => { controller.stop(); setNotice(null); });
    const visibility = () => {
      controller.suspend();
      if (document.visibilityState === 'visible') { settingsDue = true; void controller.refresh(); }
    };
    document.addEventListener('visibilitychange', visibility);
    const poll = setInterval(() => { timedPoll = true; void controller.refresh(); }, 90000);
    const settingsPoll = setInterval(() => { timedPoll = true; settingsDue = true; void controller.refresh(); }, SETTINGS_REREAD_MS);
    void controller.refresh();
    return () => {
      controller.stop(); subscription.unsubscribe(); activeUnsubscribe(); boundaryUnsubscribe();
      document.removeEventListener('visibilitychange', visibility); clearTimeout(timer); clearInterval(poll); clearInterval(settingsPoll);
      if (controllerRef.current === controller) controllerRef.current = null;
    };
  }, [enabled, user?.id]);
  useEffect(() => {
    if (!notice || hovered || focused) return undefined;
    const timer = setTimeout(() => controllerRef.current?.dismiss(notice), 8000);
    return () => clearTimeout(timer);
  }, [notice, hovered, focused]);
  const dismiss = () => {
    const focused = elementRef.current?.contains(document.activeElement);
    controllerRef.current?.dismiss();
    if (focused && returnFocusRef.current?.isConnected) returnFocusRef.current.focus?.({ preventScroll: true });
  };
  const wanted = enabled && !obscured && notice && notice.accountId === String(user.id) && notice.threadId !== activeThread ? notice : null;
  // Keep the island on screen while it animates out; a notice that comes back
  // while it leaves cancels the leave.
  useEffect(() => {
    if (wanted) {
      if (leaving || wanted !== shown) { setShown(wanted); setLeaving(false); setDrag(0); }
      return;
    }
    if (shown && !leaving) { setLeaving(true); setDrag(0); }
  }, [wanted, shown, leaving]);
  useEffect(() => {
    if (!leaving) return undefined;
    const timer = setTimeout(() => { setShown(null); setLeaving(false); setDrag(0); }, LEAVE_MS);
    return () => clearTimeout(timer);
  }, [leaving]);
  if (!shown) return null;
  const onPointerDown = event => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    dragStart.current = { y: event.clientY, id: event.pointerId }; dragged.current = false;
  };
  const onPointerMove = event => {
    if (!dragStart.current || dragStart.current.id !== event.pointerId) return;
    const moved = event.clientY - dragStart.current.y;
    if (Math.abs(moved) > TAP_SLOP_PX) dragged.current = true;
    setDrag(Math.min(0, moved));
  };
  const onPointerEnd = event => {
    if (!dragStart.current || dragStart.current.id !== event.pointerId) return;
    const moved = event.clientY - dragStart.current.y;
    dragStart.current = null;
    if (moved <= -SWIPE_PX) dismiss(); else setDrag(0);
  };
  const style = drag ? { transform: `translate3d(-50%, ${drag}px, 0)`, transition: 'none', opacity: Math.max(0.2, 1 + drag / 140) } : undefined;
  return createPortal(<aside ref={elementRef} className={`main-dm-island${leaving ? ' is-leaving' : ''}`} style={style} aria-label="New direct message"
    onPointerEnter={() => setHovered(true)} onPointerLeave={() => setHovered(false)}
    onFocus={() => setFocused(true)} onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false); }}
    onKeyDown={event => { if (event.key === 'Escape') { event.preventDefault(); dismiss(); } }}
    onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerEnd} onPointerCancel={onPointerEnd}>
    <button className="main-dm-island-open" type="button" disabled={leaving} onClick={() => {
      if (dragged.current) { dragged.current = false; return; }
      if (hasModal()) { dismiss(); return; }
      // One person in one conversation opens it; a grouped island opens the
      // conversation list (owner, 7 Nov).
      controllerRef.current?.dismiss();
      navigate(shown.multi ? '/main/messages' : `/main/messages?threadId=${encodeURIComponent(shown.threadId)}`);
    }} aria-label={shown.multi ? `${shown.name}, ${shown.preview}. Open messages. Swipe up to dismiss.` : `Open message from ${shown.name}. Swipe up to dismiss.`}>
      {shown.multi && shown.senders.length > 1 ? <span className={`main-dm-island-stack is-${Math.min(3, shown.senders.length)}`} aria-hidden="true">
        {shown.senders.slice(0, 3).map(person => <ProtectedImage key={person.id} className="main-dm-island-avatar" src={person.avatar || DEFAULT_PFP_URL} alt="" />)}
        {shown.extra > 0 ? <span className="main-dm-island-avatar main-dm-island-more">+{shown.extra}</span> : null}
      </span>
        : <ProtectedImage className="main-dm-island-avatar" src={(shown.multi ? shown.senders[0]?.avatar : shown.avatar) || DEFAULT_PFP_URL} alt="" />}
      <span className="main-dm-island-copy" role="status" aria-live="polite" aria-atomic="true">
        <strong>{shown.name}</strong><span>{shown.preview}</span>
      </span>
    </button>
  </aside>, document.body);
}
