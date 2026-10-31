import { useEffect, useRef, useState } from 'react';
import axios from '../../../axios.jsx';
import { nativeSessionBoundary as boundary } from '../../../platform/sessionBoundary.js';
import { recoveryReady, recoveryStore } from '../../../platform/browserRecovery.js';
import { saveParentData } from '../../../platform/parentDataExport.js';
import { isNativeTrial } from '../../../platform/native.js';
import { initializeNativeFiles } from '../../../platform/nativeFiles.js';
import { createParentDataController } from '../parentDataController.js';
import { parentLinkChanges } from '../parentLinkRuntime.js';

const exportData = (snapshot, options) => saveParentData(snapshot, { ...options, native: isNativeTrial(), prepareCache: initializeNativeFiles,
  loadNative: async () => ({ ...await import('@capacitor/filesystem'), ...await import('@capacitor/share') }) });
export default function useParentData(account, link, { onChanged, onInvalidated } = {}) {
  const controller = useRef(null), callbacks = useRef({ onChanged, onInvalidated }), latest = useRef(link);
  callbacks.current = { onChanged, onInvalidated }; latest.current = link;
  const identity = JSON.stringify([account, link.linkId, link.role, link.teen.userId, link.parent.userId]);
  const [view, setView] = useState(null), [epoch, setEpoch] = useState(() => boundary.capture());
  useEffect(() => {
    const generation = boundary.capture();
    const instance = createParentDataController({ account, link: latest.current, api: axios, store: recoveryStore, ready: recoveryReady, exportData,
      owns: () => boundary.current(generation) && String(boundary.account()) === String(account),
      emit: state => setView({ identity, generation, state }), changed: id => { parentLinkChanges.publish(account, generation, { kind: 'data_deleted', linkId: id, origin: instance }); callbacks.current.onChanged?.(id); }, invalidated: id => callbacks.current.onInvalidated?.(id) });
    controller.current = instance;
    const unsubscribe = boundary.onReset(() => { instance.stop(); setEpoch(boundary.capture()); });
    const unchange = parentLinkChanges.subscribe(account, event => { if (event.origin !== instance && (!event.linkId || event.linkId === latest.current.linkId)) instance.invalidate(); });
    void instance.start();
    return () => { unsubscribe(); unchange(); instance.stop(); if (controller.current === instance) controller.current = null; };
  }, [account, identity, epoch]);
  const visible = view?.identity === identity && boundary.current(view.generation) && String(boundary.account()) === String(account);
  return { ...(visible ? view.state : { busy: true, data: null, events: null, nextCursor: null, pending: null, result: null, error: '', notice: '' }),
    review: () => controller.current?.review(), download: () => controller.current?.download(), hide: () => controller.current?.hide(),
    eventsRead: more => controller.current?.events(more), check: () => controller.current?.check(), retry: () => controller.current?.retry(), delete: (...args) => controller.current?.delete(...args) };
}
