import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from 'react-router';
import { WifiOff, Wifi, TriangleAlert } from 'lucide-react';
import axios from '../axios.jsx';
import { serviceNotices } from '../api/serviceNoticeStore.js';
import { SERVICE_COPY, servicePresentation } from '../api/servicePresentation.js';
import useModalFocus from '../main/mobile/useModalFocus.js';
import useBodyScrollLock from '../main/mobile/useBodyScrollLock.js';
import useDismissLayer from './useDismissLayer.js';
import { exitMs } from './motionPreference.js';
import { captureServiceReturnFocus, trackServiceActivations } from './serviceNoticeFocus.js';
import './serviceNotice.css';

function ServiceIcon({ kind }) {
  if (kind === 'offline') return <WifiOff aria-hidden="true" />;
  if (kind === 'uncertain') return <span className="rora-service-warning" aria-hidden="true"><Wifi /><TriangleAlert /></span>;
  return <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true" data-service-icon="x-eyes">
    <circle cx="24" cy="24" r="19" />
    <path d="m14 17 6 6m0-6-6 6m14-6 6 6m0-6-6 6M18 32h12" />
  </svg>;
}

// One modal on both platforms. It owns a direct body layer, so focus isolation
// includes every app portal as well as the route root. Exit retains ownership
// until the fade ends; Close never changes the underlying request or work.
export function ServiceErrorModal({ open, kind = 'uncertain', busy = false, onRetry, onClose, returnFocus }) {
  const [rendered, setRendered] = useState(false);
  const [entered, setEntered] = useState(false);
  const ref = useRef(null), id = useId();
  const returnTarget = useRef(null);
  useEffect(() => {
    if (open) {
      // Another layer can commit in the same frame as a failed request.
      // Recheck after commit, before this notice claims focus/isolation.
      if (!rendered && !blockedByInteraction()) {
        returnTarget.current = returnFocus?.isCurrent?.() === false ? null : returnFocus;
        setRendered(true);
      }
      return undefined;
    }
    const timer = setTimeout(() => setRendered(false), exitMs(180));
    return () => clearTimeout(timer);
  }, [open, rendered, returnFocus]);
  useEffect(() => {
    if (!rendered) { setEntered(false); return undefined; }
    const frame = requestAnimationFrame(() => {
      // Establish the starting opacity once. CSS transitions then reverse
      // from their current value if recovery interrupts an opening/exit.
      if (ref.current) getComputedStyle(ref.current.parentElement).opacity;
      setEntered(true);
    });
    return () => cancelAnimationFrame(frame);
  }, [rendered]);
  useModalFocus({ active: rendered, containerRef: ref, onEscape: onClose, returnFocus: () => returnTarget.current?.() });
  useBodyScrollLock(rendered);
  useDismissLayer(rendered, onClose);
  if (!rendered) return null;
  const copy = SERVICE_COPY[kind];
  return createPortal(<div className={`rora-service-layer${open && entered ? ' is-visible' : ''}${open ? '' : ' is-closing'}`} onPointerDown={event => {
    if (event.target === event.currentTarget) onClose();
  }}>
    <section ref={ref} className="rora-service-dialog" role="dialog" aria-modal="true" aria-labelledby={`${id}-title`} aria-describedby={`${id}-body`} tabIndex={-1} data-service-kind={kind}>
      <div className="rora-service-icon"><ServiceIcon kind={kind} /></div>
      <h2 id={`${id}-title`}>{copy.title}</h2>
      <p id={`${id}-body`}>{copy.body}</p>
      <div className="rora-service-actions">
        <button type="button" onClick={onRetry} disabled={busy} aria-busy={busy}>Try again</button>
        <button type="button" onClick={onClose}>Close</button>
      </div>
      <span className="rora-service-sr" role="status">{busy ? 'Checking availability' : ''}</span>
    </section>
  </div>, document.body);
}

function blockedByInteraction() {
  if (document.hidden) return true;
  if (Number(window.__roraKeyboardCover || 0) > 80) return true;
  const active = document.activeElement;
  if (active?.matches('input:not([type="button"]):not([type="checkbox"]), textarea, [contenteditable="true"]')) return true;
  return [...document.querySelectorAll('[aria-modal="true"], [role="dialog"]')].some(node =>
    // A new sheet can mount inside the background this notice made inert.
    // It still owns the interaction; allow our exit to release that hold.
    !node.closest('.rora-service-layer, [hidden], [aria-hidden="true"]') && node.getClientRects().length);
}

export default function ServiceNoticeHost() {
  const state = useSyncExternalStore(serviceNotices.subscribe, serviceNotices.getSnapshot);
  const [blocked, setBlocked] = useState(blockedByInteraction);
  const lastKind = useRef('uncertain'), previousPath = useRef(null);
  const wasVisible = useRef(false);
  const reopenTarget = useRef(null);
  const { pathname } = useLocation();
  const retry = () => serviceNotices.retry(() => axios.get('/health', { roraConnectionCheck: true }));
  useEffect(() => trackServiceActivations(), []);
  useEffect(() => {
    if (previousPath.current !== null && previousPath.current !== pathname) serviceNotices.reset();
    previousPath.current = pathname;
  }, [pathname]);
  useEffect(() => {
    let frame;
    const sync = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(() => setBlocked(blockedByInteraction())); };
    const observer = new MutationObserver(sync);
    observer.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['inert', 'hidden', 'aria-hidden', 'aria-modal', 'class'] });
    document.addEventListener('focusin', sync);
    document.addEventListener('focusout', sync);
    document.addEventListener('visibilitychange', sync);
    window.visualViewport?.addEventListener('resize', sync);
    window.addEventListener('resize', sync);
    const reconnect = () => { if (!document.hidden) void retry(); };
    window.addEventListener('online', reconnect);
    return () => {
      cancelAnimationFrame(frame); observer.disconnect();
      document.removeEventListener('focusin', sync); document.removeEventListener('focusout', sync);
      document.removeEventListener('visibilitychange', sync); window.removeEventListener('online', reconnect);
      window.visualViewport?.removeEventListener('resize', sync); window.removeEventListener('resize', sync);
    };
  }, []);
  // A confirmed service response is stronger than concurrent transport hints.
  const presentations = state.failures.map(failure => {
    const presentation = servicePresentation(failure.details);
    return presentation ? { ...presentation, returnFocus: failure.ticket.returnFocus } : null;
  }).filter(Boolean);
  const selected = presentations.find(item => item.kind === 'service') || presentations[0];
  if (selected) lastKind.current = selected.kind;
  else reopenTarget.current = null;
  const blockedNow = blocked || blockedByInteraction();
  const visible = Boolean(selected) && !state.dismissed && !blockedNow;
  useEffect(() => {
    // Once another interaction interrupts an already visible notice, retain
    // the quiet status affordance instead of reopening over the next edit.
    if (wasVisible.current && blockedNow) serviceNotices.dismiss();
    wasVisible.current = visible;
  }, [visible, blockedNow]);
  return <>
    <ServiceErrorModal open={visible} kind={lastKind.current} busy={state.busy} onRetry={retry} onClose={() => serviceNotices.dismiss()}
      returnFocus={reopenTarget.current || selected?.returnFocus} />
    {selected && !blockedNow ? <button className="rora-service-resume" hidden={!state.dismissed} type="button" onClick={() => {
      reopenTarget.current = captureServiceReturnFocus(); serviceNotices.open();
    }}>{selected.title}</button> : null}
  </>;
}
