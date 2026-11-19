import { useEffect, useRef } from 'react';
import { App } from '@capacitor/app';
import { isNativeTrial } from './native.js';
import { processingWorkIds, subscribeVerseWorks, verseRecheckDelay } from './verseRefresh.js';

// Release 2.2.19k (owner, H2): a Verse's list updates by itself when a work finishes screening.
//   · A "posted" or "screened" event for this Verse (verseRefresh.js) runs `refresh`: the quiet whole-list reload.
//   · While any work in `works` is still being checked, `recheck(ids)` re-reads just those works, quietly, on a
//     3 s, 5 s, 8 s, 13 s … backoff for about three minutes. It stops when none is left being checked, when the
//     Verse closes, and while the app is in the background (a return to the front starts a fresh watch).
// Failures stay quiet: the work keeps showing "Processing" and the next re-read tries again.
export default function useVerseWorkWatch({ verseId, works, recheck, refresh, enabled = true }) {
  const latest = useRef({ recheck, refresh });
  latest.current = { recheck, refresh };
  const ids = enabled ? processingWorkIds(works) : [];
  const watched = ids.join(',');

  useEffect(() => {
    if (!enabled || verseId == null || verseId === '') return undefined;
    return subscribeVerseWorks(verseId, () => {
      Promise.resolve().then(() => latest.current.refresh?.()).catch(() => { /* the list keeps what it shows */ });
    });
  }, [enabled, verseId]);

  useEffect(() => {
    if (!watched) return undefined;
    const wanted = watched.split(',');
    let attempt = 0, started = Date.now(), timer = null, retired = false, active = true, running = false, nativeListener;
    const stop = () => { if (timer) clearTimeout(timer); timer = null; };
    const schedule = () => {
      stop();
      if (retired || !active || running || document.visibilityState === 'hidden') return;
      const delay = verseRecheckDelay(attempt, Date.now() - started);
      if (delay == null) return;
      timer = setTimeout(async () => {
        timer = null;
        if (retired || !active || document.visibilityState === 'hidden') return;
        attempt += 1;
        running = true;
        try { await latest.current.recheck?.(wanted); } catch { /* quiet: try again on the next step */ }
        finally { running = false; }
        schedule();
      }, delay);
    };
    const restart = () => { attempt = 0; started = Date.now(); schedule(); };
    const onVisibility = () => { if (document.visibilityState === 'hidden') stop(); else restart(); };
    document.addEventListener('visibilitychange', onVisibility);
    if (isNativeTrial()) void App.addListener('appStateChange', ({ isActive }) => {
      active = isActive;
      if (isActive) restart(); else stop();
    }).then(listener => { if (retired) void listener.remove(); else nativeListener = listener; }).catch(() => {});
    schedule();
    return () => {
      retired = true;
      stop();
      document.removeEventListener('visibilitychange', onVisibility);
      void nativeListener?.remove();
    };
  }, [watched]);
}
