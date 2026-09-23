/**
 * The one production push controller.
 *
 * ─── WHAT IT OWNS, AND WHAT IT DELIBERATELY DOES NOT ───────────────────────
 *
 * It owns exactly one set of `registration`, `registrationError` and
 * `pushNotificationReceived` listeners, and the permission request. It does
 * NOT own the tap: `NativePlatformBridge` is the single owner of
 * `pushNotificationActionPerformed`, App lifecycle and URL delivery, and a
 * second tap router would race it for the same event and navigate twice.
 *
 * It is also not `pushProof.js`. That is a ten-minute trial protocol behind
 * `VITE_MOBILE_PUSH_PROOF`, with one designated account and a Redis row that
 * expires; it demonstrated that the callbacks fire and nothing more. Its
 * endpoints, account restriction and expiry are not promoted here.
 *
 * ─── PERMISSION IS ASKED FOR ONCE, BY A PERSON ─────────────────────────────
 *
 * `enablePush()` is called from a control someone pressed. Nothing here
 * prompts at launch. `syncPush()` — the reconnect and settings-return path —
 * re-registers only when permission is ALREADY granted, so someone who
 * previously opted in is restored silently and someone who has not is never
 * nagged.
 *
 * OS permission and Rora's own preference are separate facts and both are
 * reported. A person can have granted iOS permission and still have Rora's
 * switch off, and the settings screen has to be able to say so.
 *
 * ─── THE SESSION BOUNDARY IS CHECKED ON BOTH SIDES OF EVERY AWAIT ──────────
 *
 * Registration is asynchronous and account changes are not. Every step
 * captures `nativeSessionBoundary.capture()` and re-checks `current()` after
 * awaiting, so a token callback that arrives after someone has signed out is
 * dropped rather than posted under the new account. Cleanup is registered on
 * the boundary, so an account change tears the listeners down through the
 * mechanism that already exists rather than a second one.
 */
import { Capacitor } from '@capacitor/core';
import { PushNotifications } from '@capacitor/push-notifications';
import axios from '../axios.jsx';
import { isNativeTrial } from './native.js';
import { PUSH_PAYLOAD_VERSION as PAYLOAD_VERSION } from './pushTap.js';
import { nativeSessionBoundary } from './sessionBoundary.js';

// The payload contract lives in pushTap.js, which has no imports, so it can be
// tested without a Capacitor runtime. Re-exported here for callers that only
// know about the controller.
export { PUSH_PAYLOAD_VERSION } from './pushTap.js';
const CHANNEL_ID = 'rora_notifications';

/**
 * The tag for the binding this device currently holds, kept in memory only.
 *
 * NOT persisted: a tag that outlived the session it describes would be worse
 * than no tag, because the comparison it exists for would start passing for
 * the wrong account. On a cold start the controller re-registers and the
 * server hands back the current one.
 */
let attachment = null;
let listeners = [];
let releaseBoundary = () => {};
let starting = null;

export function currentAttachment() { return attachment; }

/** Is this notification for the account signed in right now? */
export function payloadIsForCurrentAttachment(data) {
  if (!attachment) return false;
  if (!data || data.v !== PAYLOAD_VERSION) return false;
  return data.a === attachment.attachmentTag;
}

async function teardown({ unregisterDevice = false } = {}) {
  const handles = listeners;
  listeners = [];
  attachment = null;
  releaseBoundary();
  releaseBoundary = () => {};
  await Promise.all(handles.map((handle) => handle.remove().catch(() => {})));
  if (unregisterDevice) await PushNotifications.unregister().catch(() => {});
}

/**
 * Tell the server this device is no longer this account's.
 *
 * Best effort, and deliberately so: the server also detaches on logout,
 * session revocation and deletion, because this call cannot run on a phone
 * that is offline or already closed. A detach that never arrives is bounded
 * by the attachment's own expiry rather than left forever.
 */
export async function detachPush() {
  const held = attachment;
  await teardown({ unregisterDevice: true });
  if (!held?.installationId) return false;
  try {
    const { data } = await axios.post('/rora/main/push/installations/detach', {
      installationId: held.installationId,
    });
    return Boolean(data?.detached);
  } catch {
    return false;
  }
}

export async function readPushState() {
  const { data } = await axios.get('/rora/main/push/state');
  return data;
}

export async function setPushEnabled(enabled) {
  const { data } = await axios.post('/rora/main/push/preferences', { enabled });
  return data;
}

export async function setDeviceEnabled(installationId, deviceEnabled) {
  const { data } = await axios.post('/rora/main/push/preferences', { installationId, deviceEnabled });
  return data;
}

async function permissionState() {
  const status = await PushNotifications.checkPermissions();
  return status.receive;
}

/**
 * Attach listeners and ask the OS to register.
 *
 * Resolves with the outcome rather than throwing for the ordinary refusals,
 * because "denied" and "not configured" are states a settings screen has to
 * render, not errors.
 */
async function start({ requestPermission, onForeground }) {
  const generation = nativeSessionBoundary.capture();

  let permission = await permissionState();
  if (!nativeSessionBoundary.current(generation)) return { state: 'account_changed' };

  if (permission === 'prompt' || permission === 'prompt-with-rationale') {
    // Only ever from an explicit user action. `syncPush` passes false.
    if (!requestPermission) return { state: 'prompt' };
    permission = (await PushNotifications.requestPermissions()).receive;
    if (!nativeSessionBoundary.current(generation)) return { state: 'account_changed' };
  }
  if (permission !== 'granted') return { state: permission === 'denied' ? 'denied' : 'prompt' };

  // One channel, created before registering so the first notification has
  // somewhere to land. Android-only; the plugin no-ops elsewhere.
  if (Capacitor.getPlatform() === 'android') {
    await PushNotifications.createChannel({
      id: CHANNEL_ID,
      name: 'Rora notifications',
      description: 'Friend requests, Verse activity and account notices.',
      importance: 4,
      // Lock-screen redaction. The copy is generic anyway; this costs nothing.
      visibility: 0,
      vibration: true,
    }).catch(() => { /* an older OS without channels still delivers */ });
    if (!nativeSessionBoundary.current(generation)) return { state: 'account_changed' };
  }

  await teardown();
  releaseBoundary = nativeSessionBoundary.register(() => { void teardown(); });

  const registered = new Promise((resolve) => {
    let settled = false;
    const finish = (value) => { if (!settled) { settled = true; resolve(value); } };

    void PushNotifications.addListener('registration', async ({ value }) => {
      // A token callback belonging to a previous account must never be posted
      // under the current one.
      if (!nativeSessionBoundary.current(generation)) return;
      try {
        const { data } = await axios.post('/rora/main/push/installations', {
          platform: Capacitor.getPlatform() === 'ios' ? 'ios' : 'android',
          token: value,
          // Absent on a first registration; the server mints it and we echo
          // it back on every later one so a rotation is recognised as the
          // same install.
          ...(attachment?.installationId ? { installationId: attachment.installationId } : {}),
        });
        if (!nativeSessionBoundary.current(generation)) return;
        attachment = data.registration;
        finish({ state: 'active', registration: data.registration });
      } catch (error) {
        const reason = error?.response?.data?.reason;
        // A build with no provider configured is a permanent state: say so
        // rather than retrying a problem no retry can fix.
        finish({ state: reason === 'push_disabled' || reason === 'provider_not_configured' ? 'unavailable' : 'failed', reason });
      }
    }).then((handle) => listeners.push(handle));

    void PushNotifications.addListener('registrationError', () => {
      finish({ state: 'failed', reason: 'registration_error' });
    }).then((handle) => listeners.push(handle));

    void PushNotifications.addListener('pushNotificationReceived', (notification) => {
      // Foreground receipt. NOT a read, and not a tap: the app is already
      // open, the realtime doorbell has already refreshed the badge, and the
      // authoritative inbox is the thing to look at. Deliberately no alert.
      if (!nativeSessionBoundary.current(generation)) return;
      if (!payloadIsForCurrentAttachment(notification?.data)) return;
      onForeground?.(notification);
    }).then((handle) => listeners.push(handle));
  });

  await PushNotifications.register();
  if (!nativeSessionBoundary.current(generation)) { await teardown(); return { state: 'account_changed' }; }

  // A registration callback that never arrives must not hang a settings
  // screen forever.
  const timeout = new Promise((resolve) => setTimeout(() => resolve({ state: 'pending' }), 15_000));
  return await Promise.race([registered, timeout]);
}

function guard(run) {
  if (!isNativeTrial()) return Promise.resolve({ state: 'unsupported' });
  // Registration is not re-entrant: two overlapping starts would install two
  // listener sets and post two registrations for one device.
  if (starting) return starting;
  starting = run().finally(() => { starting = null; });
  return starting;
}

/** From a control someone pressed. The only path that may prompt. */
export function enablePush({ onForeground } = {}) {
  return guard(() => start({ requestPermission: true, onForeground }));
}

/**
 * Reconnect, foreground and settings-return.
 *
 * Never prompts. Someone who already granted permission is restored without
 * being asked again; someone who has not is left alone until they choose.
 */
export function syncPush({ onForeground } = {}) {
  return guard(() => start({ requestPermission: false, onForeground }));
}

/** Where a person fixes a denial: the OS settings screen, not a second prompt. */
export { openDeviceSettings } from './devicePicker.js';

export async function pushPermission() {
  if (!isNativeTrial()) return 'unsupported';
  try { return await permissionState(); } catch { return 'unsupported'; }
}

/** Exposed for the contract test; not part of the app's own flow. */
export async function __resetPushController() { await teardown(); starting = null; }
