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
export function createReliableActions({ store, boundary, http, now = Date.now, uuid = () => crypto.randomUUID(), buildBody = value => value, notify = () => {} }) {
  const flights = new Map();
  const keyFor = scope => `action:${scope}`;
  const get = (account, scope) => {
    const row = store.get(account, keyFor(scope));
    return row?.state === 'sending' && !flights.has(`${account}:${scope}`)
      ? { ...row, state: 'unknown', message: 'This submission was interrupted. Check its outcome or retry the saved submission.' } : row;
  };
  const current = (account, version) => boundary.current(version) && String(boundary.account()) === String(account);
  const save = (account, scope, row, version) => {
    if (!current(account, version)) throw problem('The active account changed.', 'account_changed');
    if (!store.put(account, keyFor(scope), row, 'action')) throw problem('This device cannot save the submission safely. Copy your text and free storage before trying again.', 'operation_storage_unavailable');
    notify();
  };
  boundary.onReset(() => { for (const flight of flights.values()) flight.abort(); flights.clear(); notify(); });
  async function run(account, scope, { snapshot, endpoint, kind, files, checkOnly = false } = {}) {
    const version = boundary.capture(), flightKey = `${account}:${scope}`;
    if (!current(account, version)) throw problem('Sign in again before sending.', 'account_changed');
    if (flights.has(flightKey)) throw problem('This submission is already in progress.', 'operation_busy');
    let row = get(account, scope);
    if (snapshot) {
      if (row) throw problem('Recover or clear the previous submission first. Your new draft is separate.', 'operation_pending');
      row = { v: 1, id: uuid(), at: now(), attempts: 0, state: 'pending', kind, endpoint, snapshot };
      save(account, scope, row, version); // Intent must be durable before POST.
    }
    if (!row || row.v !== 1) throw problem('No compatible saved submission was found.', 'operation_format');
    const controller = new AbortController();
    flights.set(flightKey, controller);
    const timer = setTimeout(() => controller.abort(), 30000);
    const guard = () => { if (!current(account, version) || controller.signal.aborted) throw problem('Submission interrupted. Check its outcome before sending again.', 'operation_interrupted'); };
    try {
      if (!snapshot || row.attempts > 0) {
        try {
          const resolved = await http.get(`/rora/main/actions/${row.kind}/${row.id}`, { signal: controller.signal });
          guard();
          row = { ...row, state: 'confirmed', message: 'Submission confirmed.' };
          save(account, scope, row, version);
          return { data: resolved.data.result, reconciled: true };
        } catch (error) {
          if (error?.response?.status !== 404 || error?.response?.data?.code !== 'operation_not_found') throw error;
          guard();
          if (checkOnly) {
            row = { ...row, state: 'unknown', message: 'No committed result is visible yet. Retry uses the same submission ID.' };
            save(account, scope, row, version);
            return null;
          }
        }
      }
      if (checkOnly) return null;
      if (now() - row.at > ACTION_MAX_AGE || row.attempts >= ACTION_MAX_ATTEMPTS) throw problem('Retry limit reached. You can still check the outcome and copy the saved text.', 'operation_limit');
      const body = await buildBody(row.snapshot, files);
      guard();
      row = { ...row, attempts: row.attempts + 1, state: 'sending', message: 'Sending…' };
      save(account, scope, row, version);
      const response = await http.post(row.endpoint, body, { signal: controller.signal, headers: { 'Idempotency-Key': row.id } });
      guard();
      save(account, scope, { ...row, state: 'confirmed', message: 'Submission confirmed.' }, version);
      return response;
    } catch (error) {
      if (current(account, version)) {
        const committed = error?.response?.data?.committed === true;
        // A later receipt/access refusal cannot disprove an earlier commit.
        // Only an explicit rejection of this first POST is safely clearable.
        const definite = Boolean(snapshot) && row.attempts === 1
          && DEFINITE_REFUSALS.includes(error?.response?.status);
        const message = committed ? 'This submission committed, but its content is no longer accessible.'
          : error?.code === 'attachment_reselect' ? error.message
          : definite ? (error?.response?.data?.message || error?.response?.data?.error || 'The server refused this submission. Your draft is preserved.')
          : 'The outcome is unknown. Check or retry this saved submission; a new send could duplicate it.';
        save(account, scope, { ...row, state: committed ? 'confirmed' : definite ? 'failed' : 'unknown', message }, version);
      }
      throw error;
    } finally {
      clearTimeout(timer);
      if (flights.get(flightKey) === controller) flights.delete(flightKey);
    }
  }
  // Whether the server has this scope's submission, asked by its operation ID:
  // read-only, so it neither waits for nor disturbs a request in flight, and it
  // never changes the journal (a load can show a sent message before its send
  // has an answer; 8B Main closure). Null while nothing is committed.
  async function peek(account, scope) {
    const version = boundary.capture(), row = store.get(account, keyFor(scope));
    if (!current(account, version) || !row || row.v !== 1 || !row.attempts) return null;
    try {
      const resolved = await http.get(`/rora/main/actions/${row.kind}/${row.id}`);
      return current(account, version) ? { data: resolved.data.result, reconciled: true } : null;
    } catch (error) {
      if (error?.response?.status === 404 && error?.response?.data?.code === 'operation_not_found') return null;
      throw error;
    }
  }
  return {
    get, run, peek,
    cancel(account, scope) { flights.get(`${account}:${scope}`)?.abort(); },
    clear(account, scope) {
      const row = get(account, scope);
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
      if (flights.has(`${account}:${scope}`)) return false;
      store.remove(account, keyFor(scope)); notify(); return true;
    },
  };
}
