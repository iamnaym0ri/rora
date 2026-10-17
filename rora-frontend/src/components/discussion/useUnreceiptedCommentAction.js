import { useCallback, useEffect, useRef, useState } from 'react';
import axios from '../../axios.jsx';
import { recoveryOwner, recoveryStore } from '../../platform/browserRecovery.js';
import { useDurableDraft } from '../../platform/useDurableDraft.js';

const storageType = value => value ? 'action' : 'draft';
const listeners = new Set();
// Legacy Profile publications have no server operation receipt. Dispatch at
// most once; a failed transport cannot authorize another POST or a fabricated
// Main-comment receipt lookup. This adapter retires when the server publishes
// a canonical receipt contract for this distinct resource.
export default function useUnreceiptedCommentAction(scope, resource, accountId) {
  const key = `draft:${scope}:create`;
  const [, setPending] = useDurableDraft(`${scope}:create`, false, { accountId, storageType });
  const [, update] = useState(0);
  useEffect(() => {
    if (!resource.unreceipted) return undefined;
    const listener = () => update(value => value + 1);
    listeners.add(listener);
    return () => listeners.delete(listener);
  }, [resource.unreceipted]);
  const flight = useRef(false);
  const saved = useCallback(() => recoveryStore.get(accountId, key) || null, [accountId, key]);
  const publish = value => {
    setPending(value);
    // A response can arrive after leaving and reopening the same resource.
    // The currently mounted controller must observe that durable result too.
    for (const listener of listeners) listener();
  };
  const clear = () => { publish(false); return true; };
  const submit = async fields => {
    if (flight.current || saved()) throw Error('A previous submission is still unresolved. Your text is kept.');
    const current = recoveryOwner(accountId);
    if (!current()) throw Error('The active account changed.');
    flight.current = true;
    const row = { id: crypto.randomUUID(), at: Date.now(), state: 'sending', noReceipt: true, attempts: 0,
      endpoint: resource.endpoint, snapshot: { format: 'json', fields, files: [] } };
    let attempted = false;
    try {
      publish(row);
      if (!await recoveryStore.flush() || !current() || saved()?.id !== row.id) throw Error('This device could not save the submission. Your draft is kept.');
      attempted = true;
      publish({ ...row, attempts: 1 });
      const response = await axios.post(resource.endpoint, resource.createBody(fields.text, fields.parentCommentId));
      if (current() && saved()?.id === row.id) {
        // Only the endpoint's canonical create response can clear saved intent.
        if (response.status !== 201) throw Error('The comment outcome could not be confirmed. Your saved text is kept.');
        resource.acknowledge(response.data, fields, { accountId });
        publish({ ...row, stopped: saved()?.stopped, attempts: 1, state: 'confirmed', result: response.data });
      }
      return response;
    } catch (failure) {
      if (current() && saved()?.id === row.id) {
        const definite = !attempted || [400, 401, 403, 404, 413, 422, 429].includes(failure?.response?.status);
        publish({ ...row, stopped: saved()?.stopped, attempts: attempted ? 1 : 0, state: definite ? 'failed' : 'unknown',
          message: definite ? failure?.response?.data?.error || failure.message : 'This comment may already be sent. Its original text is kept; sending again is paused.' });
      }
      throw failure;
    } finally { flight.current = false; }
  };
  return {
    pending: saved(), saved, submit, clear,
    check: async () => saved()?.state === 'confirmed' ? { data: saved().result } : null,
    stop: async () => {
      const row = saved();
      if (row?.state === 'failed') clear();
      else if (row) publish({ ...row, stopped: true });
      await recoveryStore.flush();
    },
  };
}
