import { useEffect, useRef, useState } from 'react';
import { RoomEvent, Track } from 'livekit-client';
import { clampCallVolume, DEFAULT_CALL_VOLUME } from '../lib/callAudioLevels.js';
import { createCallInputGain } from '../lib/callInputGain.js';
export default function useCallInputGain(room) {
  const session = useRef(null);
  const [state, setState] = useState({ room: null, level: DEFAULT_CALL_VOLUME, error: '' });
  useEffect(() => {
    if (!room) return;
    const current = { live: true, level: DEFAULT_CALL_VOLUME, attached: new Map(), queue: Promise.resolve() };
    session.current = current; setState({ room, level: DEFAULT_CALL_VOLUME, error: '' });
    const sync = () => {
      current.queue = current.queue.then(async () => {
        if (!current.live) return;
        const track = room.localParticipant.getTrackPublication(Track.Source.Microphone)?.track;
        // Leave the SDK's raw microphone alone at unity. An unnecessary WebAudio
        // processor can replace a healthy iOS mic with a suspended-context track.
        // Only an explicit input-volume change needs the processing path.
        if (current.level === 1) {
          for (const [ownedTrack, processor] of current.attached) {
            if (ownedTrack.getProcessor() === processor) await ownedTrack.stopProcessor();
            else await processor.destroy();
            current.attached.delete(ownedTrack);
          }
          return;
        }
        if (!track || current.attached.has(track)) return;
        if (track.getProcessor()) throw Error('Microphone already has a processor');
        const processor = createCallInputGain(current.level);
        current.attached.set(track, processor);
        try { await track.setProcessor(processor); }
        catch (error) { current.attached.delete(track); await processor.destroy(); throw error; }
        if (!current.live && track.getProcessor() === processor) await track.stopProcessor();
      }).catch(() => { if (current.live) setState({ room, level: current.level, error: 'Input volume could not be applied.' }); });
    };
    current.sync = sync;
    sync(); room.on(RoomEvent.LocalTrackPublished, sync); room.on(RoomEvent.Reconnected, sync);
    return () => {
      current.live = false; session.current = null;
      room.off(RoomEvent.LocalTrackPublished, sync); room.off(RoomEvent.Reconnected, sync);
      void current.queue.then(async () => {
        for (const [track, processor] of current.attached) {
          if (track.getProcessor() === processor) await track.stopProcessor().catch(() => {});
          else await processor.destroy();
        }
      }).catch(() => {});
    };
  }, [room]);
  return { level: state.room === room ? state.level : DEFAULT_CALL_VOLUME, error: state.room === room ? state.error : '',
    set: value => {
      const current = session.current; if (!current?.live) return;
      current.level = clampCallVolume(value);
      current.attached.forEach(processor => processor.set(current.level));
      current.sync();
      setState(previous => ({ ...previous, room, level: current.level }));
    } };
}
