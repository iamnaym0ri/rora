import { useEffect, useRef } from 'react';
import { App } from '@capacitor/app';
import axios from '../../axios.jsx';
import { isNativeTrial } from '../../platform/native.js';
import { recoveryOwner } from '../../platform/browserRecovery.js';
import useBackgroundRefresh from '../../components/discussion/useBackgroundRefresh.js';
import { POST_COUNTS_RELEASE, createVisibleCountsReader, visibleCountPostIds } from './postCounts.js';

export default function useVisiblePostCounts({ rootRef, accountId, scopeKey, capture, apply, enabled = POST_COUNTS_RELEASE.enabled }) {
  const latest = useRef({ capture, apply }); latest.current = { capture, apply };
  const reader = useRef(null);
  useEffect(() => {
    if (!enabled || !accountId) return undefined;
    const owner = recoveryOwner(accountId);
    let active = true, retired = false, listener;
    const makeReader = () => createVisibleCountsReader({
      get: (url, config) => axios.get(url, config),
      current: () => !retired && active && owner() && document.visibilityState !== 'hidden',
      visibleIds: () => visibleCountPostIds(rootRef.current),
      capture: () => latest.current.capture(),
      apply: (items, snapshot) => latest.current.apply(items, snapshot),
    });
    const reset = () => {
      reader.current?.stop();
      reader.current = !retired && active && document.visibilityState !== 'hidden' ? makeReader() : null;
    };
    reset();
    document.addEventListener('visibilitychange', reset);
    if (isNativeTrial()) void App.addListener('appStateChange', ({ isActive }) => {
      active = isActive; reset();
    }).then(handle => { if (retired) void handle.remove(); else listener = handle; }).catch(() => {});
    return () => { retired = true; reset(); void listener?.remove(); document.removeEventListener('visibilitychange', reset); };
  }, [accountId, scopeKey, enabled, rootRef]);
  useBackgroundRefresh(() => reader.current?.read(), enabled && Boolean(accountId), 30000);
}
