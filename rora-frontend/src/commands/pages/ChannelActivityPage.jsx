import { useState } from 'react';
import { RotateCcw } from 'lucide-react';
import axios from '../../axios.jsx';
import { useVerse } from '../../verseContext.js';
import { can, VERSE_CAPABILITY } from '../verseAuthority.js';
import useCommandRead from './useCommandRead.js';
import './channelTasks.css';

export default function ChannelActivityPage({ actor, channelId }) {
  const { verseId } = useVerse();
  const [windowSize, setWindowSize] = useState('7d');
  const allowed = can(actor, VERSE_CAPABILITY.MODERATION_REVIEW);
  const { data: result, state, load } = useCommandRead(`verse:${verseId}:activity:${channelId}:${windowSize}`, async ({ signal }) => {
    const { data } = await axios.get(`/verses/${verseId}/channels/${channelId}/analytics`, { signal, roraLocalVerseRead: true, params: { window: windowSize } });
    return data;
  }, allowed);
  if (!allowed) return null;
  return <section className="ch-tasks" aria-label="Channel activity">
    <h3>Channel activity</h3>
    <label>Period <select aria-label="Channel activity period" value={windowSize} onChange={e => setWindowSize(e.target.value)}>
      <option value="24h">24 hours</option><option value="7d">7 days</option><option value="30d">30 days</option>
    </select></label>
    {state === 'error' && <button type="button" aria-label="Retry channel activity" onClick={load}><RotateCcw size={20} /></button>}
    {state !== 'ready' && <p role="status">{state === 'loading' ? 'Loading activity…' : state === 'denied' ? 'You no longer have access to this page.' : 'Channel activity is temporarily unavailable.'}</p>}
    {result && <dl>{Object.entries({ messages: 'Messages', active_senders: 'People posting', pins: 'Pins' }).map(([key, label]) => {
      const metric = result?.summary?.metrics?.[key];
      return <div key={key}><dt>{label}</dt><dd>{metric?.available !== false && metric?.state === 'ok' && Number.isFinite(metric.value) ? metric.value : 'Unavailable'}</dd></div>;
    })}</dl>}
  </section>;
}
