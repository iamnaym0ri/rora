import { RoomEvent } from 'livekit-client';
import { isRemoteAudioTrack } from './vcTracks.js';
import { callAudioKey, remoteCallVolume } from './callAudioLevels.js';

// Owns subscribed remote playback, never a sender's capture or published track.
export function createRemoteAudioPlayback({ room, container, settings = {}, onAutoplayOk, onAutoplayBlocked, onError, createElement = () => document.createElement('audio') }) {
  const entries = new Map();
  let current = settings, live = true;
  const playbackStatus = playing => {
    if (!live) return;
    if (playing === false) onAutoplayBlocked?.(); else onAutoplayOk?.();
  };
  const detach = track => {
    const entry = entries.get(track?.sid);
    if (!entry || entry.track !== track) return;
    entries.delete(track.sid);
    try { entry.track.detach(entry.el); } catch { /* Already detached by provider. */ }
    try { entry.el.pause(); } catch { /* Already stopped. */ }
    entry.el.remove();
  };
  const apply = entry => {
    try {
      const volume = remoteCallVolume(current, entry.key);
      entry.track.setVolume(volume);
      // LiveKit mutes its HTML element while WebAudio carries the sound.
      entry.el.muted = Boolean(room.options?.webAudioMix) || volume === 0;
    } catch { detach(entry.track); onError?.(); }
  };
  const attach = (track, _publication, participant) => {
    if (!live || !isRemoteAudioTrack(track) || participant?.isLocal) return;
    const owner = [...room.remoteParticipants.values()].find(person => person === participant);
    if (!owner) return;
    if (entries.get(track.sid)?.track === track) return;
    if (entries.has(track.sid)) detach(entries.get(track.sid).track);
    const el = createElement();
    el.autoplay = true; el.playsInline = true; el.muted = true; el.volume = 0;
    const entry = { track, el, key: callAudioKey(owner) };
    entries.set(track.sid, entry);
    try {
      track.attach(el); container.appendChild(el); apply(entry);
      if (!entries.has(track.sid)) return;
      Promise.resolve(el.play()).then(() => {
        if (live && entries.get(track.sid) === entry) playbackStatus(room.canPlaybackAudio);
      }, () => {
        if (live && entries.get(track.sid) === entry) onAutoplayBlocked?.();
      });
    } catch { detach(track); onError?.(); }
  };
  const reconcile = () => {
    const present = new Set();
    for (const person of room.remoteParticipants.values()) {
      for (const pub of person.audioTrackPublications.values()) {
        if (pub.track && pub.isSubscribed) { present.add(pub.track); attach(pub.track, pub, person); }
      }
    }
    for (const entry of entries.values()) if (!present.has(entry.track)) detach(entry.track);
  };
  room.on(RoomEvent.TrackSubscribed, attach); room.on(RoomEvent.TrackUnsubscribed, detach);
  room.on(RoomEvent.ParticipantDisconnected, reconcile); room.on(RoomEvent.Reconnected, reconcile);
  room.on(RoomEvent.AudioPlaybackStatusChanged, playbackStatus);
  reconcile();
  if (room.canPlaybackAudio === false) playbackStatus(false);
  return {
    update(next) { if (live) { current = next; for (const entry of entries.values()) apply(entry); } },
    dispose() {
      live = false;
      room.off(RoomEvent.TrackSubscribed, attach); room.off(RoomEvent.TrackUnsubscribed, detach);
      room.off(RoomEvent.ParticipantDisconnected, reconcile); room.off(RoomEvent.Reconnected, reconcile);
      room.off(RoomEvent.AudioPlaybackStatusChanged, playbackStatus);
      for (const entry of entries.values()) detach(entry.track);
    },
  };
}
