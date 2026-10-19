import { useEffect, useRef } from 'react';
import { App } from '@capacitor/app';
import { isNativeTrial } from '../../platform/native.js';

// Read-only polling shared by Main surfaces. Resume/focus are coalesced, and
// slow reads cannot overlap. Callers own cursor/selection and access checks.
export default function useBackgroundRefresh(read, enabled, interval = 30000) {
  const latest = useRef(read); latest.current = read;
  useEffect(() => {
    if (!enabled) return undefined;
    let running = false, last = 0, retired = false, active = true, nativeListener;
    const refresh = async (event) => {
      if (retired || running || !active || document.visibilityState === 'hidden' || Date.now() - last < 5000) return;
      running = true; last = Date.now();
      try { await latest.current({ reason: event?.type || 'interval' }); } finally { running = false; }
    };
    const timer = setInterval(refresh, interval);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    if (isNativeTrial()) void App.addListener('appStateChange', ({ isActive }) => {
      active = isActive; if (isActive) void refresh({ type: 'resume' });
    }).then(listener => { if (retired) void listener.remove(); else nativeListener = listener; });
    return () => { retired = true; clearInterval(timer); void nativeListener?.remove(); window.removeEventListener('focus', refresh); document.removeEventListener('visibilitychange', refresh); };
  }, [enabled, interval]);
}
