import { useEffect, useRef, useState } from 'react';
import axios from '../../../../axios.jsx';
import { nativeSessionBoundary } from '../../../../platform/sessionBoundary.js';
import { callCard } from '../lib/callLifecycle.js';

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
    let live = true, running = false, timer;
    const current = () => live && epoch.current === ticket && nativeSessionBoundary.current(generation)
      && String(nativeSessionBoundary.account()) === String(account);
    const query = JSON.parse(key)[1];
    setState(old => old.key === key ? old : { key, cards: [], more: false, pages: 1, error: '', busy: false });
    if (!owned || !enabled || !query?.threadId) return;
    const read = async () => {
      clearTimeout(timer);
      if (!current() || running || document.visibilityState === 'hidden') return;
      running = true; setState(old => ({ ...old, busy: true }));
      let delay = 10000 * pages;
      try {
        const cards = new Map(); let before, more = false;
        for (let page = 0; page < pages; page++) {
          const { data } = await axios.get('/rora/main/calls/history', { params: { ...query, limit: 30, ...(before ? { before } : {}) } });
          if (!current()) return;
          if (data?.available !== true || !Array.isArray(data.calls) || !data.pagination) throw Error('Unavailable history');
          for (const row of data.calls) { const card = callCard(row, query); if (!card) throw Error('Invalid card'); cards.set(card.sessionId, card); }
          more = data.pagination.hasMore === true;
          const next = data.pagination.nextBefore;
          if (more && (typeof next !== 'string' || !next || next === before)) throw Error('Invalid history cursor');
          before = next; if (!more) break;
        }
        setState({ key, cards: [...cards.values()], more, pages, error: '', busy: false });
      } catch (error) {
        delay = 30000 * pages;
        if (current()) setState(old => ({ ...old, key, cards: [401, 403].includes(error?.response?.status) ? [] : old.cards,
          busy: false, error: 'Call history is unavailable. Try again.', more: false }));
      } finally {
        running = false;
        if (current()) timer = setTimeout(read, delay);
      }
    };
    void read(); document.addEventListener('visibilitychange', read);
    return () => { live = false; clearTimeout(timer); document.removeEventListener('visibilitychange', read); };
  }, [key, enabled, pages, revision, owned, account]);
  const visible = state.key === key && enabled && owned ? state : { cards: [], more: false, error: '', busy: false };
  return { ...visible, cards: visible.error ? visible.cards.map(card => ({ ...card, canJoin: false })) : visible.cards,
    more: visible.more && !visible.busy, loadMore: () => setState(old => ({ ...old, pages: old.pages + 1 })) };
}
