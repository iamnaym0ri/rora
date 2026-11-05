import { useEffect, useRef, useState } from 'react';
import { callAvatarState } from './CallParticipantStatus.jsx';
import { DEFAULT_PFP_URL, normalizeAvatarSource } from '../../../utils/profileDefaults.js';

export function CallAvatar({ person, className = '', onFallback }) {
  return <img className={className} src={normalizeAvatarSource(person.avatar)} alt="" draggable="false" referrerPolicy="no-referrer"
    onError={event => { onFallback?.(); if (!event.currentTarget.src.endsWith(DEFAULT_PFP_URL)) event.currentTarget.src = DEFAULT_PFP_URL; }} />;
}

export default function CallPersonMedia({ person }) {
  const element = useRef(null);
  const [playing, setPlaying] = useState(false);
  const [timedOut, setTimedOut] = useState(false);
  const [failedAvatar, setFailedAvatar] = useState(null);
  const avatarSource = normalizeAvatarSource(person.avatar);
  const defaultAvatar = avatarSource === DEFAULT_PFP_URL || avatarSource.endsWith(DEFAULT_PFP_URL) || failedAvatar === avatarSource;
  const track = person.camOn ? person.videoTrack : null;
  const simulatedPlaying = person.camOn && person.previewVideo && !person.previewCameraFailed && !person.previewLoading;
  const waiting = person.camOn && !playing && !simulatedPlaying && !person.previewCameraFailed;
  useEffect(() => {
    setTimedOut(false);
    if (!waiting) return undefined;
    const timer = setTimeout(() => setTimedOut(true), 8000);
    return () => clearTimeout(timer);
  }, [waiting, track]);
  useEffect(() => {
    const node = element.current;
    setPlaying(false);
    if (!track || !node) return undefined;
    const stream = track.mediaStreamTrack;
    const unavailable = () => setPlaying(false);
    const available = () => setPlaying(node.readyState >= 2 && !track.isMuted && !stream?.muted && stream?.readyState !== 'ended');
    const lostEvents = ['waiting', 'stalled', 'error', 'emptied', 'pause'];
    const readyEvents = ['playing', 'loadeddata', 'canplay'];
    lostEvents.forEach(event => node.addEventListener(event, unavailable));
    readyEvents.forEach(event => node.addEventListener(event, available));
    stream?.addEventListener('ended', unavailable); stream?.addEventListener('mute', unavailable); stream?.addEventListener('unmute', available);
    track.on?.('muted', unavailable); track.on?.('unmuted', available); track.on?.('ended', unavailable);
    try { track.attach(node); available(); } catch { unavailable(); }
    return () => {
      lostEvents.forEach(event => node.removeEventListener(event, unavailable));
      readyEvents.forEach(event => node.removeEventListener(event, available));
      stream?.removeEventListener('ended', unavailable); stream?.removeEventListener('mute', unavailable); stream?.removeEventListener('unmute', available);
      track.off?.('muted', unavailable); track.off?.('unmuted', available); track.off?.('ended', unavailable);
      try { track.detach(node); } catch { /* The disconnected tile keeps its fallback. */ }
    };
  }, [track]);
  return <div className={`call-person-media${defaultAvatar ? ' is-default-avatar' : ''}`}>
    {!defaultAvatar ? <CallAvatar person={person} className="call-person-blur" onFallback={() => setFailedAvatar(avatarSource)} /> : null}
    <CallAvatar person={person} className={`call-person-fallback${callAvatarState(person)}`} onFallback={() => setFailedAvatar(avatarSource)} />
    {track ? <video className={playing ? 'is-playing' : ''} ref={element} autoPlay playsInline muted /> : simulatedPlaying ? <img className="call-simulated-video" src={person.previewVideo} alt="Simulated camera" draggable="false" /> : null}
    {person.camOn && !playing && !simulatedPlaying ? <span className="call-video-loading" role="status">
      {!timedOut && !person.previewCameraFailed ? <><i aria-hidden="true" />Connecting video…</> : 'Video unavailable'}
    </span> : null}
  </div>;
}
