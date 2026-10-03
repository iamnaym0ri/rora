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
import { PUSH_PAYLOAD_VERSIONS as PAYLOAD_VERSIONS } from './pushTap.js';
import { nativeSessionBoundary } from './sessionBoundary.js';
import { RoraDevice } from './roraDevice.js';

// The payload contract lives in pushTap.js, which has no imports, so it can be
// tested without a Capacitor runtime. Re-exported here for callers that only
// know about the controller.
export { PUSH_PAYLOAD_VERSION } from './pushTap.js';
import { createPushReconciler } from './pushReconciler.js';
import { checkNotificationBinding, clearNotificationState, dropNotificationCredential, notificationCapabilities,
  notificationsRegistered, storeNotificationCredential } from './notificationBridge.js';
const controller = createPushReconciler({ plugin: PushNotifications, http: axios, boundary: nativeSessionBoundary,
  platform: () => Capacitor.getPlatform() === 'ios' ? 'ios' : 'android',
  notifications: { capabilities: notificationCapabilities, storeCredential: storeNotificationCredential,
    dropCredential: dropNotificationCredential, clear: clearNotificationState, checkBinding: checkNotificationBinding,
    registered: notificationsRegistered } });
export const currentAttachment = controller.current;
export const detachPush = controller.detach;
// A foreground while signed out after a session end asks again whether this
// installation's notifications still belong to the account (contract r5).
export function recheckNotificationBinding() {
  return isNativeTrial() ? controller.recheckBinding() : Promise.resolve('skipped');
}
export function payloadIsForCurrentAttachment(data) {
  const attachment = controller.current();
  return Boolean(attachment && PAYLOAD_VERSIONS.includes(String(data?.v)) && data?.a === attachment.attachmentTag);
}
export async function readPushState() { return (await axios.get('/rora/main/push/state')).data; }
export async function setPushEnabled(enabled) { return (await axios.post('/rora/main/push/preferences', { enabled })).data; }
export async function setDeviceEnabled(installationId, deviceEnabled) {
  return (await axios.post('/rora/main/push/preferences', { installationId, deviceEnabled })).data;
}
export function enablePush({ onForeground } = {}) {
  return isNativeTrial() ? controller.sync({ requestPermission: true, onForeground }) : Promise.resolve({ state: 'unsupported' });
}
export function syncPush({ onForeground } = {}) {
  return isNativeTrial() ? controller.sync({ requestPermission: false, onForeground }) : Promise.resolve({ state: 'unsupported' });
}
export { openDeviceSettings } from './devicePicker.js';
export async function pushPermission() {
  if (!isNativeTrial()) return 'unsupported';
  let receive;
  try { receive = (await PushNotifications.checkPermissions()).receive; } catch { return 'unsupported'; }
  // Android: the push plugin cannot see notifications turned off for Rora in
  // the phone's settings. It answers "granted" below Android 13 and "prompt"
  // from 13, as for a phone never asked. Off on a phone set up before means
  // only the phone's settings can turn them back on (8B round 2).
  if (Capacitor.getPlatform() === 'android' && (receive === 'granted' || receive === 'prompt')) {
    try {
      const phone = await RoraDevice.notificationsEnabled();
      if (phone?.enabled === false && (receive === 'granted' || phone.setUpBefore === true)) return 'denied';
    } catch { /* an older shell: keep the plugin's answer */ }
  }
  return receive;
}
export async function __resetPushController() { controller.reset(); }
