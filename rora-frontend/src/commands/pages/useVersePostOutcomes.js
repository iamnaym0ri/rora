import { useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AuthContext } from '../../authContext.js';
import axios from '../../axios.jsx';
import useBackgroundRefresh from '../../components/discussion/useBackgroundRefresh.js';
import { appendVersePostOutcomes, readVersePostOutcomes } from './versePostOutcomes.js';

export default function useVersePostOutcomes(verseId, enabled) {
  const { user } = useContext(AuthContext) || {};
  const scope = `${user?.id}:${verseId}`;
  const generation = useRef(0), flight = useRef(null), latest = useRef(null);
  const [entry, setEntry] = useState({ scope, state: 'loading', entries: [], nextCursor: null });
  latest.current = entry;
  const [reading, setReading] = useState(false);
  const load = useCallback(async (append = false) => {
    if (!enabled || flight.current) return null;
    const prior = latest.current;
    const cursor = append && prior.scope === scope ? prior.nextCursor : null;
    if (append && !cursor) return null;
    const request = { generation: generation.current, controller: new AbortController() };
    flight.current = request; setReading(true);
    try {
      const page = await readVersePostOutcomes(axios, verseId, cursor, request.controller.signal);
      if (request.generation !== generation.current) return null;
      const next = { scope, state: 'ready', nextCursor: page.nextCursor,
        entries: appendVersePostOutcomes(append ? prior.entries : [], page.entries) };
      latest.current = next; setEntry(next); return page;
    } catch (error) {
      if (request.generation !== generation.current) return null;
      const denied = [401, 403, 404].includes(error?.response?.status);
      const next = { scope, state: denied ? 'denied' : 'error',
        entries: denied || prior.scope !== scope ? [] : prior.entries,
        nextCursor: denied || prior.scope !== scope ? null : prior.nextCursor };
      latest.current = next; setEntry(next); return null;
    } finally {
      if (flight.current === request) { flight.current = null; setReading(false); }
    }
  }, [enabled, scope, verseId]);
  useEffect(() => {
    const epochs = generation, requests = flight;
    epochs.current++; requests.current?.controller.abort(); requests.current = null;
    const next = { scope, state: enabled ? 'loading' : 'denied', entries: [], nextCursor: null };
    latest.current = next; setEntry(next); setReading(false); void load();
    return () => { epochs.current++; requests.current?.controller.abort(); requests.current = null; };
  }, [scope, enabled, load]);
  const refresh = useCallback(() => load(false), [load]);
  useBackgroundRefresh(refresh, enabled && entry.state !== 'denied');
  return { ...(entry.scope === scope && enabled ? entry : { state: enabled ? 'loading' : 'denied', entries: [], nextCursor: null }),
    reading, refresh, loadMore: () => load(true) };
}
