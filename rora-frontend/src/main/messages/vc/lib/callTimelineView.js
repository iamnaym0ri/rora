import { callTimestamp } from './callDuration.js';
import { CALL_RING_MS } from './callRinging.js';

// What a call card in a conversation shows (owner, 6 Nov):
//  - 'ringing': the call is ringing          -> "@x is calling · join"
//  - 'waiting': ringing is over, the caller stays one more minute
//                                             -> "@x is in a call · join now"
//  - 'active':  the call was answered and is still on
//  - 'made':    an answered call that ended   -> green phone
//  - 'missed':  ended without being answered  -> red slashed phone · call now
// The server's lifecycle is the authority; the local clock only moves a
// ringing card to waiting between two reads. Joining stays a server decision.
export function callTimelineView({ active, lifecycle, startedAt, now }) {
  const lifecycleV2 = lifecycle?.version === 2;
  const answered = Boolean(lifecycle?.answeredAt) || lifecycle?.state === 'answered';
  if (!active) return lifecycleV2 && !answered ? 'missed' : 'made';
  if (!lifecycleV2 || answered) return 'active';
  if (lifecycle.state === 'waiting') return 'waiting';
  const start = callTimestamp(startedAt);
  const ringUntil = callTimestamp(lifecycle.ringingUntil) ?? (start == null ? null : start + CALL_RING_MS);
  return ringUntil != null && Number.isFinite(now) && now >= ringUntil ? 'waiting' : 'ringing';
}
