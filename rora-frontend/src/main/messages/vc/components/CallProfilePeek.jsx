import { useEffect, useRef } from 'react';
import { MessageCircle, UserRound, Volume2, VolumeX, Flag, X, Mic, MicOff, Headphones, HeadphoneOff, Video, VideoOff, PhoneOff } from 'lucide-react';
import { callAvatarState } from './CallParticipantStatus.jsx';
import { CallAvatar } from './CallPersonMedia.jsx';
import useSheetHandle from '../../../mobile/useSheetHandle.js';

// Call-only card. Playback changes are viewer-local; messaging authority comes
// from the server, never from guessed birthday/friendship rules in this sheet.
export default function CallProfilePeek({ person, profile, volume = .75, muted = false, onVolume, onMute,
  onClose, onGoToProfile, onMessage, messageAllowed = false, messageNotice = '', onReport, children,
  inputVolume = .75, onInputVolume, mediaState = {}, busy = false, onMic, onDeafen, onCamera, onEnd }) {
  const close = useRef(null), surface = useRef(null);
  const sheet = useSheetHandle({ surfaceRef: surface, onDismiss: onClose, clampToEdge: true });
  const drag = { ...sheet, onClick: undefined, onPointerDown: event => {
    if (!event.target.closest('button,input,a,select,textarea')) sheet.onPointerDown(event);
  } };
  useEffect(() => {
    const previous = document.activeElement;
    close.current?.focus({ preventScroll: true });
    const key = event => {
      if (event.key === 'Escape') { event.preventDefault(); event.stopImmediatePropagation(); onClose(); }
      if (event.key === 'Tab') {
        const controls = [...(close.current?.closest('[role="dialog"]')?.querySelectorAll('button:not(:disabled),a[href],input:not(:disabled),select,[tabindex="0"]') || [])].filter(node => node.getClientRects().length);
        const first = controls[0], last = controls.at(-1);
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
      }
    };
    window.addEventListener('keydown', key, true);
    return () => { window.removeEventListener('keydown', key, true); if (previous?.isConnected) previous.focus({ preventScroll: true }); };
  }, [onClose]);
  const identity = profile || person;
  const username = String(identity.username || person.username || person.label || 'Participant').replace(/^@+/, '');
  return <div className="call-profile-shade" onPointerDown={event => { if (event.target === event.currentTarget) onClose(); }}>
    <section ref={surface} className={`call-profile-peek${person.isLocal ? ' is-self' : ''}`} role="dialog" aria-modal="true" aria-label={`${person.label}'s call profile`}>
      {identity.banner ? <img className="call-profile-banner" src={identity.banner} alt="" referrerPolicy="no-referrer" /> : null}
      <div className="call-profile-tint" />
      <header {...drag}><span className="call-sheet-handle" /><button ref={close} aria-label="Close call profile" onClick={onClose}><X size={20} /></button></header>
      <div className="call-profile-scroll">
        <div className="call-profile-identity" {...drag}><CallAvatar person={identity} className={callAvatarState(person)} /><div><h2>{identity.label || person.label}</h2><span>@{username}</span></div></div>
        <div className="call-person-volume"><label htmlFor="call-person-volume"><Volume2 size={17} />{person.isLocal ? 'Output volume' : 'Volume'} <output>{Math.round(volume * 100)}%</output></label>
          <input id="call-person-volume" aria-label={`Volume for ${person.label}`} type="range" min="0" max="100" step="1" value={Math.round(volume * 100)} onChange={event => onVolume?.(Number(event.target.value) / 100)} disabled={!onVolume} />
        </div>
        {person.isLocal ? <>
          <div className="call-person-volume"><label htmlFor="call-input-volume"><Mic size={17} />Input volume <output>{Math.round(inputVolume * 100)}%</output></label>
            <input id="call-input-volume" aria-label="Microphone sensitivity" type="range" min="0" max="100" step="1" value={Math.round(inputVolume * 100)} onChange={event => onInputVolume?.(Number(event.target.value) / 100)} disabled={!onInputVolume} />
          </div>
          <div className="call-person-actions call-self-rows" aria-label="Your call controls">
            <button className="call-audio-toggle" aria-label={mediaState.micEnabled ? 'Mute' : 'Unmute'} aria-pressed={!mediaState.micEnabled} disabled={busy || mediaState.deafened || !onMic} onClick={onMic}>{mediaState.micEnabled ? <Mic size={20} /> : <MicOff size={20} />}<span>{mediaState.micEnabled ? 'Mute' : 'Unmute'}</span></button>
            <button className="call-audio-toggle" aria-label={mediaState.deafened ? 'Undeafen' : 'Deafen'} aria-pressed={!!mediaState.deafened} disabled={busy || !onDeafen} onClick={onDeafen}>{mediaState.deafened ? <HeadphoneOff size={20} /> : <Headphones size={20} />}<span>{mediaState.deafened ? 'Undeafen' : 'Deafen'}</span></button>
            <button className="call-camera-toggle" aria-label={mediaState.camEnabled ? 'Turn off camera' : 'Turn on camera'} aria-pressed={!!mediaState.camEnabled} disabled={busy || !onCamera} onClick={onCamera}>{mediaState.camEnabled ? <Video size={20} /> : <VideoOff size={20} />}<span>{mediaState.camEnabled ? 'Turn off camera' : 'Turn on camera'}</span></button>
            <button className="call-end" aria-label="Hang up" disabled={busy || !onEnd} onClick={onEnd}><PhoneOff size={20} /><span>Hang up</span></button>
          </div>
        </> : <div className="call-person-actions"><h3>Actions</h3>
          <button className="call-audio-toggle" aria-pressed={muted} onClick={onMute} disabled={!onMute}>{muted ? <Volume2 size={20} /> : <VolumeX size={20} />}<span>{muted ? 'Unmute user' : 'Mute user'}</span></button>
          <button onClick={onGoToProfile} disabled={!onGoToProfile}><UserRound size={20} /><span>View profile</span></button>
          <button onClick={onMessage} disabled={messageAllowed !== true || !onMessage}><MessageCircle size={20} /><span>Message @{username}</span></button>
          {messageAllowed !== true && messageNotice ? <p role="status">{messageNotice}</p> : null}
          {onReport ? <button onClick={onReport}><Flag size={20} /><span>Report user</span></button> : null}
        </div>}
        {children}
      </div>
    </section>
  </div>;
}
