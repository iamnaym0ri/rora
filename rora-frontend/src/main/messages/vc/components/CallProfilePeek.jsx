import { useEffect, useRef } from 'react';
import { MessageCircle, UserRound, Volume2, VolumeX, Flag, X } from 'lucide-react';
import { CallAvatar } from './CallPersonMedia.jsx';

// Call-only card. Playback changes are viewer-local; messaging authority comes
// from the server, never from guessed birthday/friendship rules in this sheet.
export default function CallProfilePeek({ person, profile, volume = 1, muted = false, onVolume, onMute,
  onClose, onGoToProfile, onMessage, messageAllowed = false, messageNotice = '', onReport, children }) {
  const close = useRef(null);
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
    <section className="call-profile-peek" role="dialog" aria-modal="true" aria-label={`${person.label}'s call profile`}>
      {identity.banner ? <img className="call-profile-banner" src={identity.banner} alt="" referrerPolicy="no-referrer" /> : null}
      <div className="call-profile-tint" />
      <header><span className="call-sheet-handle" /><button ref={close} aria-label="Close call profile" onClick={onClose}><X size={20} /></button></header>
      <div className="call-profile-scroll">
        <div className="call-profile-identity"><CallAvatar person={identity} /><div><h2>{identity.label || person.label}</h2><span>@{username}</span></div></div>
        <div className="call-person-volume"><label htmlFor="call-person-volume"><Volume2 size={17} />Volume <output>{Math.round(volume * 100)}%</output></label>
          <input id="call-person-volume" aria-label={`Volume for ${person.label}`} type="range" min="0" max="100" step="1" value={Math.round(volume * 100)} onChange={event => onVolume?.(Number(event.target.value) / 100)} disabled={!onVolume} />
        </div>
        <div className="call-person-actions"><h3>Actions</h3>
          <button aria-pressed={muted} onClick={onMute} disabled={!onMute}>{muted ? <Volume2 size={20} /> : <VolumeX size={20} />}<span>{muted ? 'Unmute user' : 'Mute user'}</span></button>
          <button onClick={onGoToProfile} disabled={!onGoToProfile}><UserRound size={20} /><span>View profile</span></button>
          <button onClick={onMessage} disabled={messageAllowed !== true || !onMessage}><MessageCircle size={20} /><span>Message @{username}</span></button>
          {messageAllowed !== true && messageNotice ? <p role="status">{messageNotice}</p> : null}
          {onReport ? <button onClick={onReport}><Flag size={20} /><span>Report user</span></button> : null}
        </div>
        {children}
      </div>
    </section>
  </div>;
}
