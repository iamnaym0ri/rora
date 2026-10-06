/**
 * Take photo when Android ends Rora while the camera is in front.
 *
 * On a Galaxy A16 (Android 16, C5, 6 Oct 2026) Android ended Rora's process
 * for memory both times the camera was opened from a DM's attachment sheet,
 * and started it again when the camera returned the photo. The page started
 * over at its start route (the user's profile). Capacitor hands the camera's
 * result to the page as App `appRestoredResult`, kept natively until a
 * listener is added and then given to that first listener only. That was
 * NativePlatformBridge's, which deleted the photo (as its startup cleanup
 * did), and nothing reopened the conversation: photo and place were lost.
 *
 * Now, before the camera opens, its caller names where the photo belongs: a
 * small record in localStorage (sessionStorage does not survive the WebView
 * being made again) with the signed-in account, the composer it is for
 * (`scope`), the conversation's route and the snapshot that reopens it on a
 * phone, and the time. The camera's normal return clears it. After a restart
 * the listener added as the app loads holds the restored result until the
 * session is known; a fresh record for the same signed-in account reopens
 * the conversation and offers the photo to the composer with that scope,
 * which takes it as it takes any camera return. No record, an expired one,
 * another account's, or nobody signed in: the photo and the record are
 * discarded and nothing else happens. A cancelled or failed camera only
 * clears the record.
 *
 * Never stored: file bytes, file paths, message text. The record names a
 * place; the photo lives only in the camera's own file and, once read, in
 * memory.
 */
export const PENDING_CAPTURE_KEY = 'rora.capture.pending.v1';
export const PENDING_CAPTURE_TTL_MS = 10 * 60_000;
const MAX_RECORD_CHARS = 4096;

const named = (value, max) => typeof value === 'string' && value.length > 0 && value.length <= max;

export function createPendingCapture({ storage, now = Date.now } = {}) {
  const clear = () => { try { storage?.removeItem(PENDING_CAPTURE_KEY); } catch { /* nothing is kept */ } };
  return {
    /** Before the camera opens. False when nothing could be kept: that capture then has no way back, as before. */
    write({ account, scope, path, state = null } = {}) {
      try {
        if (account == null || !named(String(account), 64) || !named(scope, 256) || !named(path, 2048)) throw new Error('place');
        const raw = JSON.stringify({ v: 1, account: String(account), scope, path, state, at: now() });
        if (raw.length > MAX_RECORD_CHARS) throw new Error('size');
        storage.setItem(PENDING_CAPTURE_KEY, raw);
        return true;
      } catch {
        // Never leave an older record to claim this capture's photo.
        clear();
        return false;
      }
    },
    /** The record while it is fresh, else null; an expired or unreadable one is removed. */
    read() {
      let record = null;
      try {
        const raw = storage?.getItem(PENDING_CAPTURE_KEY);
        if (!raw) return null;
        record = JSON.parse(raw);
      } catch { record = null; }
      const age = now() - Number(record?.at);
      if (record?.v === 1 && named(record.account, 64) && named(record.scope, 256) && named(record.path, 2048)
        && age >= 0 && age < PENDING_CAPTURE_TTL_MS) return record;
      clear();
      return null;
    },
    clear,
  };
}

/**
 * What a restored result means for the camera's photo:
 *  'other'     not the camera's getPhoto (another plugin's activity);
 *  'cancelled' the camera came back without a photo, or failed: the record goes;
 *  'discard'   a photo, but no fresh record, or one for another account, or
 *              nobody signed in: the photo and the record go, nothing opens;
 *  'restore'   a photo for the signed-in account's conversation.
 */
export function restoredCaptureDecision({ result, record = null, account = null } = {}) {
  if (result?.pluginId !== 'Camera' || result?.methodName !== 'getPhoto') return 'other';
  if (result.success !== true) return 'cancelled';
  if (!record || account == null || String(record.account) !== String(account)) return 'discard';
  return 'restore';
}

/**
 * receive(event)  App `appRestoredResult`; true when a photo may be going back
 *                 to a conversation (the start route can stay covered).
 * settle(session) once the session has an answer: { account, open(path, state) }
 *                 (open resolves true once the conversation is shown), or null.
 * take(scope, deliver) the composer named by a record: deliver(result) gets the
 *                 photo once, in capturePhoto's result shape, after the current
 *                 commit's effects (an opening conversation clears its composer).
 * restoring()     a photo may still come back: the camera's files stay.
 */
export function createCaptureRestore({ pending, boundary, readPhoto, cleanup, defer = run => setTimeout(run, 0), now = Date.now }) {
  let held = null;
  let session = null;
  let reading = 0;
  let parked = null;
  const takers = new Set();
  const tidy = () => { Promise.resolve().then(cleanup).catch(() => {}); };

  function offer() {
    defer(() => {
      if (!parked) return;
      if (!boundary.current(parked.generation) || now() - parked.at >= PENDING_CAPTURE_TTL_MS) { parked = null; return; }
      for (const taker of takers) {
        if (taker.scope !== parked.scope) continue;
        const { result } = parked;
        parked = null;
        taker.deliver(result);
        return;
      }
    });
  }

  async function decide() {
    if (!held || !session) return null;
    const result = held;
    const { account, open } = session;
    held = null;
    const record = pending.read();
    pending.clear();
    const decision = restoredCaptureDecision({ result, record, account });
    if (decision !== 'restore') { tidy(); return decision; }
    const generation = boundary.capture();
    reading += 1;
    try {
      if (await open(record.path, record.state) !== true) return 'discard';
      const photo = await readPhoto(result.data, generation);
      if (!boundary.current(generation)) return 'discard';
      parked = { scope: record.scope, generation, result: photo, at: now() };
      offer();
      return decision;
    } catch {
      return 'discard';
    } finally {
      reading -= 1;
      tidy();
    }
  }

  // A session starting (no account -> one) is every launch, and the photo
  // waits for it. Leaving the account (logout, a session lost, another
  // account) drops whatever was waiting.
  boundary.onReset(({ previousAccount, nextAccount }) => {
    if (nextAccount && (!previousAccount || String(previousAccount) === String(nextAccount))) return;
    if (held) tidy();
    held = null;
    parked = null;
    pending.clear();
  });

  return {
    receive(event) {
      if (restoredCaptureDecision({ result: event }) === 'other') {
        // As before: a restored result tidies the camera's files. The camera's
        // own result can no longer come back, so its record goes too.
        pending.clear();
        tidy();
        return false;
      }
      held = event;
      const mayRestore = event.success === true && pending.read() !== null;
      void decide();
      return mayRestore;
    },
    settle(next) {
      session = next && typeof next.open === 'function'
        ? { account: next.account == null ? null : String(next.account), open: next.open }
        : null;
      return decide();
    },
    take(scope, deliver) {
      const taker = { scope, deliver };
      takers.add(taker);
      offer();
      return () => { takers.delete(taker); };
    },
    restoring: () => held !== null || reading > 0 || pending.read() !== null,
  };
}
