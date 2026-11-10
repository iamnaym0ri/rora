import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, ChevronLeft, Headphones, HeadphoneOff, Mic, MicOff, PhoneOff, Menu, Pencil, Video, VideoOff } from 'lucide-react';
import { resolveCallProfile } from '../lib/vcProfile.js';
import { CALL_TITLE_LIMIT, defaultCallTitle } from '../lib/callTitle.js';
import { callAudioKey, DEFAULT_CALL_VOLUME } from '../lib/callAudioLevels.js';
import { callTimestamp, formatCallDuration } from '../lib/callDuration.js';
import { callReportSubject } from '../lib/callReportSubject.js';
import useCallMotion from '../hooks/useCallMotion.js';
import useCallTileMotion from '../hooks/useCallTileMotion.js';
import Galaxy from '../../../../pages/auth/Galaxy.jsx';
import CallPersonMedia, { CallAvatar } from './CallPersonMedia.jsx';
import CallParticipantIsland from './CallParticipantIsland.jsx';
import CallProfilePeek from './CallProfilePeek.jsx';
import CallMenuSheet from './CallMenuSheet.jsx';
import { CallCameraBadge, CallMuteBadge, callAvatarState } from './CallParticipantStatus.jsx';
import './callScene.css';

function shuffled(values) {
  const result = [...values];
  for (let i = result.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [result[i], result[j]] = [result[j], result[i]]; }
  return result;
}

export default function CallScene({ participants = [], profilesByIdentity, mediaState = {}, busy = false,
  title: suppliedTitle, callKind = 'group', groupName, initiatorUsername, status = 'connected', onMic, onDeafen, onCamera, onEnd, onMinimize,
  onReport, reportContext, children, preview = false, onProfile, onRename, startedAt, sparkles: controlledSparkles, onSparkles, active = true,
  onFlipCamera, cameraFacing = 'user',
  volume, onVolume, inputVolume, onInputVolume, onGoToProfile, onMessage, messageNotice, calling = false, waiting = false,
  participantVolumes, mutedParticipants, onParticipantVolume, onParticipantMute }) {
  const title = suppliedTitle || defaultCallTitle({ kind: callKind, groupName, initiatorUsername });
  const stage = useRef(null), videoGrid = useRef(null), swipe = useRef(null), tileGesture = useRef(null);
  const [hiddenCameras, setHiddenCameras] = useState([]), [order, setOrder] = useState([]), [tileDrag, setTileDrag] = useState(null);
  const [selectedPerson, setSelectedPerson] = useState(null), [tileRevision, setTileRevision] = useState(0);
  const [menuView, setMenuView] = useState(null);
  const menuScroll = useRef({});
  const closeMenu = useCallback(() => setMenuView(null), []);
  const [localSparkles, setLocalSparkles] = useState(true);
  const sparkles = controlledSparkles ?? localSparkles;
  const changeSparkles = next => { setLocalSparkles(next); onSparkles?.(next); };
  const [editing, setEditing] = useState(false), [draftTitle, setDraftTitle] = useState(title);
  const [renaming, setRenaming] = useState(false), [titleError, setTitleError] = useState('');
  const [clock, setClock] = useState(Date.now), [openedAt] = useState(Date.now);
  useEffect(() => { const timer = setInterval(() => setClock(Date.now()), 1000); return () => clearInterval(timer); }, []);
  const start = callTimestamp(startedAt) ?? openedAt;
  const elapsed = formatCallDuration(clock - start);
  const saveTitle = async event => {
    event.preventDefault();
    const next = draftTitle.trim();
    if (!next || next.length > CALL_TITLE_LIMIT || renaming || !onRename) return;
    setRenaming(true); setTitleError('');
    try { await onRename?.(next); setEditing(false); }
    catch { setTitleError('Could not update the call title. Try again.'); }
    finally { setRenaming(false); }
  };
  const people = participants.map(person => {
    const profile = resolveCallProfile(profilesByIdentity, person);
    return { ...person, isFriend: profile.isFriend, userId: profile.userId, avatar: profile.avatar, username: profile.username, banner: profile.banner, label: profile.displayName || person.name || (person.isLocal ? 'You' : 'Participant') };
  });
  const cameras = people.filter(person => person.camOn);
  // The flip button shows while this phone's own camera is on in the call.
  const flip = onFlipCamera && people.some(person => person.isLocal && person.camOn) ? { facing: cameraFacing, run: onFlipCamera, disabled: busy } : null;
  const cameraKey = cameras.map(person => person.sid).join('|');
  const priorCameras = useRef([]);
  useEffect(() => {
    const current = cameraKey ? cameraKey.split('|') : [];
    const turnedOn = current.filter(sid => !priorCameras.current.includes(sid));
    priorCameras.current = current;
    if (turnedOn.length) setHiddenCameras(previous => previous.filter(sid => !turnedOn.includes(sid)));
  }, [cameraKey]);
  const peopleKey = people.map(person => person.sid).join('|');
  useEffect(() => {
    const ids = cameraKey ? cameraKey.split('|') : [];
    const present = peopleKey ? peopleKey.split('|') : [];
    setOrder(previous => ids.length ? [...previous.filter(sid => present.includes(sid)), ...shuffled(ids.filter(sid => !previous.includes(sid)))] : []);
  }, [cameraKey, peopleKey]);
  const videoPeople = people.filter(person => person.camOn || order.includes(person.sid));
  // Camera state belongs to the participant; hiding a feed belongs to this viewer.
  // Retained fallback tiles alone must never keep the call in video mode.
  const hasVisibleCamera = cameras.some(person => !hiddenCameras.includes(person.sid));
  const visible = hasVisibleCamera ? videoPeople.filter(person => !hiddenCameras.includes(person.sid)) : [];
  const tiles = [...visible].sort((a, b) => {
    const ai = order.indexOf(a.sid), bi = order.indexOf(b.sid);
    return (ai < 0 ? Infinity : ai) - (bi < 0 ? Infinity : bi);
  });
  const rememberTiles = useCallTileMotion(videoGrid, `${tiles.map(person => person.sid).join('|')}:${tileRevision}`);
  const mode = !tiles.length ? 'voice' : tiles.length === 1 ? 'background' : tiles.length === 2 ? 'split' : 'grid';
  const openPerson = person => { if (onProfile) onProfile(person); else setSelectedPerson(person?.sid); };
  const closePerson = useCallback(() => setSelectedPerson(null), []);
  const selected = people.find(person => person.sid === selectedPerson);
  const reportSubject = selected && onReport ? callReportSubject(selected, reportContext, profilesByIdentity) : null;
  const motion = useCallMotion(stage, mode === 'voice' ? people.map(person => person.sid) : [], mode, sid => openPerson(people.find(person => person.sid === sid)));
  const toggleFeed = person => {
    if (!person.camOn) { openPerson(person); return; }
    rememberTiles();
    setHiddenCameras(previous => previous.includes(person.sid) ? previous.filter(sid => sid !== person.sid) : [...previous, person.sid]);
  };
  const finishTile = (event, cancelled = false) => {
    const gesture = tileGesture.current;
    if (!gesture || gesture.pointer !== event.pointerId) return;
    rememberTiles();
    tileGesture.current = null; setTileDrag(null); setTileRevision(value => value + 1);
    if (cancelled) return;
    if (!gesture.moved) { openPerson(people.find(person => person.sid === gesture.sid)); return; }
    const target = gesture.rects.find(rect => event.clientX >= rect.left && event.clientX <= rect.right && event.clientY >= rect.top && event.clientY <= rect.bottom);
    if (!target || target.sid === gesture.sid) return;
    const current = tiles.map(person => person.sid), from = current.indexOf(gesture.sid), to = current.indexOf(target.sid);
    if (from < 0 || to < 0) return;
    [current[from], current[to]] = [current[to], current[from]];
    setOrder(previous => [...current, ...previous.filter(sid => !current.includes(sid))]);
  };
  return <section className="call-scene" data-call-mode={mode} aria-label={title}
    onPointerDown={event => {
      if (event.button !== 0 || event.target.closest('button,input,textarea,nav,aside,[role="dialog"]')) return;
      swipe.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
      event.currentTarget.setPointerCapture(event.pointerId);
    }} onPointerUp={event => {
      const begin = swipe.current; swipe.current = null;
      if (begin?.id === event.pointerId && event.clientX - begin.x < -70 && Math.abs(event.clientY - begin.y) < 70) onMinimize?.();
    }} onPointerCancel={() => { swipe.current = null; }}>
    {sparkles && mode === 'voice' ? <div className="call-sparkles" aria-hidden="true"><Galaxy /></div> : null}
    <div className="call-stage" ref={stage}>
      {mode === 'voice' ? people.map(person => <button key={person.sid} {...motion(person.sid)} type="button"
        className={`call-orb${people.length > 2 ? ' is-group' : ''}${callAvatarState(person)}`}
        aria-label={`${person.label}${person.isSpeaking ? ', speaking' : ''}`}
        onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); openPerson(person); } }}>
        <CallAvatar person={person} /><CallCameraBadge person={person} /><CallMuteBadge person={person} /><span className="call-orb-label">{person.label}</span>
      </button>) : null}
    </div>
    {tiles.length ? <div className={`call-video-grid count-${Math.min(tiles.length, 4)}`} ref={videoGrid}>
      {tiles.map(person => <button key={person.sid} type="button" data-person-sid={person.sid}
        className={`call-grid-cell${tileDrag?.sid === person.sid ? ' is-dragging' : ''}`}
        style={tileDrag?.sid === person.sid ? { transform: `translate(${tileDrag.x}px,${tileDrag.y}px) scale(.94)` } : undefined}
        aria-label={`${person.label}'s call profile`}
        onPointerDown={event => {
          if (event.button !== 0 || tileGesture.current) return;
          event.currentTarget.getAnimations().forEach(animation => animation.cancel());
          event.currentTarget.setPointerCapture(event.pointerId);
          tileGesture.current = { sid: person.sid, pointer: event.pointerId, x: event.clientX, y: event.clientY, moved: false,
            rects: [...videoGrid.current.querySelectorAll('[data-person-sid]')].map(node => ({ sid: node.dataset.personSid, ...node.getBoundingClientRect().toJSON() })) };
        }} onPointerMove={event => {
          const gesture = tileGesture.current; if (!gesture || event.pointerId !== gesture.pointer) return;
          const x = event.clientX - gesture.x, y = event.clientY - gesture.y;
          gesture.moved ||= Math.hypot(x, y) > 12;
          if (gesture.moved && tiles.length > 1) setTileDrag({ sid: person.sid, x, y });
        }} onPointerUp={event => finishTile(event)} onPointerCancel={event => finishTile(event, true)} onLostPointerCapture={event => finishTile(event, true)}
        onClick={event => { if (event.detail === 0) openPerson(person); }}
        onKeyDown={event => {
          if (event.altKey && ['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key)) {
            event.preventDefault(); const current = tiles.map(p => p.sid), index = current.indexOf(person.sid), next = (index + (['ArrowLeft','ArrowUp'].includes(event.key) ? -1 : 1) + current.length) % current.length;
            [current[index],current[next]] = [current[next],current[index]]; rememberTiles(); setOrder(current);
          }
        }}>
        <CallPersonMedia person={person} /><span className="call-video-name">{person.label}</span>
      </button>)}
    </div> : null}
    <header className={`call-heading${cameras.length ? ' has-top-island' : ''}`}>
      {onMinimize ? <button className="call-back" aria-label="Back, keep call open" onClick={onMinimize}><ChevronLeft size={25} /></button> : null}
      <div><div className="call-title-row">
        {editing ? <form className="call-title-editor" onSubmit={saveTitle}>
          <input autoFocus aria-label="Call title" value={draftTitle} maxLength={CALL_TITLE_LIMIT} onChange={event => setDraftTitle(event.target.value)} onKeyDown={event => { if (event.key === 'Escape') { event.stopPropagation(); setEditing(false); } }} />
          <button aria-label="Save call title for everyone" disabled={renaming || !draftTitle.trim()} type="submit"><Check size={20} /></button>
        </form> : <button className="call-title-button" aria-label="Edit call title" disabled={!onRename} onClick={() => { setDraftTitle(title); setTitleError(''); setEditing(true); }}><strong>{title}</strong>{onRename ? <Pencil size={16} aria-hidden="true" /> : null}</button>}
        <time className="call-elapsed" aria-label={`Call duration ${elapsed}`}>{elapsed}</time>
      </div><small>{titleError || (preview ? 'Call preview' : status === 'connected' ? 'Encrypted in transit · not recorded' : status)}</small></div>
    </header>
    {cameras.length ? <div className="call-scene-island"><CallParticipantIsland people={people} hiddenCameras={hiddenCameras} onPerson={toggleFeed} flip={flip} /></div> : null}
    {calling || waiting ? <div className="call-calling" role="status" aria-label={calling ? 'Calling' : 'Waiting for others'}><span aria-hidden="true">{calling ? <>Calling<span className="call-calling-dots"><i /><i /><i /></span></> : 'Waiting for others'}</span></div> : null}
    <nav className="call-island" aria-label="Call controls">
      <button className="call-audio-toggle" aria-label={mediaState.micEnabled ? 'Mute microphone' : 'Unmute microphone'} aria-pressed={!mediaState.micEnabled} disabled={busy || mediaState.deafened} onClick={onMic}>{mediaState.micEnabled ? <Mic /> : <MicOff />}</button>
      <button className="call-audio-toggle" aria-label={mediaState.deafened ? 'Undeafen' : 'Deafen'} aria-pressed={!!mediaState.deafened} disabled={busy} onClick={onDeafen}>{mediaState.deafened ? <HeadphoneOff /> : <Headphones />}</button>
      <button className="call-camera-toggle" aria-label={mediaState.camEnabled ? 'Turn off camera' : 'Turn on camera'} aria-pressed={!!mediaState.camEnabled} disabled={busy} onClick={onCamera}>{mediaState.camEnabled ? <Video /> : <VideoOff />}</button>
      <button aria-label="Call menu" aria-expanded={!!menuView} onClick={() => setMenuView('settings')}><Menu /></button>
      <button className="call-end" aria-label="End call" disabled={busy} onClick={onEnd}><PhoneOff /></button>
    </nav>
    {active && menuView ? <CallMenuSheet people={people} view={menuView} onView={setMenuView} onClose={closeMenu} onProfile={onGoToProfile} scrollPosition={menuScroll} volume={volume} onVolume={onVolume} inputVolume={inputVolume} onInputVolume={onInputVolume} sparkles={sparkles} onSparkles={changeSparkles} /> : null}
    {active && selected ? <CallProfilePeek person={selected} mediaState={mediaState} busy={busy} onMic={onMic} onDeafen={onDeafen} onCamera={onCamera} onEnd={onEnd} onClose={closePerson}
      volume={selected.isLocal ? volume : participantVolumes?.get(callAudioKey(selected)) ?? DEFAULT_CALL_VOLUME}
      onVolume={selected.isLocal ? onVolume : onParticipantVolume ? value => onParticipantVolume(selected, value) : undefined}
      muted={mutedParticipants?.has(callAudioKey(selected)) ?? false}
      onMute={!selected.isLocal && onParticipantMute ? () => onParticipantMute(selected) : undefined}
      inputVolume={inputVolume} onInputVolume={onInputVolume}
      onGoToProfile={selected.userId && onGoToProfile ? () => onGoToProfile(selected) : undefined}
      onMessage={selected.userId && onMessage ? () => onMessage(selected) : undefined}
      messageAllowed={!!selected.userId && !!onMessage} messageNotice={messageNotice}
      onReport={reportSubject ? () => onReport(reportSubject) : undefined}>{children}</CallProfilePeek> : null}
  </section>;
}
