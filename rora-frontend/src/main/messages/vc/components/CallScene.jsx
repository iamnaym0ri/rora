import { useEffect, useRef, useState } from 'react';
import { Camera, Headphones, HeadphoneOff, Maximize2, Mic, MicOff, Minus, PhoneOff, Users, Video, VideoOff, X } from 'lucide-react';
import { resolveCallProfile } from '../lib/vcProfile.js';
import { callView } from '../lib/callMotion.js';
import { callReportSubject } from '../lib/callReportSubject.js';
import useCallMotion from '../hooks/useCallMotion.js';
import './callScene.css';

function Picture({ person, video = false }) {
  const element = useRef(null);
  useEffect(() => {
    const track = video && person.camOn ? person.videoTrack : null;
    const node = element.current;
    if (!track || !node) return undefined;
    track.attach(node);
    return () => { track.detach(node); };
  }, [person.videoTrack, person.camOn, video]);
  return <>
    {person.avatar ? <img src={person.avatar} alt="" draggable="false" referrerPolicy="no-referrer" /> : <span className="call-initial">{person.label.slice(0, 1)}</span>}
    {video && person.camOn && person.videoTrack ? <video ref={element} autoPlay playsInline muted /> : null}
    {video && person.camOn && person.previewVideo ? <img className="call-simulated-video" src={person.previewVideo} alt="Simulated camera" draggable="false" /> : null}
  </>;
}

export default function CallScene({ participants = [], profilesByIdentity, mediaState = {}, busy = false,
  title = 'Voice call', status = 'connected', error = '', onMic, onDeafen, onCamera, onEnd, onMinimize,
  onRetry, onReport, reportContext, children, preview = false }) {
  const [voice, setVoice] = useState(false), [split, setSplit] = useState(false), [promoted, setPromoted] = useState(null);
  const [stackIndex, setStackIndex] = useState(0), [peopleOpen, setPeopleOpen] = useState(false);
  const stage = useRef(null);
  const people = participants.map(p => {
    const profile = resolveCallProfile(profilesByIdentity, p);
    return { ...p, avatar: profile.avatar, label: profile.displayName || p.name || (p.isLocal ? 'You' : 'Participant') };
  });
  const safePromoted = people.some(p => p.sid === promoted) ? promoted : null;
  const view = callView(people, { voice, split, promoted: safePromoted });
  const corners = people.filter(p => p.sid !== view.background?.sid);
  const top = corners.length ? ((stackIndex % corners.length) + corners.length) % corners.length : 0;
  const floating = view.mode === 'voice' ? people : view.mode === 'background' ? [...corners.slice(top), ...corners.slice(0, top)] : [];
  const group = people.length > 2;
  const promote = sid => { setPromoted(sid); setVoice(false); setSplit(false); };
  const double = () => { if (group) { setVoice(true); setPromoted(null); } else if (view.cameras.length === 2) setSplit(true); };
  const motion = useCallMotion(stage, floating.map(p => p.sid), view.mode === 'voice' ? 'voice' : group ? 'stack' : 'corner',
    sid => { if (group) promote(sid); }, double, direction => setStackIndex(i => i + direction));
  const speakers = people.filter(p => p.isSpeaking);
  return <section className="call-scene" data-call-mode={view.mode} aria-label={title}>
    <div className="call-stage" ref={stage}>
      {view.mode === 'background' && view.background ? <div className="call-background"><Picture person={view.background} video /><span className="call-video-name">{view.background.label}</span></div> : null}
      {['split', 'grid'].includes(view.mode) ? <div className={`call-video-grid is-${view.mode}`}>
        {view.cameras.map(p => <div className="call-grid-cell" key={p.sid}>
          <Picture person={p} video /><span className="call-video-name">{p.label}</span>
          <button className="call-full" aria-label={`Show ${p.label} full screen`} onClick={() => promote(p.sid)}><Maximize2 size={20} /></button>
        </div>)}
      </div> : null}
      {floating.map((p, i) => <button key={p.sid} {...motion(p.sid)} type="button"
        className={`call-orb${group ? ' is-group' : ''}${view.mode === 'voice' && p.isSpeaking ? ' is-speaking' : ''}${view.mode !== 'voice' && p.camOn ? ' is-camera' : ''}`}
        style={{ zIndex: floating.length - i, visibility: view.mode !== 'voice' && group && i > 2 ? 'hidden' : undefined }}
        aria-label={`${p.label}${p.isSpeaking ? ', speaking' : ''}${p.deafened ? ', deafened' : ''}`}
        onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (group) promote(p.sid); else double(); } }}>
        <Picture person={p} video={view.mode !== 'voice'} />
        {view.mode === 'voice' && p.camOn ? <Camera className="call-camera-hint" size={22} /> : null}
        {view.mode === 'voice' ? <span className="call-orb-label">{p.label}{p.isMuted ? <MicOff size={12} /> : null}</span> : null}
      </button>)}
      {view.mode === 'background' && group && speakers.length ? <div className="call-talking" aria-live="polite">
        <div>{speakers.slice(0, 3).map(p => <span key={p.sid}><Picture person={p} /></span>)}</div>
        <small>{speakers.slice(0, 2).map(p => p.label).join(', ')}{speakers.length > 2 ? ' and others' : ''} {speakers.length === 1 ? 'is' : 'are'} talking</small>
      </div> : null}
    </div>
    <header className="call-heading"><div><strong>{title}</strong><small>{preview ? 'Draft 1 · simulated call' : status === 'connected' ? 'Encrypted in transit · not recorded' : status}</small></div>
      <button aria-label="Call participants" onClick={() => setPeopleOpen(true)}><Users size={20} /></button>
      {onMinimize ? <button aria-label="Minimize call" onClick={onMinimize}><Minus size={22} /></button> : null}
    </header>
    {error ? <div className="call-error" role="status">{error}{onRetry ? <button onClick={onRetry} disabled={busy}>Try again</button> : null}</div> : null}
    <nav className="call-island" aria-label="Call controls">
      <button aria-label={mediaState.micEnabled ? 'Mute microphone' : 'Unmute microphone'} aria-pressed={!mediaState.micEnabled} disabled={busy || mediaState.deafened} onClick={onMic}>{mediaState.micEnabled ? <Mic /> : <MicOff />}<span>Mute</span></button>
      <button className="call-end" aria-label="End call" disabled={busy} onClick={onEnd}><PhoneOff /><span>End</span></button>
      <button aria-label={mediaState.deafened ? 'Undeafen' : 'Deafen'} aria-pressed={!!mediaState.deafened} disabled={busy} onClick={onDeafen}>{mediaState.deafened ? <HeadphoneOff /> : <Headphones />}<span>Deafen</span></button>
      <button aria-label={mediaState.camEnabled ? 'Turn off camera' : 'Turn on camera'} aria-pressed={!!mediaState.camEnabled} disabled={busy} onClick={() => { setVoice(false); setPromoted(null); onCamera?.(); }}>{mediaState.camEnabled ? <Video /> : <VideoOff />}<span>Camera</span></button>
    </nav>
    {<aside hidden={!peopleOpen} className="call-people" role="dialog" aria-label="Call participants"><header><strong>In this call</strong><button aria-label="Close participants" onClick={() => setPeopleOpen(false)}><X /></button></header>
      {people.map(p => { const subject = onReport ? callReportSubject(p, reportContext, profilesByIdentity) : null;
        return <div key={p.sid}><span>{p.label}{p.deafened ? ' · Deafened' : p.isMuted ? ' · Muted' : ''}</span>{subject ? <button onClick={() => onReport(subject)} aria-label={`Report ${p.label}`}>Report</button> : null}</div>;
      })}{children}
    </aside>}
  </section>;
}
