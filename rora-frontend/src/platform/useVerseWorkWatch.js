import { useEffect, useRef, useState } from 'react';
import { App } from '@capacitor/app';
import { isNativeTrial } from './native.js';
import { notifyVerseWorkScreened, processingWorkIds, subscribeVerseWorks, verseRecheckDelay } from './verseRefresh.js';
import { subscribeToPostPublication, subscribeToVerseFeed } from '../main/lib/roraRealtimeAdapter.js';

const NONE = new Set();

// Release 2.2.19k (owner, H2): a Verse's list updates by itself when a work finishes screening.
//   · The server's realtime rings (contract S5: "posts.publication.changed" to the poster, "verse.feed.changed" to the
//     Verse's members) become verseRefresh.js "screened" events for this Verse.
//   · A "posted" or "screened" event for this Verse runs `refresh`: the quiet whole-list reload.
//   · While any work in `works` is still being checked, `recheck(ids)` re-reads just those works, quietly, on a
//     3 s, 5 s, 8 s, 13 s … backoff for about three minutes. This is the fallback for a missed ring: a work whose
//     screened event arrived is not re-read again, and the watch stops when none is left being checked, when the
//     Verse closes, and while the app is in the background (a return to the front starts a fresh watch).
// Failures stay quiet: the work keeps showing "Processing" and the next re-read tries again.
export default function useVerseWorkWatch({ verseId, works, recheck, refresh, enabled = true }) {
  const latest = useRef({ recheck, refresh });
  latest.current = { recheck, refresh };
  const verse = verseId == null ? '' : String(verseId);
  const [settled, setSettled] = useState({ verse: '', ids: NONE });
  const settledIds = settled.verse === verse ? settled.ids : NONE;
  const ids = enabled ? processingWorkIds(works).filter(id => !settledIds.has(id)) : [];
  const watched = ids.join(',');

  useEffect(() => {
    if (!enabled || !verse) return undefined;
    const stop = subscribeVerseWorks(verse, (event) => {
      if (event.reason === 'screened' && event.postId) {
        setSettled(prev => {
          const known = prev.verse === verse ? prev.ids : NONE;
          return known.has(event.postId) ? prev : { verse, ids: new Set([...known, event.postId]) };
        });
      }
      Promise.resolve().then(() => latest.current.refresh?.()).catch(() => { /* the list keeps what it shows */ });
    });
    // Contract S5. A poster's ring names its Verse; a member's ring comes on this Verse's own topic.
    const own = subscribeToPostPublication({ onChanged: (data) => {
      if (data?.verseId != null && String(data.verseId) === verse) notifyVerseWorkScreened(verse, data.postId ?? null);
    } });
    const feed = subscribeToVerseFeed({ verseId: verse, onChanged: (data) => notifyVerseWorkScreened(verse, data?.postId ?? null) });
    return () => { stop(); own.unsubscribe(); feed.unsubscribe(); };
  }, [enabled, verse]);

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
