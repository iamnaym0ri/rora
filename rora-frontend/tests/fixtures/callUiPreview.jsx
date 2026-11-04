/* eslint-disable react-refresh/only-export-components */
// DEBUG_ONLY_CALL_UI_PREVIEW: no Auth, network transport, SDK room or device media.
import { useCallback, useState } from 'react';
import { Home, MessageCircle, UserRound, Layers } from 'lucide-react';
import CallProfilePeek from '../../src/main/messages/vc/components/CallProfilePeek.jsx';
import CallBubble from '../../src/main/messages/vc/components/CallBubble.jsx';
import { createRoot } from 'react-dom/client';
import CallScene from '../../src/main/messages/vc/components/CallScene.jsx';
import './callUiPreview.css';

function art(index, wide = false) {
  const colors = ['#cc567e', '#538da5', '#c58b46', '#8070bd'];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${wide ? 480 : 200}" height="${wide ? 800 : 200}" viewBox="0 0 ${wide ? '480 800' : '200 200'}"><rect width="100%" height="100%" fill="${colors[index]}"/><circle cx="${wide ? 240 : 100}" cy="${wide ? 330 : 90}" r="${wide ? 150 : 66}" fill="#ffffff22"/><path d="M0 ${wide ? 650 : 160} L${wide ? 480 : 200} ${wide ? 470 : 100} V800 H0Z" fill="#0002"/><text x="50%" y="56%" text-anchor="middle" font-family="sans-serif" font-size="${wide ? 80 : 72}" fill="white">${String.fromCharCode(65 + index)}</text></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}
function PreviewActivity() {
  const [tab, setTab] = useState('Connections'), [detail, setDetail] = useState('');
  return <div className="call-preview-activity">
    <div role="tablist" aria-label="Profile activity">{['Connections', 'Activity'].map(name => <button role="tab" aria-selected={tab === name} key={name} onClick={() => { setTab(name); setDetail(''); }}>{name}</button>)}</div>
    <div role="tabpanel">{tab === 'Connections' ? <button className="call-preview-activity-row" onClick={() => setDetail(detail ? '' : 'A place for music, shared through Rora.')}><span className="call-preview-service">♫</span><span>Music<small>{detail || 'Explore connection'}</small></span></button>
      : <button className="call-preview-activity-row" onClick={() => setDetail(detail ? '' : 'A quiet corner for ideas and things worth keeping.')}><span className="call-preview-service">✳</span><span>Evening circle<small>{detail || 'Active in a Verse'}</small></span></button>}</div>
  </div>;
}
function Preview() {
  const [count, setCount] = useState(1), [cameras, setCameras] = useState(0), [speaking, setSpeaking] = useState(true);
  const [mic, setMic] = useState(true), [deafened, setDeafened] = useState(false), [ended, setEnded] = useState(false), [panel, setPanel] = useState(false);
  const [title, setTitle] = useState('Rora call'), [startedAt, setStartedAt] = useState(Date.now);
  const [minimized, setMinimized] = useState(false), [person, setPerson] = useState(null), [page, setPage] = useState('Feed');
  const closeProfile = useCallback(() => setPerson(null), []);
  const participants = Array.from({ length: count }, (_, i) => ({ sid: `preview-${i}`, identity: `preview-${i}`, name: ['Alex', 'Blair', 'Casey', 'Drew'][i],
    avatar: i === 0 ? '' : art(i), previewVideo: art(i, true), isLocal: i === 0, camOn: i < cameras, isSpeaking: speaking && (i === 1 || count === 1 || count === 4 && i > 1), isMuted: i === 0 && !mic, deafened: i === 0 && deafened }));
  const content = <div className="call-profile-static-post"><h3>Evening circle</h3><p>A little space for the things that inspire me.</p><div className="call-preview-art" /></div>;
  return <main className="call-preview">
    {minimized ? <div className="call-preview-workspace"><header><strong>Rora</strong><small>Preview workspace</small></header><h1>{page}</h1>
      {page === 'Profile' ? <><h2>{person?.label || 'Alex'}</h2><PreviewActivity />{content}</> : <><p>Browse while your call stays with you.</p><div className="call-preview-art" /><div className="call-preview-art second" /></>}
      <nav>{[['Feed', Home], ['Messages', MessageCircle], ['Verses', Layers], ['Profile', UserRound]].map(([name, Icon]) => <button key={name} aria-label={name} aria-pressed={page === name} onClick={() => setPage(name)}><Icon size={21} /></button>)}</nav>
    </div> : <CallScene key={`${count}-${ended}`} preview participants={ended ? [] : participants} title={ended ? 'Call ended' : title}
      startedAt={startedAt} onRename={next => setTitle(next)} onProfile={setPerson}
      mediaState={{ micEnabled: mic, camEnabled: cameras > 0, deafened }}
      onMic={() => setMic(!mic)} onDeafen={() => { setDeafened(!deafened); setMic(false); }}
      onCamera={() => setCameras(cameras ? 0 : 1)} onEnd={() => setEnded(true)}
      onMinimize={() => { setMinimized(true); setPanel(false); }} />}
    {minimized && !ended ? <CallBubble participants={participants} onRestore={() => { setMinimized(false); setPerson(null); }} /> : null}
    {!minimized && person ? <CallProfilePeek person={person} profile={{ ...person, username: person.label.toLowerCase(), bio: 'Collecting moments, music and little ideas.' }}
      onClose={closeProfile} onGoToProfile={() => { setMinimized(true); setPage('Profile'); }} activity={<PreviewActivity />} content={content} /> : null}
    {!person && !minimized ? <button className="call-preview-open" onClick={() => setPanel(!panel)} aria-label="Preview scenarios">Preview</button> : null}
    {panel && !minimized ? <div className="call-preview-panel"><strong>Call UI preview</strong><small>Simulated people and cameras · no call</small>
      <div>{[1, 2, 4].map(n => <button key={n} aria-pressed={count === n} onClick={() => { setCount(n); setCameras(0); if (ended) setStartedAt(Date.now()); setEnded(false); }}>{n} {n === 1 ? 'person' : 'people'}</button>)}</div>
      <div>{[0, 1, 2, 4].filter(n => n <= count).map(n => <button key={n} aria-pressed={cameras === n} onClick={() => setCameras(n)}>{n} cameras</button>)}</div>
      <div><button aria-pressed={speaking} onClick={() => setSpeaking(!speaking)}>Speaking</button><button onClick={() => setPanel(false)}>Hide panel</button></div>
    </div> : null}
  </main>;
}
createRoot(document.getElementById('call-preview-root')).render(<Preview />);
