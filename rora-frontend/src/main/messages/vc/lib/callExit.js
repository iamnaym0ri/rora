// A user-driven termination retry checks current status first. Never rejoin/create.
export async function exitCall({ sessionId, threadId, scope, endpoint, get, post, attempt }) {
  if (!sessionId || !threadId || !scope) return { confirmed: false };
  if (attempt.busy || attempt.count >= 3) return { confirmed: false };
  attempt.busy = true;
  attempt.pending = true;
  attempt.sessionId = sessionId;
  try {
    if (attempt.count) {
      const { data } = await get('/rora/main/calls/active', { params: { threadId: String(threadId), ...scope } });
      if (!data || !Object.hasOwn(data, 'activeCall')) return { confirmed: false };
      if (data.activeCall && String(data.activeCall.id) !== String(sessionId)) { attempt.pending = false; return { confirmed: true }; }
      if (data.activeCall === null && !attempt.cleanupPending) { attempt.pending = false; return { confirmed: true }; }
    }
    attempt.count++;
    const { data } = await post(endpoint, { sessionId, ...scope });
    const terminal = endpoint.endsWith('/end') ? data?.session?.status === 'ended' : data?.callEnded === true;
    attempt.cleanupPending = terminal && (data?.participantsClosed !== true || data?.providerRoomClosed !== true);
    const confirmed = endpoint.endsWith('/leave') && data?.ok === true && data?.callEnded === false
      || terminal && !attempt.cleanupPending;
    attempt.pending = !confirmed;
    return { confirmed, terminal };
  } finally { attempt.busy = false; }
}
