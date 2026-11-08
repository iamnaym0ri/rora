import { useEffect, useRef } from 'react';
import { createRemoteAudioPlayback } from '../lib/remoteAudioPlayback.js';
import { DEFAULT_CALL_VOLUME } from '../lib/callAudioLevels.js';

export default function RemoteAudioRenderer({ room, deafened = false, outputVolume = DEFAULT_CALL_VOLUME, participantVolumes, mutedParticipants, onAutoplayBlocked, onAutoplayOk, onError }) {
  const container = useRef(null), playback = useRef(null);
  const settings = useRef(null), callbacks = useRef(null);
  useEffect(() => {
    callbacks.current = { onAutoplayBlocked, onAutoplayOk, onError };
    settings.current = { output: outputVolume, people: participantVolumes, muted: mutedParticipants, deafened };
    if (playback.current?.room === room) playback.current.owned.update(settings.current);
  }, [room, outputVolume, participantVolumes, mutedParticipants, deafened, onAutoplayBlocked, onAutoplayOk, onError]);
  useEffect(() => {
    if (!room) return undefined;
    const owned = createRemoteAudioPlayback({ room, container: container.current, settings: settings.current,
      onAutoplayBlocked: () => callbacks.current?.onAutoplayBlocked?.(),
      onAutoplayOk: () => callbacks.current?.onAutoplayOk?.(), onError: () => callbacks.current?.onError?.() });
    playback.current = { room, owned };
    return () => { owned.dispose(); if (playback.current?.owned === owned) playback.current = null; };
  }, [room]);
  return <div ref={container} style={{ display: 'none' }} aria-hidden="true" />;
}
