import { useEffect, useLayoutEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router';
import { App } from '@capacitor/app';
import axios from '../axios.jsx';
import { nativeSessionBoundary } from './sessionBoundary.js';
import { isNativeTrial } from './native.js';
import { appVersionPolicy } from './installedBuild.js';
import { createParentTime, timeLimitExit } from './parentTime.js';
import useModalFocus from '../main/mobile/useModalFocus.js';
import useBodyScrollLock from '../main/mobile/useBodyScrollLock.js';
import useDismissLayer from './useDismissLayer.js';
import InfoLink from '../pages/legal/InfoLink.jsx';
import './parentTime.css';
import { parentLinkChanges } from '../main/settings/parentLinkRuntime.js';

const keepOpen = () => {};
export default function ParentTimeRuntime({ safetyOpen = false, model: suppliedModel }) {
  const model = useMemo(() => suppliedModel || createParentTime({ api: axios, boundary: nativeSessionBoundary, pageOrigin: window.location.origin }), [suppliedModel]);
  const state = useSyncExternalStore(model.subscribe, model.getSnapshot);
  const version = useSyncExternalStore(appVersionPolicy.subscribe, appVersionPolicy.getSnapshot);
  const location = useLocation(), navigate = useNavigate(), dialogRef = useRef(null);
  const required = Boolean(state.required);
  const open = required && !timeLimitExit(location.pathname) && !safetyOpen && !version.required;
  useEffect(() => {
    let stopped = false, listener, nativeActive = true, nativeEvent = 0;
    const visible = () => {
      model.setForeground(!document.hidden && nativeActive);
      if (!document.hidden && nativeActive) parentLinkChanges.publish(nativeSessionBoundary.account(), nativeSessionBoundary.capture());
    };
    const subscribeChanges = () => parentLinkChanges.subscribe(nativeSessionBoundary.account(), () => { void model.check(); });
    let unchange = subscribeChanges();
    const unreset = nativeSessionBoundary.onReset(() => { unchange(); unchange = subscribeChanges(); });
    model.start(!document.hidden);
    document.addEventListener('visibilitychange', visible);
    if (isNativeTrial()) {
      void App.addListener('appStateChange', ({ isActive }) => { nativeEvent++; nativeActive = isActive; visible(); })
        .then(handle => { if (stopped) void handle.remove(); else listener = handle; }).catch(() => {});
      const started = nativeEvent;
      void App.getState().then(({ isActive }) => { if (!stopped && started === nativeEvent) { nativeActive = isActive; visible(); } }).catch(() => {});
    }
    return () => { stopped = true; unchange(); unreset(); document.removeEventListener('visibilitychange', visible); void listener?.remove(); model.stop(); };
  }, [model]);
  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!open || !dialog) return undefined;
    dialog.showModal();
    return () => dialog.close();
  }, [open]);
  useModalFocus({ active: open, containerRef: dialogRef, onEscape: keepOpen });
  useBodyScrollLock(open);
  useDismissLayer(open, keepOpen);
  if (!open) return null;
  const reset = state.required.resetsAt ? new Date(state.required.resetsAt).toLocaleString() : null;
  return createPortal(<div className="rora-parent-time-layer">
    <dialog ref={dialogRef} className="rora-parent-time-screen" aria-modal="true" aria-labelledby="parent-time-title" tabIndex={-1} onCancel={event => event.preventDefault()}>
      <span>Rora</span>
      <h1 id="parent-time-title">Time for a break</h1>
      <p>You’ve reached today’s time limit set by your linked parent.</p>
      {reset ? <p>The next reset is {reset}. Rora will check before you continue.</p> : null}
      <p>Parent links, account options and safety help are still available.</p>
      <button type="button" disabled={state.checking} onClick={() => void model.check()}>Check time limit</button>
      <button type="button" onClick={() => navigate('/settings?section=parentLink')}>Settings and parent links</button>
      <InfoLink to="/contact">Contact and safety help</InfoLink>
      <InfoLink to="/takedown-request">Request content removal</InfoLink>
      <InfoLink to="/privacy">Privacy and legal information</InfoLink>
      <p role="status" aria-live="polite">{state.error || (state.checking ? 'Checking time limit…' : '')}</p>
    </dialog>
  </div>, document.body);
}
