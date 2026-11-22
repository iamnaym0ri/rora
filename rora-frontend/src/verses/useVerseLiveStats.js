import { useEffect, useRef } from 'react';
import { App } from '@capacitor/app';
import axios from '../axios.jsx';
import { isNativeTrial } from '../platform/native.js';
import { nativeSessionBoundary as boundary } from '../platform/sessionBoundary.js';
import { realtimeStatus, subscribeToVerseStats } from '../main/lib/roraRealtimeAdapter.js';
import { publishPostStats, subscribePostStats } from '../main/feed/postStatsLink.js';
import { storeFor } from './versePostCountClient.js';
import { createVerseStatsHub, liveStatsCounts, liveStatsPatch, storeCountFields } from './verseLiveStats.js';
import { setVerseStatsCoverage } from './verseStatsCoverage.js';

// Refinement list 02 (owner, 22 Nov 2026): live stats in every recipe (verseLiveStats.js has the rules).
//
// Applying an event's counts is two writes, and both update what is on screen in place, with no read:
//   · postStatsLink (the patch every surface of the same post already takes: an open Showcase or Reader work, the
//     Joined feed's card and its open post);
//   · the shared per-post count store (Aesthetic's feed, post focus, profile and explore, and the block recipes'
//     counts).
// Own actions stay optimistic: a surface that just changed this post (a star, a like, a comment, a share, a save, a
// view) published it moments ago, so the event waits until that change has had OWN_WINDOW_MS to settle, then its
// absolute values win. The store does the same with its own bookkeeping (a field a write still owns is left alone,
// and the event is applied again once the write has settled).

const OWN_WINDOW_MS = 1500;
const OWNED_RETRY_MS = 250;
const OWNED_RETRY_LIMIT = 40;
const touched = new Map();
const deferred = new Map();
subscribePostStats((event) => {
  if (event?.source === 'live' || !event?.postId) return;
  touched.set(event.postId, Date.now());
  if (touched.size > 200) for (const [id, at] of touched) if (Date.now() - at > OWN_WINDOW_MS) touched.delete(id);
});

function observeWhenFree(store, postId, fields, attempt = 0) {
  const owned = Object.keys(fields).filter((field) => store.owned(postId, field));
  if (Object.keys(fields).length > owned.length) store.observe(postId, fields, store.stamp());
  if (!owned.length || attempt >= OWNED_RETRY_LIMIT) return;
  setTimeout(() => {
    if (!store.live()) return;
    observeWhenFree(store, postId, Object.fromEntries(owned.map((field) => [field, fields[field]])), attempt + 1);
  }, OWNED_RETRY_MS);
}

export function applyLiveCounts(postId, counts) {
  const account = boundary.account();
  if (account == null || !counts) return;
  const generation = boundary.capture();
  const store = storeFor(account);
  const fields = storeCountFields(counts);
  if (Object.keys(fields).length) observeWhenFree(store, postId, fields);
  const patch = liveStatsPatch(counts);
  const publish = () => {
    if (!boundary.current(generation)) return;
    publishPostStats(String(account), postId, patch, { source: 'live' });
  };
  clearTimeout(deferred.get(postId));
  deferred.delete(postId);
  const wait = (touched.get(postId) || 0) + OWN_WINDOW_MS - Date.now();
  if (wait > 0) {
    deferred.set(postId, setTimeout(() => { deferred.delete(postId); publish(); }, wait));
    return;
  }
  publish();
}

// The one post read for an event without counts: the counts endpoint every surface's totals come from.
export async function readLiveCounts(postId) {
  const { data } = await axios.get('/rora/main/content/counts', { params: { postIds: postId }, timeout: 15000 });
  const item = (Array.isArray(data?.items) ? data.items : []).find((row) => String(row?.postId) === String(postId));
  return liveStatsCounts(item?.counts);
}

export const verseStatsHub = createVerseStatsHub({
  subscribe: (verseId, handlers) => subscribeToVerseStats({ verseId, ...handlers }),
  apply: applyLiveCounts,
  read: readLiveCounts,
  // What the count store shows (Aesthetic and the block recipes) is re-read with it; its read is visible posts only.
  refreshAll: () => {
    const account = boundary.account();
    if (account != null) void storeFor(account).read(Date.now(), { reason: 'resync' });
  },
  // List 03 part 2: on subscribe the shown counts are read once; from then on the 30 s count poll is a fallback.
  onConfirm: () => {
    const account = boundary.account();
    if (account != null) void storeFor(account).read(Date.now(), { reason: 'subscribe' });
  },
  connected: () => realtimeStatus()?.status === 'open',
});
setVerseStatsCoverage(() => verseStatsHub.covering());
boundary.onReset(() => {
  for (const timer of deferred.values()) clearTimeout(timer);
  deferred.clear();
  touched.clear();
});

let resumeInstalled = false;
function installResume() {
  if (resumeInstalled || typeof document === 'undefined') return;
  resumeInstalled = true;
  let hiddenAt = null;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') { hiddenAt = Date.now(); return; }
    if (hiddenAt != null) { hiddenAt = null; verseStatsHub.resume(); }
  });
  if (isNativeTrial()) {
    void App.addListener('appStateChange', ({ isActive }) => { if (isActive) verseStatsHub.resume(); }).catch(() => {});
  }
}

/**
 * Live stats for an open Verse. `refreshShown` re-reads what this consumer shows, quietly (a reconnect or a return
 * to the front); `onPost(event)` hears every applied change ({ postId, counts }) for this Verse.
 */
export default function useVerseLiveStats({ verseId, enabled = true, refreshShown, onPost } = {}) {
  const latest = useRef({ refreshShown, onPost });
  latest.current = { refreshShown, onPost };
  const id = verseId == null ? '' : String(verseId);
  useEffect(() => {
    if (!enabled || !id) return undefined;
    installResume();
    return verseStatsHub.attach(id, {
      refreshShown: () => latest.current.refreshShown?.(),
      onPost: (event) => latest.current.onPost?.(event),
    });
  }, [enabled, id]);
}
