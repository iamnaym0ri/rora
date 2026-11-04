import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router';
import { X } from 'lucide-react';
import { useAuth } from '../../../useAuth.js';
import axios from '../../../axios.jsx';
import ProtectedImage from '../../../components/media/ProtectedImage.jsx';
import { nativeSessionBoundary } from '../../../platform/sessionBoundary.js';
import { subscribeToMessageSignals } from '../../lib/roraRealtimeAdapter.js';
import { activeMainConversation } from './activeMainConversation.js';
import { createMainDmIslandController } from './mainDmIsland.js';
import './main-dm-island.css';

const hasModal = () => [...document.querySelectorAll('[aria-modal="true"],dialog[open]')]
  .some(node => node.getClientRects().length && getComputedStyle(node).visibility !== 'hidden');

export default function MainDmIsland() {
  const { user, accountState } = useAuth();
  const location = useLocation(), navigate = useNavigate();
  const [notice, setNotice] = useState(null), [hovered, setHovered] = useState(false), [focused, setFocused] = useState(false);
  const [obscured, setObscured] = useState(false);
  const controllerRef = useRef(null), elementRef = useRef(null), returnFocusRef = useRef(null);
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
    let timer = null;
    const controller = createMainDmIslandController({
      accountId: user.id, boundary: nativeSessionBoundary,
      visible: () => document.visibilityState === 'visible' && !hasModal(), activeThread: activeMainConversation.get,
      load: async signal => {
        const [threads, settings] = await Promise.all([
          axios.get('/rora/main/messages/threads', { signal, timeout: 15000 }), axios.get('/rora/main/settings', { signal, timeout: 15000 }),
        ]);
        return { threads: threads.data?.threads, enabled: settings.data?.settings?.notifications?.directMessages === true };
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
    const visibility = () => { controller.suspend(); if (document.visibilityState === 'visible') void controller.refresh(); };
    document.addEventListener('visibilitychange', visibility);
    const poll = setInterval(() => { void controller.refresh(); }, 90000);
    void controller.refresh();
    return () => {
      controller.stop(); subscription.unsubscribe(); activeUnsubscribe(); boundaryUnsubscribe();
      document.removeEventListener('visibilitychange', visibility); clearTimeout(timer); clearInterval(poll);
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
  if (!enabled || obscured || !notice || notice.accountId !== String(user.id) || notice.threadId === activeThread) return null;
  return createPortal(<aside ref={elementRef} className="main-dm-island" aria-label="New direct message"
    onPointerEnter={() => setHovered(true)} onPointerLeave={() => setHovered(false)}
    onFocus={() => setFocused(true)} onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false); }}>
    <button className="main-dm-island-open" type="button" onClick={() => {
      if (hasModal()) { dismiss(); return; }
      controllerRef.current?.dismiss(); navigate(`/main/messages?threadId=${encodeURIComponent(notice.threadId)}`);
    }} aria-label={`Open message from ${notice.name}`}>
      {notice.avatar ? <ProtectedImage className="main-dm-island-avatar" src={notice.avatar} alt="" />
        : <span className="main-dm-island-avatar" aria-hidden="true">{notice.name[0]}</span>}
      <span className="main-dm-island-copy" role="status" aria-live="polite" aria-atomic="true">
        <strong>{notice.name}</strong><span>{notice.preview}</span>
      </span>
    </button>
    <button className="main-dm-island-close" type="button" aria-label="Dismiss message notification" onClick={dismiss}><X size={18} aria-hidden="true" /></button>
  </aside>, document.body);
}
