import { useEffect, useMemo, useSyncExternalStore } from "react";
import { App } from '@capacitor/app';
import axios from "../../axios.jsx";
import { subscribeToMessageSignals } from "../lib/roraRealtimeAdapter.js";
import { nativeSessionBoundary as boundary } from '../../platform/sessionBoundary.js';
import { isNativeTrial } from '../../platform/native.js';
import { EMPTY_UNREAD, MessageUnreadStore } from './lib/unreadCounts.js';

export const MESSAGES_READ_EVENT = "rora:messages-read";
export function announceMessagesRead() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(MESSAGES_READ_EVENT));
}

// MainShell and the two Messages rails observe the same request, timer and
// realtime subscription. Signals trigger a read, never a guessed increment.
const stores = new Map();
boundary.onReset(() => { stores.forEach(store => { store.stop?.(); store.dispose(); }); stores.clear(); });
function storeFor(userId) {
  const generation = boundary.capture(), key = `${generation}:${userId}`;
  if (!stores.has(key)) {
    const store = new MessageUnreadStore((...args) => axios.get(...args),
      () => boundary.current(generation) && String(boundary.account()) === String(userId),
      () => document.visibilityState !== 'hidden' && store.active !== false);
    store.users = 0; stores.set(key, store);
  }
  return stores.get(key);
}
function start(store) {
  store.active = true;
  let retired = false, nativeListener;
  const removeNativeListener = listener => { if (listener) void listener.remove().catch(() => {}); };
  const refresh = () => { void store.refresh(); };
  const sub = subscribeToMessageSignals({ onSignal: refresh });
  const timer = setInterval(refresh, 90000);
  window.addEventListener(MESSAGES_READ_EVENT, refresh);
  window.addEventListener('focus', refresh);
  document.addEventListener('visibilitychange', refresh);
  if (isNativeTrial()) void App.addListener('appStateChange', ({ isActive }) => {
    if (retired) return;
    store.active = isActive; if (isActive) refresh();
  }).then(listener => { if (retired) removeNativeListener(listener); else nativeListener = listener; }).catch(() => {});
  store.stop = () => {
    if (retired) return;
    retired = true; store.active = false; store.invalidate(); sub.unsubscribe(); clearInterval(timer); removeNativeListener(nativeListener);
    window.removeEventListener(MESSAGES_READ_EVENT, refresh); window.removeEventListener('focus', refresh);
    document.removeEventListener('visibilitychange', refresh);
  };
  refresh();
}
const idleSubscribe = () => () => {};
const idleSnapshot = () => EMPTY_UNREAD;
export default function useMessagesUnread({ enabled = true, userId = null } = {}) {
  const store = useMemo(() => enabled && userId != null ? storeFor(userId) : null, [enabled, userId]);
  const counts = useSyncExternalStore(store?.subscribe || idleSubscribe, store?.snapshot || idleSnapshot, idleSnapshot);
  useEffect(() => {
    if (!store) return undefined;
    if (store.users++ === 0) start(store);
    return () => { if (--store.users === 0) store.stop?.(); };
  }, [store]);
  return { ...counts, refreshMessagesUnread: () => store?.refresh() };
}
