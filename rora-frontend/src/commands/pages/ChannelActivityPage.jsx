import { useEffect, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import axios from '../../axios.jsx';
import { useVerse } from '../../verseContext.js';
import { can, VERSE_CAPABILITY } from '../verseAuthority.js';
import './channelTasks.css';

export default function ChannelActivityPage({ actor, channelId }) {
  const { verseId } = useVerse();
  const [windowSize, setWindowSize] = useState('7d');
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState(null);
  const [state, setState] = useState('loading');
  const allowed = can(actor, VERSE_CAPABILITY.MODERATION_REVIEW);
  useEffect(() => {
    if (!allowed) return;
    const controller = new AbortController();
    setState('loading'); setResult(null);
    axios.get(`/verses/${verseId}/channels/${channelId}/analytics`, { params: { window: windowSize }, signal: controller.signal })
      .then(({ data }) => { if (!controller.signal.aborted) { setResult(data); setState(data?.available === false ? 'unavailable' : 'ready'); } })
      .catch(() => { if (!controller.signal.aborted) setState('unavailable'); });
    return () => controller.abort();
  }, [allowed, channelId, revision, verseId, windowSize]);
  if (!allowed) return null;
  return <section className="ch-tasks" aria-label="Channel activity">
    <h3>Channel activity</h3>
    <label>Period <select aria-label="Channel activity period" value={windowSize} onChange={e => setWindowSize(e.target.value)}>
      <option value="24h">24 hours</option><option value="7d">7 days</option><option value="30d">30 days</option>
    </select></label>
    <button type="button" aria-label="Refresh channel activity" disabled={state === 'loading'} onClick={() => setRevision(value => value + 1)}><RotateCcw size={20} /></button>
    {state !== 'ready' ? <p role="status">{state === 'loading' ? 'Loading activity…' : 'Channel activity is temporarily unavailable.'}</p>
      : <dl>{Object.entries({ messages: 'Messages', active_senders: 'People posting', pins: 'Pins' }).map(([key, label]) => {
        const metric = result?.metrics?.[key];
        return <div key={key}><dt>{label}</dt><dd>{metric?.available !== false && metric?.state === 'ok' && Number.isFinite(metric.value) ? metric.value : 'Unavailable'}</dd></div>;
      })}</dl>}
  </section>;
}
