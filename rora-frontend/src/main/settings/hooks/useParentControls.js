import { useEffect, useRef, useState } from 'react';
import axios from '../../../axios.jsx';
import { nativeSessionBoundary as boundary } from '../../../platform/sessionBoundary.js';
import { recoveryReady, recoveryStore } from '../../../platform/browserRecovery.js';
import { createParentControlsController } from '../parentControlsController.js';

export default function useParentControls(account, link, { onChanged, onInvalidated } = {}) {
  const controller = useRef(null), callbacks = useRef({ onChanged, onInvalidated });
  callbacks.current = { onChanged, onInvalidated };
  const [view, setView] = useState(null), [epoch, setEpoch] = useState(() => boundary.capture());
  const identity = JSON.stringify([account, link.linkId, link.role, link.teen.userId, link.parent.userId]);
  const latestLink = useRef(link); latestLink.current = link;
  useEffect(() => {
    const generation = boundary.capture();
    const instance = createParentControlsController({ account, link: latestLink.current, api: axios, store: recoveryStore, ready: recoveryReady,
      owns: () => boundary.current(generation) && String(boundary.account()) === String(account),
      emit: state => setView({ identity, generation, state }), changed: id => callbacks.current.onChanged?.(id), invalidated: id => callbacks.current.onInvalidated?.(id) });
    controller.current = instance;
    const unsubscribe = boundary.onReset(() => { instance.stop(); setEpoch(boundary.capture()); });
    void instance.start();
    return () => { unsubscribe(); instance.stop(); if (controller.current === instance) controller.current = null; };
  }, [account, identity, epoch]);
  const visible = view?.identity === identity && boundary.current(view.generation) && String(boundary.account()) === String(account);
  return { ...(visible ? view.state : { snapshot: null, draft: null, usage: null, loading: true, busy: true, pending: null, error: '', notice: '' }),
    refresh: () => controller.current?.refresh(), edit: (...args) => controller.current?.edit(...args), discard: () => controller.current?.discard(),
    save: confirmed => controller.current?.save(confirmed), retry: () => controller.current?.retry() };
}
