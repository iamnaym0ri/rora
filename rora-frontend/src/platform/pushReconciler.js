// Pure registration lifetime; the Bridge still owns the sole TAP listener.
import { PUSH_PAYLOAD_VERSIONS, pushFields } from './pushTap.js';
const HINT = 'rora.push.installation.v1';
// Notification contract v2's native side (notificationBridge.js). Without one,
// a registration advertises nothing (protocol 1) and nothing is stored.
const NO_NATIVE_NOTIFICATIONS = { capabilities: async () => null, storeCredential: async () => false,
  dropCredential: async () => {}, clear: async () => {} };
export function createPushReconciler({ plugin, http, boundary, platform, storage = () => globalThis.localStorage,
  now = Date.now, timeoutMs = 15_000, cooldownMs = 60_000, notifications = NO_NATIVE_NOTIFICATIONS } = {}) {
  let attachment = null, flight = null, owner = null, lastSuccess = 0;
  function hint() {
    try { const value = JSON.parse(storage()?.getItem(HINT) || 'null');
      return value?.v === 1 && /^[0-9a-f-]{36}$/i.test(value.id) ? value.id : null;
    } catch { return null; }
  }
  function saveHint(id) { try { storage()?.setItem(HINT, JSON.stringify({ v: 1, id })); } catch { /* optional optimization only */ } }
  function retire(run) {
    if (!run) return;
    run.alive = false; run.abort.abort(); run.finish?.({ state: 'account_changed' });
    for (const handle of run.handles) void handle.remove().catch(() => {});
    run.handles = [];
  }
  function reset() {
    retire(owner); owner = null; flight = null; attachment = null; lastSuccess = 0;
    try { storage()?.removeItem(HINT); } catch { /* unavailable */ }
    // Logout or another account: the display credential, the tag and every
    // shown notification of the previous account go with it.
    void notifications.clear().catch(() => {});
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
      if (attachment && !requestPermission && now()-lastSuccess<cooldownMs) {
        // Keep an existing callback owner below; the public guard normally
        // handles this before retiring the prior set.
        run.finish({ state: 'active', registration: attachment }); return;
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
            const { data } = await http.post('/rora/main/push/installations', {
              platform: platform(), token: value, ...(installationId ? { installationId } : {}),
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
            saveHint(attachment.installationId); lastSuccess = now();
            run.finish({ state: 'active', registration: attachment });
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
      if (attachment && owner?.alive && !options.requestPermission && now()-lastSuccess<cooldownMs) return Promise.resolve({ state: 'active', registration: attachment });
      return start(options);
    },
    reset,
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
