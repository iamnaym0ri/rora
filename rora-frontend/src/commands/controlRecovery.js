import { commandOutcome } from './commandOutcome.js';
import { reportChangeResult, reportStatusMessage } from './governanceContract.js';

// C6-OPS: each check is bounded; a retry is an explicit action and always reads
// first. Never derive a retry payload from the currently edited form.
const matches = (row, body) => row && Object.entries(body || {}).every(([key, value]) =>
  (row[key] ?? '') === (value ?? ''));
const unknown = message => ({ message, confirmed: false });
const ready = message => ({ confirmed: true, message });
const stopped = message => ({ finished: true, message });

export function createControlRecovery(api, { verseId, actorId, ownerId }) {
  const base = `/verses/${encodeURIComponent(String(verseId))}`;
  const classify = submitted => {
    const path = submitted?.url?.startsWith(`${base}/`) ? submitted.url.slice(base.length) : '';
    const method = submitted?.method?.toLowerCase();
    if (/^\/moderation\/reports\/[^/]+$/.test(path) && method === 'patch') return 'report';
    if (/^\/rooms(?:\/[^/]+(?:\/channels)?)?$/.test(path) || /^\/channels\/[^/]+$/.test(path)) {
      if (['post', 'patch', 'delete'].includes(method)) return 'rooms';
    }
    if (path === '/invites' && method === 'post') return 'invite-create';
    if (/^\/invites\/id\/[^/]+$/.test(path) && method === 'delete') return 'invite-revoke';
    return null;
  };
  const recover = async (submitted, { retry = false, live = () => true } = {}) => {
    const kind = classify(submitted);
    if (!kind) return stopped('The outcome is still unknown. Review the current value before making another change. Your submitted fields are kept.');
    const request = async () => {
      if (!live()) return null;
      try {
        const response = submitted.method === 'delete' ? await api.delete(submitted.url)
          : await api[submitted.method](submitted.url, structuredClone(submitted.body));
        return { response };
      } catch (error) { return { error }; }
    };
    try {
      if (kind === 'report') {
        const { data } = await api.get(submitted.url, { roraLocalVerseRead: true });
        const report = data?.report;
        if (data?.available === false || String(report?.id) !== submitted.url.split('/').at(-1)) throw new Error('unavailable');
        const final = ['resolved', 'dismissed'].includes(report.status);
        const own = actorId != null && String(report.resolved_by) === String(actorId);
        const same = matches(report, submitted.body);
        if (final && !own && (!submitted.body?.resolution_action || submitted.body?.status)) return { ...stopped(reportStatusMessage(report, { ownerId })
          + (submitted.body?.resolution_action ? ' The content change is not confirmed. Check the content before another action.' : '')), report, conflict: true };
        if (same && !submitted.body?.resolution_action) return { ...ready(own
          ? 'Your report decision is confirmed.' : 'The report has the requested status. Who made the change is not confirmed.'), report };
        if (!retry) return { ...unknown(submitted.body?.resolution_action
          ? 'The report was checked. The content change is not confirmed. You can retry the same content change.'
          : 'The report was checked. Your decision is not confirmed. You can retry the same decision.'), canRetry: true };
        const answer = await request();
        if (!answer) return unknown('The account changed. Check again before continuing.');
        const result = reportChangeResult(report.id, { ...answer, ownerId });
        // Replayed confirms the decision, not a remove/restore effect.
        if (result.outcome.outcomeState === 'confirmed' && submitted.body?.resolution_action && result.target?.ok !== true) {
          return { ...stopped('The report decision is saved. The content change is not confirmed. Check the content before another action.'), outcomeState: 'partial' };
        }
        return { ...result.outcome, report: result.report, conflict: result.conflict, confirmed: result.outcome.outcomeState === 'confirmed',
          finished: !['uncertain'].includes(result.outcome.outcomeState), rateLimited: result.outcome.rateLimited };
      }
      if (kind.startsWith('invite')) {
        const { data } = await api.get(`${base}/invites`, { roraLocalVerseRead: true });
        if (data?.available === false || !Array.isArray(data?.invites)) throw new Error('unavailable');
        if (kind === 'invite-create') return { ...stopped('Existing invite links checked. Creation is still unconfirmed; a lost share link cannot be recovered. Review Invite links before creating another.'),
          links: data.invites.map(item => ({ id: item.id, tail: item.token_tail, status: item.status })) };
        const row = data.invites.find(item => String(item.id) === submitted.url.split('/').at(-1));
        if (row?.status === 'revoked') return ready('Invite link revoked.');
        if (!row) return stopped('This link is not in the current invite list. Revocation is unconfirmed.');
        if (!retry) return { ...unknown('The link is not recorded as revoked. You can retry the same revocation.'), canRetry: true };
      }
      if (kind === 'rooms') {
        const read = async () => {
          const { data } = await api.get(`${base}/rooms`, { roraLocalVerseRead: true });
          if (data?.available === false || !Array.isArray(data?.rooms)) throw new Error('unavailable');
          const path = submitted.url.slice(base.length).split('/').filter(Boolean);
          const channel = path[0] === 'channels' || path[2] === 'channels';
          const list = !channel ? data.rooms : path[2] === 'channels'
            ? (data.rooms.find(room => String(room.id) === path[1])?.channels || [])
            : data.rooms.flatMap(room => room.channels || []);
          const row = submitted.method === 'post' ? list.find(item =>
            channel ? item.slug === submitted.body.slug : item.name === submitted.body.name)
            : list.find(item => String(item.id) === path[1]);
          if (submitted.method === 'delete' && !row) return ready('The item is no longer in the active list.');
          if (submitted.method === 'delete') return { ...unknown('The item is still in the active list. You can retry the same archive action.'), canRetry: true };
          if (matches(row, submitted.body)) return ready(`${channel ? 'Channel' : 'Room'} ${row.name || ''}: the saved values match your change.`);
          if (submitted.method === 'post' && row) return stopped('An item with that name already exists with different values. Review it before editing.');
          if (submitted.method !== 'post' && !row) return stopped('This item is no longer available. Your submitted fields are kept.');
          return { ...unknown('The saved values do not match your change. You can retry the same change.'), canRetry: true };
        };
        const status = await read();
        if (!status.canRetry || !retry) return status;
        const answer = await request();
        if (!answer) return unknown('The account changed. Check again before continuing.');
        if (answer.error?.response?.status === 409) return read();
        const outcome = commandOutcome(answer);
        if (outcome.outcomeState === 'confirmed') return read();
        return { ...outcome, confirmed: outcome.outcomeState === 'confirmed', finished: outcome.outcomeState !== 'uncertain' };
      }
      const answer = await request();
      if (!answer) return unknown('The account changed. Check again before continuing.');
      const outcome = commandOutcome(answer);
      if (outcome.outcomeState === 'confirmed') return ready('Invite link revoked.');
      return { ...outcome, confirmed: outcome.outcomeState === 'confirmed', finished: outcome.outcomeState !== 'uncertain' };
    } catch (error) {
      if ([401, 403].includes(error?.response?.status)) return stopped('You no longer have permission to check this change. Its outcome is still unknown; your submitted fields are kept.');
      if (kind === 'report' && error?.response?.status === 404 && error.response.data?.code === 'REPORT_NOT_FOUND' && error.response.data.available === true) {
        return stopped('This report is no longer available. Its decision is unconfirmed; your submitted fields are kept.');
      }
      return unknown('Status couldn’t be loaded. Your submitted change is kept. Try checking again later.');
    }
  };
  recover.supports = submitted => Boolean(classify(submitted));
  return recover;
}
