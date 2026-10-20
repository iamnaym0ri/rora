import { useCallback, useContext, useSyncExternalStore } from 'react';
import axios from '../../axios.jsx';
import { nativeSessionBoundary } from '../../platform/sessionBoundary.js';
import { MainContext } from '../MainContext.jsx';
import { VerseEngagementStore } from './verseEngagementStore.js';

const stores = new Map();
nativeSessionBoundary.onReset(() => { stores.forEach(store => store.dispose()); stores.clear(); });
const refresh = () => { if (document.visibilityState !== 'hidden') stores.forEach(store => store.refreshVisible()); };
if (typeof window !== 'undefined') {
  window.addEventListener('focus', refresh);
  document.addEventListener('visibilitychange', refresh);
  window.setInterval(refresh, 45000);
}
export function refreshVerseEngagement(id) { stores.forEach(store => store.refresh(id)); }
function viewerStore(accountId) {
  const key = `${nativeSessionBoundary.capture()}:${accountId || ''}`;
  if (!stores.has(key)) stores.set(key, new VerseEngagementStore(axios));
  return stores.get(key);
}
export async function likeVerseEngagement(accountId, verseId) {
  if (!accountId || !verseId) return null;
  const store = viewerStore(accountId);
  if (!store.snapshot(verseId)?.item) await store.read([String(verseId)]);
  const result = await store.like(verseId);
  return { result, item: store.snapshot(verseId)?.item };
}
export default function useVerseEngagement(verseId, accountId) {
  const context = useContext(MainContext);
  const viewer = accountId ?? context?.user?.id;
  const store = viewerStore(viewer), id = String(verseId || '');
  const subscribe = useCallback(listener => viewer && id ? store.subscribe(id, listener) : () => {}, [store, id, viewer]);
  const snapshot = useCallback(() => store.snapshot(id), [store, id]);
  const state = useSyncExternalStore(subscribe, snapshot, snapshot);
  return { ...state, like: () => store.like(id), refresh: () => store.refresh(id) };
}
