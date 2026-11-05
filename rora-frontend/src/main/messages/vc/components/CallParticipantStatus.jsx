import { Headphones, HeadphoneOff, Mic, MicOff, Video, VideoOff } from 'lucide-react';

export const callAvatarState = person => person.isMuted || person.deafened ? ' is-muted' : person.isSpeaking ? ' is-speaking' : '';

export function CallMuteBadge({ person }) {
  if (!person.isMuted && !person.deafened) return null;
  return <span className="call-mute-badge" aria-label={person.deafened ? 'Deafened and muted' : 'Microphone muted'}>
    {person.isMuted && !person.deafened ? <MicOff size={12} /> : <HeadphoneOff size={12} />}
  </span>;
}

export function CallCameraBadge({ person }) {
  if (!person.camOn) return null;
  return <span className="call-camera-badge" aria-label="Camera on"><Video size={15} /></span>;
}

export default function CallParticipantStatus({ person }) {
  return <span className="call-participant-status">
    <span aria-label={person.camOn ? 'Camera on' : 'Camera off'} className={person.camOn ? 'is-on' : ''}>{person.camOn ? <Video /> : <VideoOff />}</span>
    <span aria-label={person.isMuted ? 'Microphone muted' : 'Microphone on'} className={person.isMuted ? 'is-muted' : 'is-on'}>{person.isMuted ? <MicOff /> : <Mic />}</span>
    <span aria-label={person.deafened ? 'Deafened' : 'Listening'} className={person.deafened ? 'is-deafened' : 'is-on'}>{person.deafened ? <HeadphoneOff /> : <Headphones />}</span>
  </span>;
}
