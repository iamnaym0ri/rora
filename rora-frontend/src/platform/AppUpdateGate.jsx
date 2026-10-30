import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { App } from '@capacitor/app';
import axios from '../axios.jsx';
import { appVersionPolicy } from './installedBuild.js';
import { UPDATE_COPY, VERSION_POLICY_PATH } from './appVersionPolicy.js';
import { isNativeTrial, openExternal } from './native.js';
import useModalFocus from '../main/mobile/useModalFocus.js';
import useBodyScrollLock from '../main/mobile/useBodyScrollLock.js';
import useDismissLayer from './useDismissLayer.js';
import './appUpdate.css';

const keepOpen = () => {};
const loadPolicy = async platform => (await axios.get(VERSION_POLICY_PATH, {
  params: { platform }, roraConnectionCheck: true,
})).data;

export default function AppUpdateGate({ policy = appVersionPolicy, load = loadPolicy, openStore = openExternal }) {
  const state = useSyncExternalStore(policy.subscribe, policy.getSnapshot);
  const dialogRef = useRef(null);
  const [openError, setOpenError] = useState('');
  const required = Boolean(state.required);
  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!required || !dialog) return undefined;
    // The browser top layer also isolates portals that finish mounting AFTER
    // the refusal. Keep the existing focus/scroll ownership for ordinary layers.
    dialog.showModal();
    return () => dialog.close();
  }, [required]);
  useEffect(() => {
    if (!policy.platform) return undefined;
    let stopped = false, listener;
    const check = () => { if (!stopped) void policy.check(load); };
    check();
    // This host is above Auth: launch and resume also work on login/legal gates.
    // The existing native bridge keeps ownership of session/push recovery.
    if (isNativeTrial()) {
      void App.addListener('appStateChange', ({ isActive }) => { if (isActive) check(); })
        .then(handle => { if (stopped) void handle.remove(); else listener = handle; }).catch(() => {});
    } else {
      const visible = () => { if (!document.hidden) check(); };
      document.addEventListener('visibilitychange', visible);
      return () => { stopped = true; document.removeEventListener('visibilitychange', visible); };
    }
    return () => { stopped = true; void listener?.remove(); };
  }, [policy, load]);
  useModalFocus({ active: required, containerRef: dialogRef, onEscape: keepOpen });
  useBodyScrollLock(required);
  useDismissLayer(required, keepOpen);
  if (!required) return null;
  return createPortal(<div className="rora-update-layer">
    <dialog ref={dialogRef} className="rora-update-screen" aria-modal="true" onCancel={event => event.preventDefault()}
      aria-labelledby="rora-update-title" aria-describedby="rora-update-copy" tabIndex={-1}>
      <span className="rora-update-brand">Rora</span>
      <h1 id="rora-update-title">Update required</h1>
      <p id="rora-update-copy">{UPDATE_COPY}</p>
      {state.required.storeUrl ? <button type="button" onClick={async () => {
        setOpenError('');
        try { await openStore(state.required.storeUrl); } catch { setOpenError('Could not open the app store. Try again.'); }
      }}>Open {policy.platform === 'android' ? 'Google Play' : 'App Store'}</button>
        : <p>The update link isn’t available yet. Check again shortly.</p>}
      <button type="button" className="rora-update-check" disabled={state.checking}
        onClick={() => { setOpenError(''); void policy.check(load); }}>Check again</button>
      <p className="rora-update-status" role="status">{openError || state.error || (state.checking ? 'Checking for an update…' : '')}</p>
    </dialog>
  </div>, document.body);
}
