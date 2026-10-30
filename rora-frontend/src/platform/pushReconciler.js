// Pure registration lifetime; the Bridge still owns the sole TAP listener.
import { PUSH_PAYLOAD_VERSIONS, pushFields } from './pushTap.js';
import { deviceTimeZone } from './deviceTimeZone.js';
const HINT = 'rora.push.installation.v1';
// Which account the phone's notification state belongs to. It must outlive the
// page: an app launch and the reload after a session end start a new page,
// whose first boundary is "session_start" (sessionBoundary starts with no account).
const NOTIFICATION_OWNER = 'rora.push.notificationOwner.v1';
// Notification contract v2's native side (notificationBridge.js). Without one,
// a registration advertises nothing (protocol 1) and nothing is stored.
const NO_NATIVE_NOTIFICATIONS = { capabilities: async () => null, storeCredential: async () => false,
  dropCredential: async () => {}, clear: async () => {}, checkBinding: async () => 'none' };
// Enrollment can succeed while its zone write failed OR was superseded.
// Preserve that exact uncertainty; neither case revokes the push attachment.
const activeRegistration = registration => ({ state: 'active', registration,
  timeZoneRecorded: typeof registration?.timeZoneRecorded === 'boolean' ? registration.timeZoneRecorded : null });
/**
 * What a session boundary does to the phone's notification state (display
 * credential, tag, shown notifications, identity cache). Notification
 * enrollment follows the installation's binding on the server, not the web
 * session (contract r5 §8). `owner` is the account that state belongs to
 * (persisted).
 * - 'check' for a session that ended without a logout (a 401 or 440): ask
 *   native whether the binding still holds; only a revoked one is cleared.
 * - 'keep' for a session start (every launch, every sign-in after a session
 *   end): the registration that follows stores the credential, and native
 *   clears on a new tag. When the state is recorded as another account's,
 *   that sign-in is an account replacement: 'clear'.
 * - 'clear' for everything else: logout, another account, a restricted or
 *   deleted account, and no event at all (detach, dispose).
 */
export function notificationStateOnReset({ reason = null, nextAccount = null } = {}, owner = null) {
  if (reason === 'session_ended') return 'check';
  if (reason === 'session_start') return owner != null && nextAccount != null && String(owner) !== String(nextAccount) ? 'clear' : 'keep';
  return 'clear';
}

export function createPushReconciler({ plugin, http, boundary, platform, storage = () => globalThis.localStorage,
  now = Date.now, timeZone = deviceTimeZone, timeoutMs = 15_000, cooldownMs = 60_000, bindingCooldownMs = 15_000, notifications = NO_NATIVE_NOTIFICATIONS } = {}) {
  let attachment = null, flight = null, owner = null, lastSuccess = 0, lastBindingCheck = -Infinity;
  let lastSubmittedTimeZone;
  const currentZone = () => { try { return timeZone() ?? null; } catch { return null; } };
  // This is an attempt cooldown, not proof of the server's stored zone. Even
  // timeZoneRecorded:false waits for the next bounded foreground attempt;
  // travel/unknown detection bypasses it and reports the new value immediately.
  const fresh = () => lastSubmittedTimeZone === currentZone() && now() - lastSuccess < cooldownMs;
  function hint() {
    try { const value = JSON.parse(storage()?.getItem(HINT) || 'null');
      return value?.v === 1 && /^[0-9a-f-]{36}$/i.test(value.id) ? value.id : null;
    } catch { return null; }
  }
  function saveHint(id) { try { storage()?.setItem(HINT, JSON.stringify({ v: 1, id })); } catch { /* optional optimization only */ } }
  function notificationOwner() {
    try { const value = JSON.parse(storage()?.getItem(NOTIFICATION_OWNER) || 'null'); return value?.v === 1 && value.account ? String(value.account) : null; }
    catch { return null; }
  }
  function setNotificationOwner(account) {
    try {
      if (account != null) storage()?.setItem(NOTIFICATION_OWNER, JSON.stringify({ v: 1, account: String(account) }));
      else storage()?.removeItem(NOTIFICATION_OWNER);
    } catch { /* unavailable: the next boundary clears, which is the safe side */ }
  }
  function retire(run) {
    if (!run) return;
    run.alive = false; run.abort.abort(); run.finish?.({ state: 'account_changed' });
    for (const handle of run.handles) void handle.remove().catch(() => {});
    run.handles = [];
  }
  // Asks native whether this installation's binding still holds (r5). Native
  // clears a revoked binding itself; the owner record goes with it. An answer
  // that lands after another boundary (a sign-in) changes nothing here.
  async function checkBinding() {
    lastBindingCheck = now();
    const generation = boundary.capture();
    let status;
    try { status = await notifications.checkBinding(); } catch { status = 'unknown'; }
    if (!boundary.current(generation)) return 'stale';
    if (status === 'revoked' || status === 'unsupported') setNotificationOwner(null);
    return status;
  }
  function reset(boundaryEvent) {
    retire(owner); owner = null; flight = null; attachment = null; lastSuccess = 0;
    lastSubmittedTimeZone = undefined;
    try { storage()?.removeItem(HINT); } catch { /* unavailable */ }
    // Logout or another account: the display credential, the tag and every
    // shown notification of the previous account go with it. A session end
    // keeps them unless the binding is revoked (notificationStateOnReset).
    const action = notificationStateOnReset(boundaryEvent, notificationOwner());
    if (action === 'clear') {
      setNotificationOwner(null);
      void notifications.clear().catch(() => {});
    } else if (action === 'check') {
      void checkBinding();
    }
  }
  const releaseBoundary = boundary.onReset(reset);
  async function start({ requestPermission = false, onForeground } = {}) {
    const generation = boundary.capture();
    if (flight?.generation === generation) return flight.promise;
    const run = { generation, alive: true, handles: [], abort: new AbortController(), serial: Promise.resolve() };
    retire(owner); owner = run;
    const valid = () => run.alive && owner === run && boundary.current(generation);
    let timer;
    const completed = new Promise(resolve => { run.finish = resolve; });
    async function add(name, callback) {
      const handle = await plugin.addListener(name, callback);
      if (!valid()) { await handle.remove(); return false; }
      run.handles.push(handle); return true;
    }
    const execute = async () => {
      let permission = (await plugin.checkPermissions()).receive;
      if (!valid()) return;
      if (['prompt','prompt-with-rationale'].includes(permission) && requestPermission) permission = (await plugin.requestPermissions()).receive;
      if (!valid()) return;
      if (permission !== 'granted') { run.finish({ state: permission === 'denied' ? 'denied' : 'prompt' }); return; }
      if (attachment && !requestPermission && fresh()) {
        // Keep an existing callback owner below; the public guard normally
        // handles this before retiring the prior set.
        run.finish(activeRegistration(attachment)); return;
      }
      if (platform() === 'android') await plugin.createChannel({ id: 'rora_notifications', name: 'Rora notifications',
        description: 'Messages, friend requests, Verse activity and account notices.', importance: 4, visibility: 0, vibration: true }).catch(() => {});
      if (!valid()) return;
      await add('registration', ({ value }) => {
        if (!valid()) return;
        // Serialize token rotations; an older server response cannot win over
        // a newer callback, and every rotation retains the minted install ID.
        run.serial = run.serial.then(async () => {
          if (!valid()) return;
          try {
            const installationId = attachment?.installationId || hint();
            const capabilities = await notifications.capabilities();
            if (!valid()) return;
            const zone = currentZone();
            const { data } = await http.post('/rora/main/push/installations', {
              platform: platform(), token: value, ...(installationId ? { installationId } : {}),
              timeZone: zone,
              ...(capabilities ? { capabilities } : {}),
            }, { signal: run.abort.signal });
            if (!valid()) return;
            // The display credential goes straight to native storage; the
            // attachment this module keeps (and current() hands out) has none.
            const { display, ...registration } = data.registration || {};
            attachment = registration;
            if (!attachment?.installationId || !attachment?.attachmentTag) { run.finish({ state: 'failed' }); return; }
            // Protocol 1, or a server that predates it (no field): native drops any credential it holds.
            if (Number(attachment.protocol) === 2 && display) await notifications.storeCredential(display, attachment.attachmentTag);
            else await notifications.dropCredential();
            // The account changed meanwhile: what was just stored was the previous account's.
            if (!boundary.current(generation)) { void notifications.clear().catch(() => {}); return; }
            if (!valid()) return;
            saveHint(attachment.installationId); lastSuccess = now(); lastSubmittedTimeZone = zone;
            // The phone's notification state now belongs to this account.
            setNotificationOwner(boundary.account());
            run.finish(activeRegistration(attachment));
            void Promise.resolve().then(() => notifications.registered?.()).catch(() => {});
          } catch (error) {
            if (valid()) run.finish({ state: ['push_disabled','provider_not_configured'].includes(error?.response?.data?.reason) ? 'unavailable' : 'failed' });
          }
        }).catch(() => { if (valid()) run.finish({ state: 'failed' }); });
      });
      if (!valid()) return;
      await add('registrationError', () => { if (valid()) run.finish({ state: 'failed', reason: 'registration_error' }); });
      if (!valid()) return;
      await add('pushNotificationReceived', notification => {
        const fields = pushFields(notification?.data);
        if (valid() && PUSH_PAYLOAD_VERSIONS.includes(String(fields?.v)) && fields?.a === attachment?.attachmentTag) onForeground?.(notification);
      });
      if (!valid()) return;
      await plugin.register();
    };
    run.promise = Promise.race([completed, new Promise(resolve => { timer = setTimeout(() => resolve({ state: 'pending' }), timeoutMs); })])
      .finally(() => { clearTimeout(timer); if (flight === run) flight = null; });
    flight = run;
    void execute().catch(() => run.finish({ state: 'failed' }));
    const result = await run.promise;
    if (result.state !== 'active') retire(run);
    return result;
  }
  return {
    current: () => attachment,
    // Coalesce rapid callbacks without checking permission or reopening native
    // listeners repeatedly. Every later foreground still reconciles silently.
    sync(options = {}) {
      if (attachment && owner?.alive && !options.requestPermission && fresh()) return Promise.resolve(activeRegistration(attachment));
      return start(options);
    },
    reset,
    /**
     * A foreground while signed out after a session end: ask again whether the
     * binding still holds (r5 §7 rule 0). Nothing to ask while signed in (the
     * registration answers) or when nothing is kept; at most every
     * `bindingCooldownMs`.
     */
    recheckBinding() {
      if (boundary.account() != null || notificationOwner() == null || now() - lastBindingCheck < bindingCooldownMs) return Promise.resolve('skipped');
      return checkBinding();
    },
    dispose() { reset(); releaseBoundary(); },
    async detach() {
      const held = attachment; reset();
      await plugin.unregister().catch(() => {});
      if (!held?.installationId) return false;
      try { return Boolean((await http.post('/rora/main/push/installations/detach', { installationId: held.installationId })).data?.detached); }
      catch { return false; }
    },
  };
}
