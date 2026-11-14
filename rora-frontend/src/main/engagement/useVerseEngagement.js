import { useCallback, useContext, useRef, useSyncExternalStore } from 'react';
import axios from '../../axios.jsx';
import { nativeSessionBoundary } from '../../platform/sessionBoundary.js';
import { MainContext } from '../MainContext.jsx';
import { VerseEngagementStore } from './verseEngagementStore.js';
import useBackgroundRefresh from '../../components/discussion/useBackgroundRefresh.js';
import { visibleVerseEngagement } from './visibleVerseEngagement.js';

const stores = new Map();
nativeSessionBoundary.onReset(() => { stores.forEach(store => store.dispose()); stores.clear(); });
export function refreshVerseEngagement(id) { stores.forEach(store => store.refresh(id)); }
function viewerStore(accountId) {
  const key = `${nativeSessionBoundary.capture()}:${accountId || ''}`;
  if (!stores.has(key)) stores.set(key, new VerseEngagementStore(axios));
  return stores.get(key);
}
// `options.want` (2.2.18 item 21): true only ever likes (a double tap), false only ever unlikes.
export async function likeVerseEngagement(accountId, verseId, options = {}) {
  if (!accountId || !verseId) return null;
  const store = viewerStore(accountId);
  if (!store.snapshot(verseId)?.item) await store.read([String(verseId)]);
  const result = await store.like(verseId, options);
  return { result, item: store.snapshot(verseId)?.item };
}
export default function useVerseEngagement(verseId, accountId, { overlay = false } = {}) {
  const context = useContext(MainContext);
  const viewer = accountId ?? context?.user?.id;
  const store = viewerStore(viewer), id = String(verseId || '');
  const activityRef = useRef(null);
  const visible = useCallback(() => overlay || visibleVerseEngagement(activityRef.current), [overlay]);
  const subscribe = useCallback(listener => viewer && id ? store.subscribe(id, listener, visible) : () => {}, [store, id, viewer, visible]);
  const snapshot = useCallback(() => store.snapshot(id), [store, id]);
  const state = useSyncExternalStore(subscribe, snapshot, snapshot);
  useBackgroundRefresh(() => store.refresh(id, { quiet: true, visibleOnly: true }), Boolean(viewer && id));
  return { ...state, activityRef, like: (options) => store.like(id, options), refresh: () => store.refresh(id) };
}
