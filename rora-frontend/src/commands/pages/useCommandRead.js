import { useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AuthContext } from '../../authContext.js';
import useBackgroundRefresh from '../../components/discussion/useBackgroundRefresh.js';

// One read owner per page. Warm reads keep the live page; authority loss removes it.
export default function useCommandRead(key, read, enabled = true, paused = false) {
  const { user } = useContext(AuthContext) || {};
  const scope = `${user?.id}:${key}`;
  const latest = useRef(read); latest.current = read;
  const generation = useRef(0);
  const current = useRef(null);
  const [reading, setReading] = useState(false);
  const [entry, setEntry] = useState({ scope, data: null, state: 'loading' });
  const load = useCallback(async () => {
    if (!enabled || current.current) return null;
    const request = { scope, generation: generation.current, controller: new AbortController() };
    current.current = request;
    setReading(true);
    try {
      const data = await latest.current({ signal: request.controller.signal });
      if (request.generation !== generation.current) return null;
      if (!data || data.available === false) throw new Error('unavailable');
      setEntry({ scope, data, state: 'ready' });
      return data;
    } catch (error) {
      if (request.generation !== generation.current) return null;
      const denied = [401, 403, 404].includes(error?.response?.status);
      setEntry(prior => ({ scope, data: denied || prior.scope !== scope ? null : prior.data, state: denied ? 'denied' : 'error' }));
      return null;
    } finally { if (current.current === request) { current.current = null; setReading(false); } }
  }, [enabled, scope]);
  useEffect(() => {
    generation.current += 1; current.current?.controller.abort(); current.current = null;
    setEntry({ scope, data: null, state: enabled ? 'loading' : 'denied' });
    void load();
    return () => { generation.current += 1; current.current?.controller.abort(); current.current = null; };
  }, [enabled, scope, load]);
  useBackgroundRefresh(load, enabled && !paused && entry.state !== 'denied');
  const deny = useCallback(() => {
    generation.current += 1; current.current?.controller.abort(); current.current = null;
    setEntry({ scope, data: null, state: 'denied' });
    setReading(false);
  }, [scope]);
  return { ...(entry.scope === scope && enabled ? entry : { data: null, state: enabled ? 'loading' : 'denied' }), load, deny, reading };
}
