import { Capacitor } from '@capacitor/core';
import axios from '../axios.jsx';
import { isNativeTrial } from './native.js';
import { apiOrigin } from './nativeMedia.js';
import { RoraDevice } from './roraDevice.js';

/**
 * The JS half of notification contract v2's native bridge
 * (docs/mobile/phase8b-notification-contract-v2.md §7, r1). Android owns this
 * shared module; each platform owns its native side.
 *
 * - The capability is the native side's own answer: 2 only once its renderer
 *   (Android) or extension (iOS) and its credential storage work. A platform
 *   whose native side is not there yet answers 1 and keeps protocol 1.
 * - The display credential goes from the registration answer straight to
 *   native storage. It is never kept here, in WebView storage or in logs.
 * - clearNotificationState runs on every logout and account change.
 */
export async function notificationProtocol() {
  if (!isNativeTrial()) return 1;
  try {
    return Number((await RoraDevice.notificationCapabilities())?.notifications) === 2 ? 2 : 1;
  } catch {
    return 1;
  }
}

export async function storeNotificationCredential(display, attachmentTag) {
  if (!isNativeTrial() || !display?.credential || !attachmentTag) return false;
  try {
    await RoraDevice.setNotificationCredential({
      credential: display.credential,
      expiresAt: display.expiresAt || '',
      apiOrigin: apiOrigin(),
      detailsPath: display.detailsPath,
      avatarPath: display.avatarPath,
      attachmentTag,
    });
    return true;
  } catch {
    return false;
  }
}

export async function clearNotificationState() {
  if (!isNativeTrial()) return;
  try {
    await RoraDevice.clearNotificationState();
  } catch {
    // Nothing is stored on a platform whose native side is not there yet.
  }
}

const BADGE_COOLDOWN_MS = 15_000;
let lastBadgeSync = 0;

/**
 * After the app comes to the front, and after a conversation is read here:
 * shown conversation notifications are re-read (read ones go), and the
 * iPhone's icon badge takes the authoritative total. Android launchers count
 * notifications themselves, so Android does not ask for the number. An
 * unknown total leaves the badge as it is; it is never set to a made-up 0.
 */
export async function syncNotificationState({ force = false } = {}) {
  if (!isNativeTrial()) return;
  try {
    await RoraDevice.reconcileNotifications();
  } catch {
    // Not provided on this platform yet.
  }
  if (Capacitor.getPlatform() !== 'ios') return;
  if (!force && Date.now() - lastBadgeSync < BADGE_COOLDOWN_MS) return;
  lastBadgeSync = Date.now();
  try {
    const { data } = await axios.get('/rora/main/push/badge');
    if (Number.isInteger(data?.badge) && data.badge >= 0) await RoraDevice.setBadgeCount({ count: data.badge });
  } catch {
    // Unknown: the badge stays as it is.
  }
}
