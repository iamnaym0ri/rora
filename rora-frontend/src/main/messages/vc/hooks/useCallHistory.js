import { useEffect, useRef, useState } from 'react';
import axios from '../../../../axios.jsx';
import { nativeSessionBoundary } from '../../../../platform/sessionBoundary.js';
import { callCard } from '../lib/callLifecycle.js';
import { isMediaActive, observeMediaActivity } from '../../../../platform/mediaLifecycle.js';

export default function useCallHistory(target, enabled, revision, account) {
  const key = JSON.stringify([account, target]), epoch = useRef(0);
  const [state, setState] = useState({ key, cards: [], more: false, pages: 1, error: '', busy: false });
  const owned = String(nativeSessionBoundary.account()) === String(account);
  useEffect(() => nativeSessionBoundary.onReset(() => {
    epoch.current++;
    setState({ key, cards: [], more: false, pages: 1, error: '', busy: false });
  }), [key]);
  const pages = state.key === key ? state.pages : 1;
  useEffect(() => {
    const ticket = ++epoch.current, generation = nativeSessionBoundary.capture();
    let live = true, running = false, resume = false, timer, controller;
    const current = () => live && epoch.current === ticket && nativeSessionBoundary.current(generation)
      && String(nativeSessionBoundary.account()) === String(account);
    const query = JSON.parse(key)[1];
    setState(old => old.key === key ? old : { key, cards: [], more: false, pages: 1, error: '', busy: false });
    if (!owned || !enabled || !query?.threadId) return;
    const read = async () => {
      clearTimeout(timer);
      if (!current() || running || document.visibilityState === 'hidden' || !isMediaActive()) return;
      running = true; controller = new AbortController(); setState(old => ({ ...old, busy: true }));
      let delay = 60000 * pages;
      try {
        const cards = new Map(); let before, more = false;
        for (let page = 0; page < pages; page++) {
          const { data } = await axios.get('/rora/main/calls/history', { signal: controller.signal, params: { ...query, limit: 30, ...(before ? { before } : {}) } });
          if (!current() || controller.signal.aborted) return;
          if (data?.available !== true || !Array.isArray(data.calls) || !data.pagination) throw Error('Unavailable history');
          for (const row of data.calls) { const card = callCard(row, query); if (!card) throw Error('Invalid card'); cards.set(card.sessionId, card); }
          more = data.pagination.hasMore === true;
          const next = data.pagination.nextBefore;
          if (more && (typeof next !== 'string' || !next || next === before)) throw Error('Invalid history cursor');
          before = next; if (!more) break;
        }
        // Keep joinable/ending cards fresh; completed history is stable. Local
        // call transitions also refresh immediately through historyRevision.
        if ([...cards.values()].some(card => card.status === 'active')) delay = 15000 * pages;
        setState({ key, cards: [...cards.values()], more, pages, error: '', busy: false });
      } catch (error) {
        if (controller.signal.aborted) return;
        if (current()) setState(old => ({ ...old, key, cards: [401, 403].includes(error?.response?.status) ? [] : old.cards,
          busy: false, error: 'Call history is unavailable. Try again.', more: false }));
      } finally {
        running = false;
        if (current()) {
          setState(old => ({ ...old, busy: false }));
          if (isMediaActive() && document.visibilityState !== 'hidden') timer = setTimeout(read, resume ? 0 : delay);
        }
        resume = false;
      }
    };
    const visibility = () => {
      if (document.visibilityState === 'hidden' || !isMediaActive()) { clearTimeout(timer); controller?.abort(); }
      else if (running) resume = true;
      else void read();
    };
    const stopActivity = observeMediaActivity(visibility);
    document.addEventListener('visibilitychange', visibility);
    return () => { live = false; stopActivity(); clearTimeout(timer); controller?.abort(); document.removeEventListener('visibilitychange', visibility); };
  }, [key, enabled, pages, revision, owned, account]);
  const visible = state.key === key && enabled && owned ? state : { cards: [], more: false, error: '', busy: false };
  return { ...visible, cards: visible.error ? visible.cards.map(card => ({ ...card, canJoin: false })) : visible.cards,
    more: visible.more && !visible.busy, loadMore: () => setState(old => ({ ...old, pages: old.pages + 1 })) };
}
