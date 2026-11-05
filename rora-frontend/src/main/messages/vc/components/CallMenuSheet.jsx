import { useEffect, useLayoutEffect, useRef } from 'react';
import { CheckCheck, ChevronLeft, ChevronRight, Mic, Sparkle, Users, Volume2, X } from 'lucide-react';
import useSheetHandle from '../../../mobile/useSheetHandle.js';
import { CallAvatar } from './CallPersonMedia.jsx';
import CallParticipantStatus, { CallMuteBadge, callAvatarState } from './CallParticipantStatus.jsx';

export default function CallMenuSheet({ people, view, onView, onClose, onProfile, scrollPosition,
  volume = .75, onVolume, inputVolume = .75, onInputVolume, sparkles, onSparkles }) {
  const surface = useRef(null), close = useRef(null), scroll = useRef(null);
  const sheet = useSheetHandle({ surfaceRef: surface, onDismiss: onClose, clampToEdge: true });
  useLayoutEffect(() => { if (scroll.current) scroll.current.scrollTop = scrollPosition.current[view] || 0; }, [view, scrollPosition]);
  useEffect(() => {
    const previous = document.activeElement;
    close.current?.focus({ preventScroll: true });
    const key = event => {
      if (event.key === 'Escape') { event.preventDefault(); event.stopImmediatePropagation(); if (view === 'people') onView('settings'); else onClose(); }
      if (event.key === 'Tab') {
        const controls = [...surface.current.querySelectorAll('button:not(:disabled),input:not(:disabled)')];
        const first = controls[0], last = controls.at(-1);
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
      }
    };
    window.addEventListener('keydown', key, true);
    return () => { window.removeEventListener('keydown', key, true); if (previous?.isConnected) previous.focus({ preventScroll: true }); };
  }, [onClose, onView, view]);
  return <div className="call-profile-shade" onPointerDown={event => { if (event.target === event.currentTarget) onClose(); }}>
    <section ref={surface} className="call-profile-peek call-menu-sheet" role="dialog" aria-modal="true" aria-label={view === 'people' ? 'Call list' : 'Call menu'}>
      <header {...sheet} onClick={undefined} onPointerDown={event => { if (!event.target.closest('button')) sheet.onPointerDown(event); }}>
        <span className="call-sheet-handle" />
        {view === 'people' ? <button className="call-sheet-back" aria-label="Back to call menu" onClick={() => onView('settings')}><ChevronLeft size={25} /></button> : null}
        <h2 className="call-menu-title">{view === 'people' ? 'Call list' : 'Call settings'}</h2>
        <button ref={close} className="call-sheet-close" aria-label="Close call menu" onClick={onClose}><X size={24} /></button>
      </header>
      <div ref={scroll} className="call-profile-scroll" onScroll={event => { scrollPosition.current[view] = event.currentTarget.scrollTop; }}>
        {view === 'people' ? <div className="call-member-list">{people.map(person => <div className="call-member-row" key={person.sid}>
          <span className={`call-member-avatar${callAvatarState(person)}`}><CallAvatar person={person} /><CallMuteBadge person={person} /></span>
          <button className="call-member-name" onClick={() => onProfile?.(person)} disabled={!onProfile}>@{String(person.username || person.label).replace(/^@+/, '')}</button>
          {person.isFriend === true ? <span className="call-member-friend" aria-label="Friends"><CheckCheck size={18} strokeWidth={1.55} /></span> : null}
          <CallParticipantStatus person={person} />
        </div>)}</div> : <>
          <div className="call-person-volume"><label htmlFor="call-menu-output"><Volume2 size={17} />Output volume<output>{Math.round(volume * 100)}%</output></label>
            <input id="call-menu-output" aria-label="Call output volume" type="range" min="0" max="100" value={Math.round(volume * 100)} onChange={event => onVolume?.(Number(event.target.value) / 100)} disabled={!onVolume} /></div>
          <div className="call-person-volume"><label htmlFor="call-menu-input"><Mic size={17} />Input volume<output>{Math.round(inputVolume * 100)}%</output></label>
            <input id="call-menu-input" aria-label="Microphone sensitivity" type="range" min="0" max="100" value={Math.round(inputVolume * 100)} onChange={event => onInputVolume?.(Number(event.target.value) / 100)} disabled={!onInputVolume} /></div>
          <div className="call-person-actions call-menu-actions">
            <button role="switch" aria-checked={sparkles} onClick={() => onSparkles(!sparkles)}><Sparkle size={20} /><span>Sparkle background</span><span className="call-switch" aria-hidden="true" /></button>
            <button onClick={() => onView('people')}><Users size={20} /><span>Call list</span><ChevronRight className="call-row-tail" size={20} /></button>
          </div>
        </>}
      </div>
    </section>
  </div>;
}
