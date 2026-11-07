import { useEffect, useState } from 'react';
import { Phone, PhoneOff } from 'lucide-react';
import { callTimestamp, formatCallDuration } from '../lib/callDuration.js';
import { callTimelineView } from '../lib/callTimelineView.js';
import './callTimelineCard.css';

// Presentation only. The caller supplies authorized, authoritative session state
// and the join / call-back actions; this card never creates chat messages or
// guesses access. What each state shows is described in callTimelineView.js.
export default function CallTimelineCard({ callerUsername, startedAt, endedAt, active = false, canJoin = false, onJoin, durationSeconds,
  lifecycle = null, viewerIsCaller = false, onCallBack, callBackDisabled = false }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!active) return undefined;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [active, startedAt]);
  const view = callTimelineView({ active, lifecycle, startedAt, now });
  const start = callTimestamp(startedAt), end = active ? now : callTimestamp(endedAt);
  const duration = !active && Number.isFinite(durationSeconds) ? formatCallDuration(durationSeconds * 1000)
    : start != null && end != null ? formatCallDuration(end - start) : null;
  const name = callerUsername ? `@${String(callerUsername).replace(/^@+/, '')}` : 'A participant';
  const join = label => (canJoin && onJoin ? <> <button type="button" className="call-timeline-link" onClick={onJoin}>{label}</button></> : null);
  let title, detail = null;
  if (view === 'ringing' && !viewerIsCaller) title = <>{name} is calling{join('join')}</>;
  else if (view === 'waiting' && !viewerIsCaller) title = <>{name} is in a call{join('join now')}</>;
  else if (view === 'missed') {
    // Owner, 6 Nov: "Missed call from @x call now", with "Missed call" kept
    // below. The caller's own unanswered call reads as theirs, not as missed.
    const callNow = onCallBack ? <> <button type="button" className="call-timeline-link" disabled={callBackDisabled} onClick={onCallBack}>call now</button></> : null;
    title = viewerIsCaller ? <>{name} started a call{callNow}</> : <>Missed call from {name}{callNow}</>;
    detail = viewerIsCaller ? 'No answer' : 'Missed call';
  } else if (view === 'ringing' || view === 'waiting') {
    title = <>{name} started a call</>;
    detail = view === 'ringing' ? 'Calling…' : 'Waiting for an answer…';
  } else if (view === 'active') {
    title = <>{name} started a call{join('join')}</>;
    detail = `In call${duration ? ` · ${duration}` : ''}`;
  } else {
    title = <>{name} started a call</>;
    detail = duration ? `Lasted ${duration}` : 'Call ended';
  }
  return <article className={`call-timeline-card is-${view}`}>
    <span className="call-timeline-icon" aria-hidden="true">{view === 'missed' ? <PhoneOff size={22} /> : <Phone size={22} />}</span>
    <div>
      <strong>{title}</strong>
      {detail ? <p>{detail}</p> : null}
    </div>
  </article>;
}
