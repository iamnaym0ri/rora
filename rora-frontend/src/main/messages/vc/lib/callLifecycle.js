export const CALL_STATES = ['ringing', 'waiting', 'answered', 'ended'];
export function callCard(value, target, sessionId) {
  if (!value || value.kind !== 'call' || !value.sessionId || !['active', 'ended'].includes(value.status)
    || value.scope !== target.scope || String(value.threadId) !== String(target.threadId)
    || (target.scope === 'verse' && value.verseKey !== target.verseKey)
    || (sessionId != null && String(value.sessionId) !== String(sessionId))) return null;
  const lifecycle = value.lifecycle;
  if (lifecycle && (lifecycle.version !== 2 || !CALL_STATES.includes(lifecycle.state)
    || !Number.isFinite(Date.parse(lifecycle.serverNow)) || (lifecycle.state === 'ended') !== (value.status === 'ended'))) return null;
  return { ...value, canJoin: value.status === 'active' && value.canJoin === true };
}
export function sessionFromCard(card) {
  return { id: card.sessionId, scope: card.scope, thread_id: card.threadId, verse_key: card.verseKey,
    creator_user_id: card.caller?.kind === 'user' ? card.caller.id : null,
    creator_subaccount_id: card.caller?.kind === 'persona' ? card.caller.id : null,
    status: card.status, video: card.video === true, created_at: card.startedAt, ended_at: card.endedAt, lifecycle: card.lifecycle };
}
export function mergeCallTimeline(messages, calls) {
  return [...messages.map(message => ({ message, at: Date.parse(message.createdAt || message.created_at) || 0 })),
    ...calls.map(call => ({ call, at: Date.parse(call.startedAt) || 0 }))].sort((a, b) => a.at - b.at);
}
