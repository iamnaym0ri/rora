import { useEffect, useRef, useState } from 'react';
import axios from '../../../axios.jsx';
import { nativeSessionBoundary as boundary } from '../../../platform/sessionBoundary.js';
import { recoveryReady, recoveryStore } from '../../../platform/browserRecovery.js';
import { createParentLinkController } from '../parentLinkController.js';
import { parentLinkChanges } from '../parentLinkRuntime.js';

export default function useParentLink(account, onChanged) {
  const controller = useRef(null), callback = useRef(onChanged);
  callback.current = onChanged;
  const [view, setView] = useState(null);
  const [sessionEpoch, setSessionEpoch] = useState(() => boundary.capture());
  useEffect(() => {
    const generation = boundary.capture();
    const owns = () => boundary.current(generation) && String(boundary.account()) === String(account);
    const instance = createParentLinkController({ account, api: axios, store: recoveryStore, ready: recoveryReady, owns,
      emit: state => setView({ account, generation, state }), changed: () => { parentLinkChanges.publish(account, generation, { kind: 'changed', origin: instance }); callback.current?.(); } });
    controller.current = instance;
    const unsubscribe = boundary.onReset(() => { instance.stop(); setSessionEpoch(boundary.capture()); });
    const unchange = parentLinkChanges.subscribe(account, event => { if (event.origin !== instance) instance.invalidate(event); });
    void instance.start();
    return () => { unsubscribe(); unchange(); instance.stop(); if (controller.current === instance) controller.current = null; };
  }, [account, sessionEpoch]);
  const visible = Boolean(view) && view.account === account && boundary.current(view.generation) && String(boundary.account()) === String(account);
  return { ...(visible ? view.state : { snapshot: null, loading: true, busy: true, error: '', notice: '', pending: null }),
    refresh: region => controller.current?.refresh(region), submit: (...args) => controller.current?.submit(...args), retry: () => controller.current?.retry() };
}
