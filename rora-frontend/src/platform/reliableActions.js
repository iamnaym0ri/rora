import { textScreeningOutcome } from './textScreeningOutcome.js';
import { heldOperationResult, heldTextDisposition } from './heldText.js';
import { unusableFileError, unusableFileMessage } from './mediaRefusal.js';
export const ACTION_MAX_AGE = 86400_000;
export const ACTION_MAX_ATTEMPTS = 6;
// Answers to the very first POST of an operation that prove the server stored
// nothing under it: each is given before its row is written (validation,
// upload and body-size limits, access, a missing target; 413/415 also by a
// proxy in front of the API), so the operation is released and a later try is
// a new one.
// Not 409 or 410: the send routes answer those (idempotency_conflict,
// operation_expired, operation_committed_unavailable) when a receipt already
// exists under the operation ID (backend operationIdentity.js), so they cannot
// prove nothing was stored. reliableSendPolicy.js refuses these and those.
export const DEFINITE_REFUSALS = Object.freeze([400, 403, 404, 413, 415, 422]);
const problem = (message, code) => Object.assign(new Error(message), { code, response: { data: { message, code } } });
// Media the server fetches, screens and stores before it answers: picked files,
// and a provider GIF (a `gif` field, form or JSON), which carries no file of
// its own. Release 2.2.19q (list 01, "gifs dont send"): a GIF-only send was
// given text's 30 s bound and was cut off while the server was still importing
// the GIF (originals up to 12 MB and 256 frames), so it never settled as sent.
export const snapshotCarriesMedia = snapshot => Boolean(snapshot?.files?.length)
  || (Array.isArray(snapshot?.fields) ? snapshot.fields.some(([field]) => field === 'gif') : Boolean(snapshot?.fields?.gif));
export const MEDIA_ATTEMPT_TIMEOUT_MS = 900_000;
export function createReliableActions({ store, boundary, http, now = Date.now, uuid = () => crypto.randomUUID(), buildBody = value => value, notify = () => {}, attemptTimeoutMs = 30000, readOperation, allowFirstRefusal = true }) {
  const read = (row, config) => readOperation ? readOperation(row, config) : http.get(`/rora/main/actions/${row.kind}/${row.id}`, config);
  const flights = new Map();
  const removals = new Map();
  const removalResults = new Map();
  const keyFor = scope => `action:${scope}`;
  const get = (account, scope) => {
    const row = store.get(account, keyFor(scope));
    return row?.state === 'sending' && !flights.has(`${account}:${scope}`)
      ? { ...row, state: 'unknown', message: 'This submission was interrupted. Check its outcome or retry the saved submission.' } : row;
  };
  const current = (account, version) => boundary.current(version) && String(boundary.account()) === String(account);
  const persist = async (account, version = boundary.capture()) => {
    if (store.flush && !await store.flush()) throw problem('This device cannot save the submission safely. Keep this screen open or copy your text before reopening Rora.', 'operation_storage_unavailable');
    if (!current(account, version)) throw problem('The active account changed.', 'account_changed');
  };
  const save = (account, scope, row, version) => {
    if (!current(account, version)) throw problem('The active account changed.', 'account_changed');
    if (!store.put(account, keyFor(scope), row, 'action')) throw problem('This device cannot save the submission safely. Copy your text and free storage before trying again.', 'operation_storage_unavailable');
    notify();
  };
  const removeSaved = async (account, scope, version) => {
    const removed = store.removeAndFlush
      ? await store.removeAndFlush(account, keyFor(scope))
      : store.remove(account, keyFor(scope)) && (await persist(account, version), true);
    if (!current(account, version)) throw problem('The active account changed.', 'account_changed');
    if (!removed) throw problem('This device cannot save the removal safely.', 'operation_storage_unavailable');
    notify();
  };
  boundary.onReset(() => { for (const flight of flights.values()) flight.abort(); flights.clear(); removals.clear(); removalResults.clear(); notify(); });
  async function run(account, scope, { snapshot, endpoint, kind, files, bodyOperationId = false, method = 'post', checkOnly = false } = {}) {
    const version = boundary.capture(), flightKey = `${account}:${scope}`;
    if (!current(account, version)) throw problem('Sign in again before sending.', 'account_changed');
    if (flights.has(flightKey)) throw problem('This submission is already in progress.', 'operation_busy');
    let row = get(account, scope);
    if (snapshot) {
      if (row) throw problem('Recover or clear the previous submission first. Your new draft is separate.', 'operation_pending');
      row = { v: 1, id: uuid(), at: now(), attempts: 0, state: 'pending', kind, endpoint, snapshot, ...(method === 'patch' ? { method } : {}), ...(bodyOperationId ? { bodyOperationId: true } : {}) };
      save(account, scope, row, version); // Intent must be durable before POST.
    }
    if (!row || row.v !== 1) throw problem('No compatible saved submission was found.', 'operation_format');
    if (row.fileRefusal) throw problem(unusableFileMessage(row.fileRefusal), 'file_refused');
    if (row.operationDecided && !checkOnly) throw problem('This submission was not sent. Its saved text is kept; use a new submission to send again.', 'operation_decided');
    if (row.stopped && !checkOnly) throw problem('Further attempts were cancelled on this device. The original outcome can still be checked.', 'operation_stopped');
    if (row.failureCode === 'held_text_outcome_unknown' && !checkOnly) throw problem('Delivery could not be confirmed. Check the conversation before sending again.', 'held_text_outcome_unknown');
    if (row.removal || row.state === 'remove_pending') throw problem('Removal is pending. Finish removing this saved submission before sending anything under it.', 'operation_removal_pending');
    const controller = new AbortController();
    flights.set(flightKey, controller);
    const timer = setTimeout(() => controller.abort(), snapshotCarriesMedia(row.snapshot) ? Math.max(attemptTimeoutMs, MEDIA_ATTEMPT_TIMEOUT_MS) : attemptTimeoutMs);
    const guard = () => { if (!current(account, version) || controller.signal.aborted) throw problem('Submission interrupted. Check its outcome before sending again.', 'operation_interrupted'); };
    // Whether this call is making the operation's very first POST: saved by
    // this call or beforehand (prepare, or a saved submission resumed after a
    // restart), it is attempts === 1, because the count is saved before every
    // POST. Never true for a check's answer.
    let firstPost = false;
    try {
      await persist(account, version);
      guard();
      if (row.attempts > 0) {
        try {
          const resolved = await read(row, { signal: controller.signal });
          guard();
          const result = heldOperationResult(resolved, row.id);
          row = { ...row, state: 'confirmed', message: 'Submission confirmed.' };
          save(account, scope, row, version);
          await persist(account, version);
          return result;
        } catch (error) {
          guard();
          if (error?.response?.status === 404 && error?.response?.data?.code === 'operation_cancelled') {
            // Cancelled on the server (a tombstone): it can never commit, so the
            // saved submission is released and its text handed back.
            save(account, scope, { ...row, state: 'remove_pending', removal: 'cancelled', message: 'Rora cancelled this submission. Finish removing it from this device.' }, version);
            await persist(account, version);
            guard();
            await removeSaved(account, scope, version);
            return { cancelled: true, snapshot: row.snapshot };
          }
          if (error?.response?.status !== 404 || error?.response?.data?.code !== 'operation_not_found') throw error;
          guard();
          if (checkOnly) {
            row = { ...row, state: 'unknown', message: 'No committed result is visible yet. Retry uses the same submission ID.' };
            save(account, scope, row, version);
            await persist(account, version);
            return null;
          }
        }
      }
      if (checkOnly) return null;
      if (now() - row.at > ACTION_MAX_AGE || row.attempts >= ACTION_MAX_ATTEMPTS) throw problem('Retry limit reached. You can still check the outcome and copy the saved text.', 'operation_limit');
      const originalBody = await buildBody(row.snapshot, files);
      // Native discussion requires this paired ID. Persist the opt-in with the
      // operation so retries after restart send the exact same JSON/header.
      const body = row.bodyOperationId ? { ...originalBody, operationId: row.id } : originalBody;
      guard();
      row = { ...row, attempts: row.attempts + 1, state: 'sending', message: 'Sending…' };
      save(account, scope, row, version);
      await persist(account, version);
      guard();
      firstPost = row.attempts === 1;
      const response = await http[row.method === 'patch' ? 'patch' : 'post'](row.endpoint, body, { signal: controller.signal, headers: { 'Idempotency-Key': row.id } });
      guard();
      // The original write exists, but this answer is a decision, not a domain
      // payload. Reuse the existing committed-unavailable path and reread it.
      if (response?.data?.code === 'held_text_released' && heldTextDisposition(response.data) === 'sent') {
        throw Object.assign(Error('Submission committed.'), { response: { status: 410,
          data: { ...response.data, code: 'operation_committed_unavailable', committed: true } } });
      }
      save(account, scope, { ...row, state: 'confirmed', message: 'Submission confirmed.' }, version);
      await persist(account, version);
      return response;
    } catch (error) {
      // Cancellation owns the journal transition. A late aborted flight must
      // not recreate its deleted row (or overwrite a server cancellation).
      const liveRow = store.get(account, keyFor(scope));
      if (current(account, version) && liveRow?.id === row.id && !liveRow.stopped && !liveRow.removal && !['confirmed', 'remove_pending'].includes(liveRow.state)) {
        const disposition = heldTextDisposition(error?.response?.data);
        const committed = disposition === 'sent';
        const decided = disposition === 'unsent';
        // A later receipt/access refusal cannot disprove an earlier commit.
        // Only an explicit rejection of this first POST is safely clearable.
        // A typed refusal the server made after checking this operation's
        // receipt ("definite" + "not_committed") is final on any attempt: the
        // receipt check serializes against the commit (media-safety contract).
        const serverDefinite = error?.response?.data?.definite === true
          && (error?.response?.data?.operation?.state === 'not_committed' || error?.response?.data?.code === 'operation_cancelled');
        const heldUncertain = !committed && (error?.response?.data?.code === 'held_text_outcome_unknown' || error?.response?.data?.reason === 'operation_committed');
        const definite = !heldUncertain && (decided || serverDefinite || (allowFirstRefusal && firstPost
          && (DEFINITE_REFUSALS.includes(error?.response?.status) || Boolean(textScreeningOutcome(error)))));
        const fileRefusal = definite && !committed && unusableFileError(error) ? error.response.data.code : '';
        const message = committed ? 'This submission committed, but its content is no longer accessible.'
          : fileRefusal ? unusableFileMessage(fileRefusal)
          : error?.code === 'attachment_reselect' ? error.message
          : definite ? (error?.response?.data?.message || error?.response?.data?.error || 'The server refused this submission. Your draft is preserved.')
          : heldUncertain ? 'Delivery could not be confirmed. Check the conversation before sending again.'
          : 'The outcome is unknown. Check or retry this saved submission; a new send could duplicate it.';
        save(account, scope, { ...row, state: committed ? 'confirmed' : definite ? 'failed' : 'unknown', message,
          failureStatus: Number(error?.response?.status || 0), failureCode: error?.response?.data?.code || error?.code || '', ...(fileRefusal ? { fileRefusal } : {}), committedUnavailable: committed, operationDecided: row.operationDecided || decided }, version);
        await persist(account, version);
      }
      throw error;
    } finally {
      clearTimeout(timer);
      if (flights.get(flightKey) === controller) flights.delete(flightKey);
    }
  }
  // Stage without sending. The caller must await persist() before clearing
  // the composer; run() independently checkpoints the attempt before POST.
  function prepare(account, scope, { snapshot, kind, endpoint, method = 'post', operationId }) {
    const version = boundary.capture();
    if (!current(account, version)) throw problem('Sign in again before sending.', 'account_changed');
    if (get(account, scope)) throw problem('Recover or clear the previous submission first. Your new draft is separate.', 'operation_pending');
    const row = { v: 1, id: operationId || uuid(), at: now(), attempts: 0, state: 'pending', kind, endpoint, snapshot, ...(method === 'patch' ? { method } : {}) };
    save(account, scope, row, version);
    return row;
  }
  // "Remove from this phone": asks the server to cancel the operation first.
  // Cancelled (or never sent): the row is released and its saved text handed
  // back. Committed: the server's result is returned, never described as
  // recalled. No answer or failed cleanup: the original row stays actionable
  // with Send disabled. Only an acknowledged deletion releases it.
  const removalProblem = (row, result) => {
    const detail = row.removal === 'cancelled' ? 'Rora cancelled this message, but this device could not save its removal. It will not be sent again.'
      : row.removal === 'committed' ? 'Rora already received this submission, but this device could not save its local cleanup.'
      : row.removal === 'unattempted' ? 'This message was not sent, but this device could not save its removal.'
      : 'Could not finish removing this message. Sending stays stopped.';
    return Object.assign(problem(`${detail} Its saved information is still available here. Reopen Rora to finish cleanup.`, 'operation_storage_unavailable'), { removalState: row.removal, result });
  };
  async function performRemoval(account, scope, validateResult) {
    const version = boundary.capture(), row = get(account, scope);
    if (!current(account, version) || !row || row.v !== 1) return { state: 'none' };
    flights.get(`${account}:${scope}`)?.abort();
    const cached = removalResults.get(`${account}:${scope}`);
    let removing = row, result = cached?.id === row.id ? cached.result : undefined;
    try {
      if (!row.removal) {
        removing = { ...row, state: 'remove_pending', removal: row.attempts ? 'requested' : 'unattempted', message: 'Removal is pending. Sending stays stopped.' };
        save(account, scope, removing, version);
      }
      // Persist the no-send intent before contacting the server. A restart
      // after server cancellation must never treat this as an unsent draft.
      await persist(account, version);
      if (['requested', 'unknown'].includes(removing.removal) || (removing.removal === 'committed' && !result)) {
        let outcome;
        try {
          const response = await http.post(`/rora/main/actions/${row.kind}/${row.id}/cancel`, {});
          if (!current(account, version)) throw problem('The active account changed.', 'account_changed');
          if (response?.status !== 200 || !['committed', 'cancelled'].includes(response?.data?.state)
            || response.data.operationId != null && response.data.operationId !== row.id) throw problem('The cancellation outcome is unconfirmed.', 'held_text_outcome_unknown');
          outcome = response.data.state;
          result = response?.data?.result;
        } catch (error) {
          if (!current(account, version)) throw error;
          // A lost lookup cannot undo an already established acceptance.
          if (removing.removal === 'committed') throw error;
          outcome = error?.response?.status === 404 && error?.response?.data?.code === 'operation_cancelled' ? 'cancelled' : 'unknown';
        }
        removing = { ...removing, removal: outcome, state: outcome === 'committed' ? 'confirmed' : 'remove_pending',
          message: outcome === 'committed' ? 'Rora already received this submission. Local cleanup is pending.'
            : outcome === 'cancelled' ? 'Rora cancelled this message. Local cleanup is pending.'
            : 'Removal is pending. Sending stays stopped.' };
        if (result) removalResults.set(`${account}:${scope}`, { id: row.id, result });
        save(account, scope, removing, version);
        await persist(account, version);
      }
      if (removing.removal === 'unknown') return { state: 'remove_pending' };
      // A surface can require a usable receipt before releasing its evidence.
      // Failed validation keeps this no-send journal; a later attempt re-reads.
      if (removing.removal === 'committed') {
        try { validateResult?.(result); }
        catch (error) { removalResults.delete(`${account}:${scope}`); throw error; }
      }
      await removeSaved(account, scope, version);
      removalResults.delete(`${account}:${scope}`);
      if (removing.removal === 'committed') return { state: 'committed', result };
      if (removing.removal === 'discarded') return { state: 'discarded' };
      return { state: 'cancelled', snapshot: row.snapshot };
    } catch {
      if (!current(account, version)) throw problem('The active account changed.', 'account_changed');
      notify();
      throw removalProblem(removing, result);
    }
  }
  function cancelOperation(account, scope, { validateResult } = {}) {
    const key = `${account}:${scope}`;
    if (removals.has(key)) return removals.get(key);
    const pending = performRemoval(account, scope, validateResult).finally(() => { if (removals.get(key) === pending) removals.delete(key); });
    removals.set(key, pending);
    return pending;
  }
  // Whether the server has this scope's submission, asked by its operation ID:
  // read-only, so it neither waits for nor disturbs a request in flight, and it
  // never changes the journal (a load can show a sent message before its send
  // has an answer; 8B Main closure). Null while nothing is committed.
  async function peek(account, scope) {
    const version = boundary.capture(), row = store.get(account, keyFor(scope));
    if (!current(account, version) || !row || row.v !== 1 || !row.attempts) return null;
    try {
      const resolved = await read(row);
      return current(account, version) ? heldOperationResult(resolved, row.id) : null;
    } catch (error) {
      if (error?.response?.status === 404 && error?.response?.data?.code === 'operation_not_found') return null;
      throw error;
    }
  }
  // Every saved submission whose scope starts with the prefix, oldest first.
  // The C5 one-slot-per-conversation row (scope exactly equal to the prefix's
  // conversation scope) is included so a submission left by C5 is recovered.
  function list(account, scopePrefix) {
    const exact = keyFor(scopePrefix), nested = `${exact}:`;
    const rows = (typeof store.entries === 'function' ? store.entries(account, exact) : [])
      .filter(entry => entry.key === exact || entry.key.startsWith(nested));
    return rows.map(entry => ({ scope: entry.key.slice('action:'.length), row: get(account, entry.key.slice('action:'.length)) }))
      .filter(item => item.row && item.row.v === 1);
  }
  return {
    get, run, peek, prepare, persist, cancelOperation, list,
    cancel(account, scope) { flights.get(`${account}:${scope}`)?.abort(); },
    async stop(account, scope) {
      const version = boundary.capture(), row = get(account, scope);
      if (!row || !current(account, version)) return false;
      // Local cancellation is durable, but not a server rollback. Keep the
      // original ID, resource and payload for read-only reconciliation.
      save(account, scope, { ...row, stopped: true, state: row.state === 'sending' ? 'unknown' : row.state }, version);
      flights.get(`${account}:${scope}`)?.abort();
      await persist(account, version);
      return true;
    },
    clear(account, scope) {
      const row = get(account, scope);
      if (row?.removal || removals.has(`${account}:${scope}`)) return false;
      if (!row || ['confirmed', 'failed'].includes(row.state) || row.state === 'pending' && row.attempts === 0) {
        store.remove(account, keyFor(scope)); notify(); return true;
      }
      return false; // Cancelling the request cannot prove the server did not commit.
    },
    // The person deletes a stopped submission (MessagesSection): its record
    // goes without anything being sent, so it is never retried or resumed. It
    // may still have committed; then the server's copy is what shows. Refused
    // while a request of it is in flight, whose answer would write it back.
    discard(account, scope) {
      if (flights.has(`${account}:${scope}`) || removals.has(`${account}:${scope}`) || get(account, scope)?.removal) return false;
      store.remove(account, keyFor(scope)); notify(); return true;
    },
  };
}
