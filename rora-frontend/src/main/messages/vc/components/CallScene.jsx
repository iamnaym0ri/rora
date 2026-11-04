import { useEffect, useRef, useState } from 'react';
import { Camera, Check, Headphones, HeadphoneOff, Maximize2, Mic, MicOff, Minus, PhoneOff, Users, Video, VideoOff, X } from 'lucide-react';
import { DEFAULT_PFP_URL, normalizeAvatarSource } from '../../../utils/profileDefaults.js';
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
    <img src={normalizeAvatarSource(person.avatar)} alt="" draggable="false" referrerPolicy="no-referrer" onError={event => { event.currentTarget.onerror = null; event.currentTarget.src = DEFAULT_PFP_URL; }} />
    {video && person.camOn && person.videoTrack ? <video ref={element} autoPlay playsInline muted /> : null}
    {video && person.camOn && person.previewVideo ? <img className="call-simulated-video" src={person.previewVideo} alt="Simulated camera" draggable="false" /> : null}
  </>;
}

export default function CallScene({ participants = [], profilesByIdentity, mediaState = {}, busy = false,
  title = 'Voice call', status = 'connected', error = '', onMic, onDeafen, onCamera, onEnd, onMinimize,
  onRetry, onReport, reportContext, children, preview = false, onProfile, onRename, startedAt }) {
  const [voice, setVoice] = useState(false), [split, setSplit] = useState(false), [promoted, setPromoted] = useState(null);
  const [stackIndex, setStackIndex] = useState(0), [peopleOpen, setPeopleOpen] = useState(false);
  const stage = useRef(null);
  const swipe = useRef(null);
  const [editing, setEditing] = useState(false), [draftTitle, setDraftTitle] = useState(title);
  const [renaming, setRenaming] = useState(false), [titleError, setTitleError] = useState('');
  const [clock, setClock] = useState(Date.now);
  const [openedAt] = useState(Date.now);
  useEffect(() => { const timer = setInterval(() => setClock(Date.now()), 1000); return () => clearInterval(timer); }, []);
  const start = Number.isFinite(Number(startedAt)) && startedAt != null ? Number(startedAt) : Date.parse(startedAt) || openedAt;
  const seconds = Math.max(0, Math.floor((clock - start) / 1000));
  const elapsed = [Math.floor(seconds / 3600) || null, Math.floor(seconds / 60) % 60, seconds % 60].filter(value => value !== null).map((value, i) => i ? String(value).padStart(2, '0') : String(value)).join(':');
  const saveTitle = async event => {
    event.preventDefault();
    const next = draftTitle.trim();
    if (!next || renaming) return;
    setRenaming(true); setTitleError('');
    try { await onRename?.(next); setEditing(false); }
    catch { setTitleError('Could not update the call title. Try again.'); }
    finally { setRenaming(false); }
  };
  const people = participants.map(p => {
    const profile = resolveCallProfile(profilesByIdentity, p);
    return { ...p, avatar: profile.avatar, username: profile.username, banner: profile.banner, label: profile.displayName || p.name || (p.isLocal ? 'You' : 'Participant') };
  });
  const safePromoted = people.some(p => p.sid === promoted) ? promoted : null;
  const view = callView(people, { voice, split, promoted: safePromoted });
  const corners = people.filter(p => p.sid !== view.background?.sid);
  const top = corners.length ? ((stackIndex % corners.length) + corners.length) % corners.length : 0;
  const floating = view.mode === 'voice' ? people : view.mode === 'background' ? [...corners.slice(top), ...corners.slice(0, top)] : [];
  const group = people.length > 2;
  const promote = sid => { setPromoted(sid); setVoice(false); setSplit(false); };
  const double = () => { if (group) { setVoice(true); setPromoted(null); } else if (view.cameras.length === 2) setSplit(true); };
  const tapPerson = sid => { if (view.mode === 'voice') onProfile?.(people.find(person => person.sid === sid)); else if (group) promote(sid); else onProfile?.(people.find(person => person.sid === sid)); };
  const motion = useCallMotion(stage, floating.map(p => p.sid), view.mode === 'voice' ? 'voice' : group ? 'stack' : 'corner',
    tapPerson, double, direction => setStackIndex(i => i + direction));
  const speakers = people.filter(p => p.isSpeaking);
  return <section className="call-scene" data-call-mode={view.mode} aria-label={title}
    onPointerDown={event => {
      if (event.button !== 0 || event.target.closest('button,input,textarea,nav,aside,[role="dialog"]')) return;
      swipe.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
      event.currentTarget.setPointerCapture(event.pointerId);
    }} onPointerUp={event => {
      const begin = swipe.current; swipe.current = null;
      if (begin?.id === event.pointerId && event.clientX - begin.x < -70 && Math.abs(event.clientY - begin.y) < 70) onMinimize?.();
    }} onPointerCancel={() => { swipe.current = null; }}>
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
        onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tapPerson(p.sid); } }}>
        <Picture person={p} video={view.mode !== 'voice'} />
        {view.mode === 'voice' && p.camOn ? <Camera className="call-camera-hint" size={22} /> : null}
        {view.mode === 'voice' ? <span className="call-orb-label">{p.label}{p.isMuted ? <MicOff size={12} /> : null}</span> : null}
      </button>)}
      {view.mode === 'background' && group && speakers.length ? <div className="call-talking" aria-live="polite">
        <div>{speakers.slice(0, 3).map(p => <span key={p.sid}><Picture person={p} /></span>)}</div>
        <small>{speakers.slice(0, 2).map(p => p.label).join(', ')}{speakers.length > 2 ? ' and others' : ''} {speakers.length === 1 ? 'is' : 'are'} talking</small>
      </div> : null}
    </div>
    <header className="call-heading"><div><div className="call-title-row">
      {editing ? <form className="call-title-editor" onSubmit={saveTitle}>
        <input autoFocus aria-label="Call title" value={draftTitle} maxLength={160} onChange={event => setDraftTitle(event.target.value)} onKeyDown={event => { if (event.key === 'Escape') { event.stopPropagation(); setEditing(false); } }} />
        <button aria-label="Save call title for everyone" disabled={renaming || !draftTitle.trim()} type="submit"><Check size={20} /></button>
      </form> : <button className="call-title-button" aria-label="Edit call title" disabled={!onRename} onClick={() => { setDraftTitle(title); setTitleError(''); setEditing(true); }}><strong>{title}</strong></button>}
      <time className="call-elapsed" aria-label={`Call duration ${elapsed}`}>{elapsed}</time>
      </div><small>{titleError || (preview ? 'Call preview' : status === 'connected' ? 'Encrypted in transit · not recorded' : status)}</small></div>
      <button aria-label="Call participants" onClick={() => setPeopleOpen(true)}><Users size={20} /></button>
      {onMinimize ? <button aria-label="Minimize call" onClick={onMinimize}><Minus size={22} /></button> : null}
    </header>
    {error ? <div className="call-error" role="status">{error}{onRetry ? <button onClick={onRetry} disabled={busy}>Try again</button> : null}</div> : null}
    <nav className="call-island" aria-label="Call controls">
      <button aria-label={mediaState.micEnabled ? 'Mute microphone' : 'Unmute microphone'} aria-pressed={!mediaState.micEnabled} disabled={busy || mediaState.deafened} onClick={onMic}>{mediaState.micEnabled ? <Mic /> : <MicOff />}</button>
      <button className="call-end" aria-label="End call" disabled={busy} onClick={onEnd}><PhoneOff /></button>
      <button aria-label={mediaState.deafened ? 'Undeafen' : 'Deafen'} aria-pressed={!!mediaState.deafened} disabled={busy} onClick={onDeafen}>{mediaState.deafened ? <HeadphoneOff /> : <Headphones />}</button>
      <button aria-label={mediaState.camEnabled ? 'Turn off camera' : 'Turn on camera'} aria-pressed={!!mediaState.camEnabled} disabled={busy} onClick={() => { setVoice(false); setPromoted(null); onCamera?.(); }}>{mediaState.camEnabled ? <Video /> : <VideoOff />}</button>
    </nav>
    {<aside hidden={!peopleOpen} className="call-people" role="dialog" aria-label="Call participants"><header><strong>In this call</strong><button aria-label="Close participants" onClick={() => setPeopleOpen(false)}><X /></button></header>
      {people.map(p => { const subject = onReport ? callReportSubject(p, reportContext, profilesByIdentity) : null;
        return <div key={p.sid}><span>{p.label}{p.deafened ? ' · Deafened' : p.isMuted ? ' · Muted' : ''}</span>{subject ? <button onClick={() => onReport(subject)} aria-label={`Report ${p.label}`}>Report</button> : null}</div>;
      })}{children}
    </aside>}
  </section>;
}
