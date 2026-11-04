/* eslint-disable react-refresh/only-export-components */
// DEBUG_ONLY_CALL_UI_PREVIEW: no Auth, network transport, SDK room or device media.
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import CallScene from '../../src/main/messages/vc/components/CallScene.jsx';
import './callUiPreview.css';

function art(index, wide = false) {
  const colors = ['#cc567e', '#538da5', '#c58b46', '#8070bd'];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${wide ? 480 : 200}" height="${wide ? 800 : 200}" viewBox="0 0 ${wide ? '480 800' : '200 200'}"><rect width="100%" height="100%" fill="${colors[index]}"/><circle cx="${wide ? 240 : 100}" cy="${wide ? 330 : 90}" r="${wide ? 150 : 66}" fill="#ffffff22"/><path d="M0 ${wide ? 650 : 160} L${wide ? 480 : 200} ${wide ? 470 : 100} V800 H0Z" fill="#0002"/><text x="50%" y="56%" text-anchor="middle" font-family="sans-serif" font-size="${wide ? 80 : 72}" fill="white">${String.fromCharCode(65 + index)}</text></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}
function Preview() {
  const [count, setCount] = useState(2), [cameras, setCameras] = useState(0), [speaking, setSpeaking] = useState(true);
  const [mic, setMic] = useState(true), [deafened, setDeafened] = useState(false), [ended, setEnded] = useState(false), [panel, setPanel] = useState(true);
  const participants = Array.from({ length: count }, (_, i) => ({ sid: `preview-${i}`, identity: `preview-${i}`, name: ['Alex', 'Blair', 'Casey', 'Drew'][i],
    avatar: art(i), previewVideo: art(i, true), isLocal: i === 0, camOn: i < cameras, isSpeaking: speaking && (i === 1 || count === 1 || count === 4 && i > 1), isMuted: i === 0 && !mic, deafened: i === 0 && deafened }));
  return <main className="call-preview">
    <CallScene key={`${count}-${ended}`} preview participants={ended ? [] : participants} title={ended ? 'Call ended' : count > 2 ? 'Evening circle' : 'Rora call'}
      mediaState={{ micEnabled: mic, camEnabled: cameras > 0, deafened }}
      onMic={() => setMic(!mic)} onDeafen={() => { setDeafened(!deafened); setMic(false); }}
      onCamera={() => setCameras(cameras ? 0 : 1)} onEnd={() => setEnded(true)}
      onMinimize={() => setPanel(!panel)} />
    <button className="call-preview-open" onClick={() => setPanel(!panel)} aria-label="Preview scenarios">Draft 1</button>
    {panel ? <div className="call-preview-panel"><strong>Call UI preview</strong><small>Simulated people and cameras · no call</small>
      <div>{[1, 2, 4].map(n => <button key={n} aria-pressed={count === n} onClick={() => { setCount(n); setCameras(0); setEnded(false); }}>{n} {n === 1 ? 'person' : 'people'}</button>)}</div>
      <div>{[0, 1, 2, 4].filter(n => n <= count).map(n => <button key={n} aria-pressed={cameras === n} onClick={() => setCameras(n)}>{n} cameras</button>)}</div>
      <div><button aria-pressed={speaking} onClick={() => setSpeaking(!speaking)}>Speaking</button><button onClick={() => setPanel(false)}>Hide panel</button></div>
    </div> : null}
  </main>;
}
createRoot(document.getElementById('call-preview-root')).render(<Preview />);
