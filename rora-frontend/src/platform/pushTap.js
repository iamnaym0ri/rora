import { readPushAccount } from './accountSwitch.js';

// Replay bookkeeping is NOT a read receipt. Only opaque event/binding/status
// values cross a restart; every attempt authenticates and resolves again.
export const PUSH_PAYLOAD_VERSION = '1';
// v2 is a conversation notification (notification contract v2); its tap is
// resolved exactly like v1's, from the same `e` and `a`.
export const PUSH_PAYLOAD_VERSIONS = ['1', '2'];
export const TAP_STORAGE_KEY = 'rora.push.taps.v1';
const PENDING_TTL = 24 * 3600_000;
const COMPLETED_TTL = 5 * 60_000;
const STATES = new Set(['pending', 'processing', 'retryable', 'handled', 'terminal']);
// APNs carries Rora's fields in an `r` object beside `aps`; FCM sends them as
// flat data (docs/mobile/phase5-push-contract.md). Capacitor passes either
// through as `notification.data`, so every reader starts here.
export function pushFields(data) {
  if (!data || typeof data !== 'object') return null;
  return data.r && typeof data.r === 'object' && !Array.isArray(data.r) ? data.r : data;
}
export function readTapPayload(data) {
  const fields = pushFields(data);
  if (!fields) return { ok: false, reason: 'malformed' };
  if (!PUSH_PAYLOAD_VERSIONS.includes(String(fields.v))) return { ok: false, reason: 'unsupported_version' };
  if (!/^\d{1,19}$/.test(String(fields.e || '')) || !/^[a-f0-9]{16,64}$/.test(String(fields.a || ''))) return { ok: false, reason: 'malformed' };
  // Release 2.2.19k (S3 "Push"): with several accounts on the device, a push names the one it is for.
  const account = readPushAccount(fields);
  return { ok: true, eventRef: String(fields.e), tag: String(fields.a), ...(account ? { account } : {}) };
}
// A journal row keeps a push's account (k/u) beside its event and binding, so a tap held while the session restores
// still knows whose it is when it is replayed.
const rowAccount = row => readPushAccount({ acct_key: row.k, acct_username: row.u });
export function createTapJournal({ storage = () => globalThis.localStorage, now = Date.now } = {}) {
  let rows = [], writable = true;
  // Persisted recovery is not a new OS tap. Only notifications actually tapped
  // in this document may navigate automatically after auth/connection recovers.
  // Keep older rows for deduplication and an explicit re-tap, without turning an
  // ordinary cold open into yesterday's failed notification destination.
  const requestedHere = new Set();
  try {
    const raw = storage()?.getItem(TAP_STORAGE_KEY);
    if (raw && raw.length <= 24000) {
      const value = JSON.parse(raw);
      if (value.v !== 1) writable = false;
      else rows = (Array.isArray(value.rows) ? value.rows : []).filter(row =>
        readTapPayload({ v: 1, e: row.e, a: row.a }).ok && STATES.has(row.s)
        && Number.isFinite(row.until) && row.until > now() && row.until <= now()+PENDING_TTL
        && Number.isFinite(row.at) && row.at <= now() && row.at >= now()-PENDING_TTL)
        .slice(-50).map(row => {
          const account = rowAccount(row);
          return { e: row.e, a: row.a, s: row.s === 'processing' ? 'retryable' : row.s, at: row.at, until: row.until,
            ...(account ? { k: account.key, u: account.username } : {}) };
        });
    }
  } catch { rows = []; }
  function prune() { rows = rows.filter(row => row.until > now()).slice(-50); }
  function persist() {
    prune();
    try { if (writable) storage()?.setItem(TAP_STORAGE_KEY, JSON.stringify({ v: 1, rows })); } catch { /* memory-only fallback; authorization still mandatory */ }
  }
  return {
    get(parsed) { prune(); return rows.find(row => row.e === parsed.eventRef && row.a === parsed.tag); },
    set(parsed, state) {
      requestedHere.add(`${parsed.tag}:${parsed.eventRef}`);
      const old = this.get(parsed);
      rows = rows.filter(row => row !== old);
      const account = parsed.account || (old ? rowAccount(old) : null);
      rows.push({ e: parsed.eventRef, a: parsed.tag, s: state, at: old?.at ?? now(),
        until: ['handled','terminal'].includes(state) ? now()+COMPLETED_TTL : old?.until ?? now()+PENDING_TTL,
        ...(account ? { k: account.key, u: account.username } : {}) });
      persist();
    },
    // A held tap for another account on the device is replayed with that account (2.2.19k), so it can switch.
    pending(tag) { prune(); return rows.filter(row => requestedHere.has(`${row.a}:${row.e}`) && (!tag || row.a === tag || rowAccount(row)) && !['handled','terminal'].includes(row.s))
      .map(row => {
        const account = rowAccount(row);
        return { data: { v: '1', e: row.e, a: row.a, ...(account ? { acct: { key: account.key, username: account.username } } : {}) } };
      }); },
    // A binding change drops the old binding's taps; a tap that names its account (2.2.19k) stays, because replaying
    // it switches to that account rather than opening anything for this one.
    retainTag(tag) { rows = rows.filter(row => row.a === tag || rowAccount(row)); persist(); },
    clear() { rows = []; requestedHere.clear(); writable = true; try { storage()?.removeItem(TAP_STORAGE_KEY); } catch { /* unavailable */ } },
  };
}
let defaultJournal;
const journal = () => defaultJournal ??= createTapJournal();
const inFlight = new Map();
let generation = 0;
export function clearTapReplay() { generation += 1; inFlight.clear(); journal().clear(); }
export function pendingPushTaps(tag) { return journal().pending(tag); }
export function retainTapBinding(tag) { journal().retainTag(tag); }
export function __resetTapMemory() { clearTapReplay(); defaultJournal = undefined; }
// Retained for callers of the old pure helper; the binding is now indispensable.
export function rememberTap(eventRef, tag = '0000000000000000') { journal().set({ eventRef: String(eventRef), tag }, 'handled'); }
export function alreadyHandled(eventRef, tag = '0000000000000000') { return journal().get({ eventRef: String(eventRef), tag })?.s === 'handled'; }

export async function handlePushTap(notification, deps) {
  const parsed = readTapPayload(notification?.data);
  if (!parsed.ok) return parsed.reason;
  const store = deps.journal || journal();
  const key = `${parsed.tag}:${parsed.eventRef}`;
  const existing = store.get(parsed);
  if (['handled','terminal'].includes(existing?.s) || inFlight.has(key)) return 'duplicate';
  const token = {}, version = generation;
  inFlight.set(key, token);
  const capture = deps.capture?.();
  const current = () => generation === version && (!deps.current || deps.current(capture))
    && deps.attachmentTag() === parsed.tag;
  const hold = state => { store.set(parsed, state); deps.holdPending?.(parsed.eventRef); };
  try {
    const tag = deps.attachmentTag();
    if (!tag) { hold('pending'); return 'pending'; }
    // Release 2.2.19k (S3 "Push"): a push for another account on this device switches to that account first
    // (NativePlatformBridge confirms a call, switches, and opens the item once that account is signed in). Without a
    // switch to run, or for this same account, the rules below are unchanged.
    if (parsed.account && deps.switchAccount && deps.isOtherAccount?.(parsed.account)) {
      const outcome = await deps.switchAccount(parsed.account, parsed);
      // 'same_account': the server says the push's account is the one signed in; open it as an ordinary tap.
      if (outcome !== 'same_account') {
        // A held tap that could not switch (cancelled, refused) is not replayed on every resume. A switch that went
        // ahead clears the journal with the account change.
        if (outcome !== 'switching' && store.get(parsed)) store.set(parsed, 'terminal');
        return outcome;
      }
      if (!current()) return 'ignored_other_account';
    }
    if (tag !== parsed.tag) return 'ignored_other_account';
    store.set(parsed, 'processing');
    const user = await deps.refreshUser();
    if (!current()) return 'ignored_other_account';
    if (!user) { hold('pending'); return 'pending'; }
    let result;
    try { result = await deps.resolveTap(parsed.eventRef); }
    catch (error) {
      if (!current()) return 'ignored_other_account';
      if (error?.response?.status === 404) {
        store.set(parsed, 'terminal');
        deps.notify?.('That notification is no longer available.');
        return 'unavailable';
      }
      hold('retryable'); return 'retry';
    }
    if (!current()) return 'ignored_other_account';
    // The Bridge returns true only after allowlisted, idempotent dispatch.
    if (await deps.navigate(result?.destination) !== true) { hold('retryable'); return 'retry'; }
    if (!current()) return 'ignored_other_account';
    store.set(parsed, 'handled');
    return 'navigated';
  } catch {
    if (current()) hold('retryable');
    return 'retry';
  } finally { if (inFlight.get(key) === token) inFlight.delete(key); }
}
