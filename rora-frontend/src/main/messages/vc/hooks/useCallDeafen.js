import { useCallback, useEffect, useRef, useState } from 'react';
import { RoomEvent } from 'livekit-client';
import { CALL_STATE_TOPIC, encodeCallState, readCallState } from '../lib/callState.js';
import { takeCallMediaLock } from '../lib/callMediaLock.js';

export default function useCallDeafen(room) {
  const owner = useRef(null);
  const [state, setState] = useState({ deafened: false, busy: false, error: '', peers: new Map() });
  useEffect(() => {
    const session = { room, seq: 0, deafened: false, busy: false, peers: new Map(), live: true };
    owner.current = session;
    const paint = error => { if (session.live) setState({ deafened: session.deafened, busy: session.busy, peers: new Map(session.peers), error: error || '' }); };
    const publish = async () => {
      if (!session.live || !room?.localParticipant?.sid) return;
      try { await room.localParticipant.publishData(encodeCallState(session.seq++, session.deafened), { reliable: true, topic: CALL_STATE_TOPIC }); }
      // No banner (owner, 9 Nov 2026): deafen works on this phone either way,
      // and the state is sent again on the next change or reconnect.
      catch { /* Others may briefly see the previous deafen state. */ }
    };
    session.paint = paint; session.publish = publish; paint();
    if (!room) return () => { session.live = false; };
    const data = (payload, sender, _kind, topic) => {
      const next = readCallState(payload, topic, sender, room, session.peers.get(sender?.sid)?.seq ?? -1);
      if (next) { session.peers.set(sender.sid, next); paint(); }
    };
    const departed = participant => { session.peers.delete(participant.sid); paint(); };
    const reconcile = () => {
      const current = new Set([...room.remoteParticipants.values()].map(p => p.sid));
      for (const sid of session.peers.keys()) if (!current.has(sid)) session.peers.delete(sid);
      paint(); void publish();
    };
    room.on(RoomEvent.DataReceived, data);
    room.on(RoomEvent.ParticipantDisconnected, departed);
    room.on(RoomEvent.ParticipantConnected, reconcile);
    room.on(RoomEvent.Reconnected, reconcile);
    room.on(RoomEvent.Connected, reconcile);
    if (room.state === 'connected') void publish();
    return () => {
      session.live = false;
      room.off(RoomEvent.DataReceived, data); room.off(RoomEvent.ParticipantDisconnected, departed);
      room.off(RoomEvent.ParticipantConnected, reconcile); room.off(RoomEvent.Reconnected, reconcile); room.off(RoomEvent.Connected, reconcile);
    };
  }, [room]);
  const toggle = useCallback(async () => {
    const session = owner.current;
    if (!session?.live || !session.room?.localParticipant || session.busy) return;
    const release = takeCallMediaLock(session.room);
    if (!release) { session.paint('Wait for the microphone change to finish.'); return; }
    session.busy = true; session.paint();
    const next = !session.deafened;
    try {
      if (next) {
        await session.room.localParticipant.setMicrophoneEnabled(false);
        if (!session.live) return;
        if (session.room.localParticipant.isMicrophoneEnabled) throw new Error('The microphone could not be muted.');
      }
      if (!session.live) return;
      session.deafened = next; session.busy = false; session.paint();
      await session.publish();
      // Undeafen never enables the microphone; that requires a separate user action.
    } catch {
      if (session.live) { session.busy = false; session.paint('Could not deafen. Check the microphone control.'); }
    } finally { release(); }
  }, []);
  return { ...state, toggle };
}
