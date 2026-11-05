import { useEffect, useState } from 'react';
import { Phone, PhoneOff } from 'lucide-react';
import { callTimestamp, formatCallDuration } from '../lib/callDuration.js';
import './callTimelineCard.css';

// Presentation only. The caller supplies authorized, authoritative session state
// and a join callback; this card never creates chat messages or guesses access.
export default function CallTimelineCard({ callerUsername, startedAt, endedAt, active = false, canJoin = false, onJoin, durationSeconds }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!active) return undefined;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [active, startedAt]);
  const start = callTimestamp(startedAt), end = active ? now : callTimestamp(endedAt);
  const duration = !active && Number.isFinite(durationSeconds) ? formatCallDuration(durationSeconds * 1000)
    : start != null && end != null ? formatCallDuration(end - start) : null;
  return <article className={`call-timeline-card${active ? ' is-active' : ''}`}>
    <span className="call-timeline-icon" aria-hidden="true">{active ? <Phone size={22} /> : <PhoneOff size={22} />}</span>
    <div><strong>{callerUsername ? `@${String(callerUsername).replace(/^@+/, '')}` : 'A participant'} started a call</strong>
      <p>{active ? `In call${duration ? ` · ${duration}` : ''}` : duration ? `Lasted ${duration}` : 'Call ended'}</p>
      {active && canJoin && onJoin ? <button type="button" onClick={onJoin}>Join call</button> : null}
    </div>
  </article>;
}
