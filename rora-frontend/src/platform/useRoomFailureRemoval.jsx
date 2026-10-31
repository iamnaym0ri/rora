import { useEffect, useRef, useState } from 'react';
import axios from '../axios.jsx';
import { recoveryOwner } from './browserRecovery.js';
import { nativeMessageUuid, removeFailedRoom, ROOM_REMOVAL_UNKNOWN } from './roomFailureRemoval.js';
import './nativeDmFailureRecovery.css';

export default function useRoomFailureRemoval({ enabled, account, self, target, refresh }) {
  const identity = JSON.stringify([enabled, account, self, target]);
  const active = useRef(identity); active.current = identity;
  const mounted = useRef(true), flights = useRef(new Set()), latestRefresh = useRef(refresh);
  latestRefresh.current = refresh;
  const [busy, setBusy] = useState(new Set()), [notice, setNotice] = useState(null);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const remove = async sourceId => {
    const owned = recoveryOwner(account), started = identity, flight = `${identity}:${sourceId}`;
    const current = () => enabled && owned() && mounted.current && active.current === started;
    if (!current() || flights.current.has(flight)) return;
    flights.current.add(flight); setBusy(previous => new Set(previous).add(flight)); setNotice(null);
    try {
      if (await removeFailedRoom({ http: axios, target, sourceId, self: Number(self), current }) && current()) await latestRefresh.current?.();
    } catch {
      if (current()) setNotice({ identity, sourceId, text: ROOM_REMOVAL_UNKNOWN });
    } finally {
      flights.current.delete(flight);
      if (mounted.current) setBusy(previous => { const next = new Set(previous); next.delete(flight); return next; });
    }
  };
  return message => <div className="verse-dm-failure" data-room-failed={message.id}>
    {message.content && message.content !== '[attachment]' ? <p>{message.content}</p> : null}
    <p role="status">Couldn't be sent</p>
    {enabled && nativeMessageUuid(message.id) && <div><button type="button" disabled={busy.has(`${identity}:${message.id}`)}
      onClick={event => { event.stopPropagation(); void remove(String(message.id)); }}>Remove</button></div>}
    {notice?.identity === identity && notice.sourceId === String(message.id) && <p role="status">{notice.text}</p>}
  </div>;
}
