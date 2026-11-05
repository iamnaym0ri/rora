import { useEffect, useRef, useState } from 'react';
import { RoomEvent } from 'livekit-client';
import { createSharedCallTitle } from '../lib/sharedCallTitle.js';
export default function useSharedCallTitle(room, initial) {
  const controller = useRef(null), fallback = useRef(initial); fallback.current = initial;
  const [state, setState] = useState(null);
  useEffect(() => {
    if (!room) return;
    const session = createSharedCallTitle({ room, initial: fallback.current, changed: title => setState({ room, title }) });
    controller.current = session;
    room.on(RoomEvent.DataReceived, session.receive);
    room.on(RoomEvent.ParticipantConnected, session.sync);
    room.on(RoomEvent.Reconnected, session.sync);
    session.sync();
    return () => {
      session.dispose(); controller.current = null;
      room.off(RoomEvent.DataReceived, session.receive); room.off(RoomEvent.ParticipantConnected, session.sync); room.off(RoomEvent.Reconnected, session.sync);
    };
  }, [room]);
  return { title: state?.room === room ? state.title : initial, rename: value => {
    if (!controller.current) return Promise.reject(Error('Call unavailable'));
    return controller.current.rename(value);
  } };
}
