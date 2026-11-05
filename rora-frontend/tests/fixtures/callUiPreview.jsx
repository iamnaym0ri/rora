/* eslint-disable react-refresh/only-export-components */
// DEBUG_ONLY_CALL_UI_PREVIEW: no Auth, network transport, SDK room or device media.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Home, MessageCircle, UserRound, Layers, ChevronLeft } from 'lucide-react';
import CallProfilePeek from '../../src/main/messages/vc/components/CallProfilePeek.jsx';
import { CALL_RING_MS, CALL_WAIT_MS, unansweredCallPhase } from '../../src/main/messages/vc/lib/callRinging.js';
import CallTimelineCard from '../../src/main/messages/vc/components/CallTimelineCard.jsx';
import CallBubble from '../../src/main/messages/vc/components/CallBubble.jsx';
import { createRoot } from 'react-dom/client';
import CallScene from '../../src/main/messages/vc/components/CallScene.jsx';
import './callUiPreview.css';

function art(index, wide = false) {
  const colors = ['#cc567e', '#538da5', '#c58b46', '#8070bd'];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${wide ? 480 : 200}" height="${wide ? 800 : 200}" viewBox="0 0 ${wide ? '480 800' : '200 200'}"><rect width="100%" height="100%" fill="${colors[index]}"/><circle cx="${wide ? 240 : 100}" cy="${wide ? 330 : 90}" r="${wide ? 150 : 66}" fill="#ffffff22"/><path d="M0 ${wide ? 650 : 160} L${wide ? 480 : 200} ${wide ? 470 : 100} V800 H0Z" fill="#0002"/><text x="50%" y="56%" text-anchor="middle" font-family="sans-serif" font-size="${wide ? 80 : 72}" fill="white">${String.fromCharCode(65 + index)}</text></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}
function Preview() {
  const [count, setCount] = useState(1), [cameraIds, setCameraIds] = useState([]), [speaking, setSpeaking] = useState(true);
  const [sparkles, setSparkles] = useState(true);
  const [inputVolume, setInputVolume] = useState(.75), [dockCorner, setDockCorner] = useState('top-right');
  const [mic, setMic] = useState(true), [deafened, setDeafened] = useState(false), [ended, setEnded] = useState(false), [panel, setPanel] = useState(false);
  const [title, setTitle] = useState(''), [startedAt, setStartedAt] = useState(Date.now);
  const [minimized, setMinimized] = useState(false), [person, setPerson] = useState(null), [page, setPage] = useState('Feed');
  const [recipient, setRecipient] = useState(null), [levels, setLevels] = useState({}), [mutedPeople, setMutedPeople] = useState([]);
  const [failedCamera, setFailedCamera] = useState(false), [messageAllowed, setMessageAllowed] = useState(true), [sceneKey, setSceneKey] = useState(0);
  const [callKind, setCallKind] = useState('dm');
  const [answered, setAnswered] = useState(false), [endedAt, setEndedAt] = useState(null);
  const [unansweredDeadline, setUnansweredDeadline] = useState(() => Date.now() + CALL_RING_MS + CALL_WAIT_MS);
  const [clock, setClock] = useState(Date.now);
  useEffect(() => { const timer = setInterval(() => setClock(Date.now()), 250); return () => clearInterval(timer); }, []);
  const phase = unansweredCallPhase({ startedAt, now: clock, answered, ended });
  const [readyCameras, setReadyCameras] = useState([]), [peerStates, setPeerStates] = useState(false);
  const readyRef = useRef([]);
  const cameraKey = cameraIds.join('|');
  useEffect(() => {
    const current = cameraKey ? cameraKey.split('|').map(Number) : [];
    readyRef.current = readyRef.current.filter(id => current.includes(id));
    setReadyCameras(readyRef.current);
    const timer = setTimeout(() => { readyRef.current = current; setReadyCameras(current); }, 1400);
    return () => clearTimeout(timer);
  }, [cameraKey]);
  useEffect(() => {
    const back = () => { setMinimized(ended); setPerson(null); if (ended) setPage('Messages'); };
    window.addEventListener('popstate', back);
    return () => window.removeEventListener('popstate', back);
  }, [ended]);
  const closeProfile = useCallback(() => setPerson(null), []);
  const participants = Array.from({ length: count }, (_, i) => ({ sid: `preview-${i}`, identity: `preview-${i}`, name: ['Alex', 'David', 'Earl', 'Blair'][i], username: ['Alex', 'David2', 'ear', 'earl4'][i], banner: art((i + 1) % 4, true),
    avatar: i === 0 ? '' : art(i), previewVideo: art(i, true), previewCameraFailed: failedCamera && i === 0, previewLoading: !readyCameras.includes(i), isFriend: i === 1, isLocal: i === 0, camOn: cameraIds.includes(i), isSpeaking: speaking && !(i === 0 ? !mic : peerStates && (i === 1 || i === 2)) && (i === 1 || count === 1 || count === 4 && i > 1), isMuted: i === 0 ? !mic : peerStates && (i === 1 || i === 2), deafened: i === 0 ? deafened : peerStates && i === 2 }));
  const selectedPerson = person ? { ...person, ...participants.find(p => p.sid === person.sid) } : null;
  const toggleMic = () => setMic(value => !value);
  const toggleDeafen = () => { setDeafened(value => !value); setMic(false); };
  const toggleCamera = () => setCameraIds(ids => ids.includes(0) ? ids.filter(id => id !== 0) : [...ids, 0]);
  const endCall = useCallback((at = Date.now()) => {
    setEndedAt(typeof at === 'number' ? at : Date.now()); setEnded(true); setPerson(null);
    setPanel(false); setMinimized(true); setPage('Messages'); setRecipient(null); setCameraIds([]);
  }, []);
  // Preview clock only. Production expiry/history needs the server contract;
  // current occupancy alone must never expire a previously answered call.
  useEffect(() => {
    if (ended || answered || unansweredDeadline == null) return undefined;
    const expire = () => { if (Date.now() >= unansweredDeadline) endCall(unansweredDeadline); };
    const timer = setTimeout(expire, Math.max(0, unansweredDeadline - Date.now()));
    window.addEventListener('pageshow', expire);
    document.addEventListener('visibilitychange', expire);
    return () => { clearTimeout(timer); window.removeEventListener('pageshow', expire); document.removeEventListener('visibilitychange', expire); };
  }, [ended, answered, unansweredDeadline, endCall]);
  const startCall = (kind, { camEnabled = false } = {}) => {
    const now = Date.now(); setCallKind(kind); setStartedAt(now); setUnansweredDeadline(now + CALL_RING_MS + CALL_WAIT_MS);
    setAnswered(false); setEnded(false); setEndedAt(null); setCount(1); setCameraIds(camEnabled ? [0] : []);
    setMic(true); setDeafened(false); setPerson(null); setMinimized(false); setPanel(false);
    setTitle(''); setRecipient(null); setSceneKey(key => key + 1);
  };
  const navigateProfile = target => { setRecipient(target?.sid ? target : person); setPerson(null); setMinimized(true); setPage('Profile'); window.history.pushState({ callProfile: true }, ''); };
  const returnToCall = () => { if (window.history.state?.callProfile) window.history.back(); else { setMinimized(false); setPerson(null); } };
  const navigateMessage = () => { if (!messageAllowed) return; setRecipient(person); setPerson(null); setMinimized(true); setPage('Messages'); };
  const changeRoster = n => { setCount(n); setCameraIds(ids => ids.filter(id => id < n)); if (n > 1) setAnswered(true); };
  return <main className="call-preview">
    {minimized ? <div className="call-preview-workspace"><header><strong>Rora</strong><small>Preview workspace</small></header><h1>{page}</h1>
      {page === 'Profile' ? <><button aria-label="Back to call" onClick={returnToCall}><ChevronLeft /></button><h2>{recipient?.label || recipient?.name || 'Alex'}</h2><p>@{recipient?.username || 'Alex'}</p><div className="call-preview-art" /></>
        : page === 'Messages' && recipient ? <><h2>@{recipient.username}</h2><p>Conversation preview</p><div className="call-preview-empty-chat">Your messages with @{recipient.username} appear here.</div></>
        : page === 'Messages' ? <><h2>{callKind === 'dm' ? '@David2' : 'Rora group'}</h2><p>Conversation preview</p>
          <CallTimelineCard callerUsername="Alex" startedAt={startedAt} endedAt={endedAt} active={!ended} canJoin={!ended} onJoin={() => setMinimized(false)} />
          {ended ? <div className="call-preview-start"><button onClick={() => startCall('dm')}>Start DM audio call</button><button onClick={() => startCall('dm', { camEnabled: true })}>Start DM video call</button><button onClick={() => startCall('group')}>Start group audio call</button><button onClick={() => startCall('group', { camEnabled: true })}>Start group video call</button></div> : null}
        </>
          : <><p>Browse while your call stays with you.</p><div className="call-preview-art" /><div className="call-preview-art second" /></>}
      <nav>{[['Feed', Home], ['Messages', MessageCircle], ['Verses', Layers], ['Profile', UserRound]].map(([name, Icon]) => <button key={name} aria-label={name} aria-pressed={page === name} onClick={() => setPage(name)}><Icon size={21} /></button>)}</nav>
    </div> : null}
    <div className="call-preview-scene-host" hidden={minimized}>
      <CallScene key={`${sceneKey}-${ended}`} preview participants={ended ? [] : participants} title={ended ? 'Call ended' : title} callKind={callKind} groupName="Rora" initiatorUsername="Alex"
        calling={phase === 'ringing'} waiting={phase === 'waiting'} sparkles={sparkles} onSparkles={setSparkles} active={!minimized} onGoToProfile={navigateProfile}
        volume={levels['preview-0'] ?? .75} onVolume={value => setLevels(previous => ({ ...previous, 'preview-0': value }))} inputVolume={inputVolume} onInputVolume={setInputVolume} startedAt={startedAt} onRename={next => setTitle(next)} onProfile={setPerson}
        mediaState={{ micEnabled: mic, camEnabled: cameraIds.includes(0), deafened }}
        onMic={toggleMic} onDeafen={toggleDeafen}
        onCamera={toggleCamera} onEnd={endCall}
        onMinimize={() => { setMinimized(true); setPanel(false); }} />
    </div>
    {minimized && !ended ? <CallBubble dockCorner={dockCorner} onDockCorner={setDockCorner} participants={participants} onRestore={() => { setMinimized(false); setPerson(null); }} /> : null}
    {!minimized && person ? <CallProfilePeek person={selectedPerson} onClose={closeProfile}
      inputVolume={inputVolume} onInputVolume={setInputVolume}
      mediaState={{ micEnabled: mic, camEnabled: cameraIds.includes(0), deafened }}
      onMic={toggleMic} onDeafen={toggleDeafen} onCamera={toggleCamera} onEnd={endCall}
      volume={levels[person.sid] ?? .75} muted={mutedPeople.includes(person.sid)}
      onVolume={value => setLevels(previous => ({ ...previous, [person.sid]: value }))}
      onMute={() => setMutedPeople(previous => previous.includes(person.sid) ? previous.filter(sid => sid !== person.sid) : [...previous, person.sid])}
      onGoToProfile={() => navigateProfile(person)} onMessage={navigateMessage} messageAllowed={messageAllowed}
      messageNotice="This account cannot receive a message from you. Check their profile." /> : null}
    {!person && !minimized ? <button className="call-preview-open" onClick={() => setPanel(!panel)} aria-label="Preview scenarios">Preview</button> : null}
    {panel && !minimized ? <div className="call-preview-panel"><strong>Call UI preview</strong><small>Simulated people, permissions and cameras · no call</small>
      <div>{[1, 2, 3, 4].map(n => <button key={n} aria-pressed={count === n} onClick={() => changeRoster(n)}>{n} {n === 1 ? 'person' : 'people'}</button>)}</div>
      <div>{[0, 1, 2, 3, 4].filter(n => n <= count).map(n => <button key={n} aria-pressed={cameraIds.length === n} onClick={() => setCameraIds(Array.from({ length: n }, (_, i) => i))}>{n} cameras</button>)}</div>
      <div><button onClick={() => startCall('dm')}>Start DM audio call</button><button onClick={() => startCall('dm', { camEnabled: true })}>Start DM video call</button><button onClick={() => startCall('group')}>Start group audio call</button><button onClick={() => startCall('group', { camEnabled: true })}>Start group video call</button><button onClick={() => { setStartedAt(Date.now() - 25_000); setUnansweredDeadline(Date.now() + CALL_WAIT_MS + 5000); setAnswered(false); setCount(1); setPanel(false); }}>Ringing at 25s</button><button onClick={() => { setStartedAt(Date.now() - (CALL_RING_MS + CALL_WAIT_MS - 5000)); setUnansweredDeadline(Date.now() + 5_000); setAnswered(false); setCount(1); setPanel(false); }}>Unanswered at 85s</button></div>
      <div><button aria-pressed={callKind === 'dm'} onClick={() => { setCallKind(value => value === 'dm' ? 'group' : 'dm'); setTitle(''); }}>DM call</button></div>
      <div><button aria-pressed={peerStates} onClick={() => setPeerStates(!peerStates)}>Peer muted states</button><button aria-pressed={speaking} onClick={() => setSpeaking(!speaking)}>Speaking</button><button aria-pressed={failedCamera} onClick={() => setFailedCamera(!failedCamera)}>Camera failure</button></div>
      <div><button aria-pressed={messageAllowed} onClick={() => setMessageAllowed(!messageAllowed)}>Messages allowed</button><button onClick={() => { setAnswered(true); setStartedAt(Date.now() - (25 * 3600 + 40 * 60 + 33) * 1000); }}>Long duration</button><button onClick={() => setPanel(false)}>Hide panel</button></div>
    </div> : null}
  </main>;
}
createRoot(document.getElementById('call-preview-root')).render(<Preview />);
