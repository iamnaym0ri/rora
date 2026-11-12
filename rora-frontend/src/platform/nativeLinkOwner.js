import { createLinkDeliveryGuard, isBrowserShare } from './linkDelivery.js';

// One owner per web document. A bridge remount is not another OS tap and the
// launch URL is a snapshot, not a consumable native queue. Nothing is persisted.
// `onOAuthReturn` (release 2.2.16): told the moment a provider return is received, before it waits in the queue for
// the bridge, so Android's browser-closed signal (which arrives ~40 ms earlier) never cancels an attempt whose
// return is already here.
export function createNativeLinkOwner({ siteOrigin, linkOrigins = [], now = Date.now, token = () => crypto.randomUUID(), timeoutMs = 20000, onOAuthReturn = null } = {}) {
  const accept = createLinkDeliveryGuard({ siteOrigin, linkOrigins, now });
  const observers = new Set(), events = new Set(), queue = [];
  let started = false, timer, snapshot = { bootstrapping: true, pending: null };
  const publish = value => { snapshot = value; for (const fn of observers) fn(); };
  const pending = value => { clearTimeout(timer); publish({ ...snapshot, pending: value }); };
  const fail = (key, message = 'This shared item could not be opened. Try again.') => {
    if (snapshot.pending?.token === key) pending({ ...snapshot.pending, error: message });
  };
  const arm = key => { timer = setTimeout(() => fail(key, 'This shared item is taking too long to open. Try again.'), timeoutMs); timer.unref?.(); };
  const receive = (url, source = 'event') => {
    if (source === 'launch' && events.has(url)) return;
    if (source === 'event') { if (events.size >= 20) events.delete(events.values().next().value); events.add(url); }
    const delivery = accept(url);
    if (!delivery) return;
    if (delivery.kind === 'oauth') { try { onOAuthReturn?.(delivery.value); } catch { /* the queue still delivers it */ } }
    const match = delivery.path && !isBrowserShare(delivery.path, siteOrigin) && /^\/s\/(post|verse-post|verse|profile)\/([^/?#]+)/.exec(delivery.path);
    const route = delivery.path && new URL(delivery.path, siteOrigin);
    const feedPost = route && /^\/main\/feed\/?$/.test(route.pathname) && route.searchParams.get('post');
    if (match || feedPost) {
      const type = match?.[1] || 'post', id = decodeURIComponent(match?.[2] || feedPost);
      if (snapshot.pending?.type === type && snapshot.pending.id === id && !snapshot.pending.error) return;
      const next = { token: token(), type, id, path: feedPost ? `/s/post/${id}` : delivery.path, account: null, error: null };
      pending(next);
    } else { queue.push(delivery); publish({ ...snapshot }); }
  };
  return {
    getSnapshot: () => snapshot,
    subscribe(fn) { observers.add(fn); return () => observers.delete(fn); },
    receive,
    start(app) {
      if (started) return;
      started = true;
      // Register first: Capacitor drains any retained cold event here.
      void Promise.resolve(app.addListener('appUrlOpen', ({ url }) => receive(url))).then(() => app.getLaunchUrl())
        .then(result => { if (result?.url) receive(result.url, 'launch'); })
        .catch(() => {})
        .finally(() => publish({ ...snapshot, bootstrapping: false }));
    },
    take: () => queue.shift(),
    bind(key, account) {
      if (snapshot.pending?.token !== key) return false;
      if (snapshot.pending.account && snapshot.pending.account !== String(account)) { fail(key, 'Your session changed. Open this link again.'); return false; }
      if (snapshot.pending.account === null) arm(key);
      if (snapshot.pending.account !== String(account)) publish({ ...snapshot, pending: { ...snapshot.pending, account: String(account) } });
      return true;
    },
    ready(detail, account) {
      const current = snapshot.pending;
      if (!current || current.error || detail.token !== current.token || current.account !== String(account) || detail.type !== current.type) return false;
      if (![String(detail.id), String(detail.username)].includes(current.id)) return false;
      if (detail.error) fail(current.token, detail.error); else pending(null);
      return true;
    },
    fail,
    retry() {
      const current = snapshot.pending;
      if (!current) return;
      const next = { ...current, token: token(), error: null, account: null };
      pending(next);
    },
    close: () => pending(null),
    sessionChanged(previous, next) { if (previous && String(previous) !== String(next)) { queue.length = 0; if (snapshot.pending) fail(snapshot.pending.token, 'Your session changed. Open this link again.'); } },
  };
}
