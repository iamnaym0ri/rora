import { useEffect, useRef } from 'react';
import { App } from '@capacitor/app';
import axios from '../../axios.jsx';
import { isNativeTrial } from '../../platform/native.js';
import { recoveryOwner } from '../../platform/browserRecovery.js';
import useBackgroundRefresh from '../../components/discussion/useBackgroundRefresh.js';
import { verseStatsHub } from '../../verses/useVerseLiveStats.js';
import {
  COUNTS_POLL_MS,
  POST_COUNTS_RELEASE,
  countReadDue,
  createVisibleCountsReader,
  liveStatsVerseIds,
  visibleCountPostIds,
  visibleCountPosts,
} from './postCounts.js';

// List 04 item 3 (owner, 23 Nov): the counts on screen follow their Verses' live stats (postCounts.js has the rules).
// The hub's events reach the cards through postStatsLink (applyLiveCounts), as they already did for an open post.
const SYNC_DELAY_MS = 250;

export default function useVisiblePostCounts({ rootRef, accountId, scopeKey, capture, apply, enabled = POST_COUNTS_RELEASE.enabled, liveStats = true }) {
  const latest = useRef({ capture, apply }); latest.current = { capture, apply };
  const reader = useRef(null);
  // When each post's counts were last read (a covered Verse's posts are read again only when the fallback is due).
  const lastRead = useRef(new Map());
  useEffect(() => {
    if (!enabled || !accountId) return undefined;
    const owner = recoveryOwner(accountId);
    let active = true, retired = false, listener;
    lastRead.current = new Map();
    const due = (ids, reason) => {
      const now = Date.now();
      const verseOf = new Map(visibleCountPosts(rootRef.current).map(post => [post.postId, post.verseId]));
      const picked = reason !== 'interval' ? ids : ids.filter(id => {
        const verse = verseOf.get(id);
        return countReadDue({ covered: Boolean(liveStats && verse && verseStatsHub.covering(verse)), lastReadAt: lastRead.current.get(id) ?? null, now });
      });
      for (const id of picked) lastRead.current.set(id, now);
      if (lastRead.current.size > 400) for (const id of [...lastRead.current.keys()].slice(0, 200)) lastRead.current.delete(id);
      return picked;
    };
    const makeReader = () => createVisibleCountsReader({
      get: (url, config) => axios.get(url, config),
      current: () => !retired && active && owner() && document.visibilityState !== 'hidden',
      visibleIds: () => visibleCountPostIds(rootRef.current),
      capture: () => latest.current.capture(),
      apply: (items, snapshot) => latest.current.apply(items, snapshot),
      due,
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
  }, [accountId, scopeKey, enabled, rootRef, liveStats]);

  // The Verses of the posts on screen, subscribed through the shared hub (one subscription per Verse for every
  // consumer, so each hears the confirm) and dropped when they leave the screen. A reconnect or a return to the front
  // re-reads what is shown (the hub throttles it per Verse; reads never overlap).
  useEffect(() => {
    if (!enabled || !accountId || !liveStats) return undefined;
    const attached = new Map();
    let timer = 0, retired = false, refreshTimer = 0;
    const refreshShown = () => {
      if (refreshTimer) return;
      refreshTimer = setTimeout(() => { refreshTimer = 0; if (!retired) void reader.current?.read('resync'); }, SYNC_DELAY_MS);
    };
    const sync = () => {
      timer = 0;
      if (retired) return;
      const wanted = liveStatsVerseIds(visibleCountPosts(rootRef.current));
      for (const [id, detach] of attached) if (!wanted.includes(id)) { detach(); attached.delete(id); }
      for (const id of wanted) if (!attached.has(id)) attached.set(id, verseStatsHub.attach(id, { refreshShown }));
    };
    const schedule = () => { if (!timer && !retired) timer = setTimeout(sync, SYNC_DELAY_MS); };
    sync();
    document.addEventListener('scroll', schedule, { capture: true, passive: true });
    window.addEventListener('resize', schedule);
    const observer = typeof MutationObserver === 'function' ? new MutationObserver(schedule) : null;
    if (rootRef.current) observer?.observe(rootRef.current, { childList: true, subtree: true });
    const tick = setInterval(schedule, COUNTS_POLL_MS);
    return () => {
      retired = true;
      clearTimeout(timer); clearTimeout(refreshTimer); clearInterval(tick);
      observer?.disconnect();
      document.removeEventListener('scroll', schedule, { capture: true });
      window.removeEventListener('resize', schedule);
      for (const detach of attached.values()) detach();
      attached.clear();
    };
  }, [accountId, enabled, liveStats, rootRef]);

  useBackgroundRefresh(event => reader.current?.read(event?.reason || 'interval'), enabled && Boolean(accountId), COUNTS_POLL_MS);
}
