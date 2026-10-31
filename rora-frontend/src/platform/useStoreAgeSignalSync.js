import { useEffect, useRef } from 'react';
import { App } from '@capacitor/app';
import { isNativeTrial } from './native.js';
import { appVersionPolicy } from './installedBuild.js';
import { syncStoreAgeSignal } from './storeAgeSignals.js';

// Auth owns age reporting even while its birthday/legal/recovery gate has
// suspended the route children (and therefore NativePlatformBridge). This is
// the sole age-signal lifecycle listener; push and tap owners are unchanged.
export default function useStoreAgeSignalSync(userId, legalAccepted, refresh) {
  const current = useRef({ userId, legalAccepted, refresh });
  current.current = { userId, legalAccepted, refresh };
  useEffect(() => {
    if (!isNativeTrial()) return undefined;
    let stopped = false, listener;
    const sync = () => {
      if (!stopped && current.current.userId && current.current.legalAccepted && !appVersionPolicy.isRequired()) {
        void syncStoreAgeSignal(() => current.current.refresh({ clearOnError: false }));
      }
    };
    sync();
    void App.addListener('appStateChange', ({ isActive }) => { if (isActive) sync(); })
      .then(handle => { if (stopped) void handle.remove(); else listener = handle; }).catch(() => {});
    return () => { stopped = true; void listener?.remove(); };
  }, [userId, legalAccepted]);
}
