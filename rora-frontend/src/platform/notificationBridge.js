import { Capacitor } from '@capacitor/core';
import axios from '../axios.jsx';
import { createBadgeSync } from './badgeSync.js';
import { conversationKey } from './conversationKey.js';
import { isNativeTrial } from './native.js';
import { apiOrigin } from './nativeMedia.js';
import { RoraDevice } from './roraDevice.js';
import { nativeSessionBoundary } from './sessionBoundary.js';

/**
 * The JS half of notification contract v2's native bridge
 * (docs/mobile/phase8b-notification-contract-v2.md §7, r2). Android owns this
 * shared module; each platform owns its native side.
 *
 * - The capability is the native side's own answer: 2 only once its renderer
 *   (Android) or extension (iOS) and its credential storage work. A shell
 *   without the method sends no capability, which is protocol 1.
 * - The display credential goes from the registration answer straight to
 *   native storage. The conversation secret stays in this module's memory, for
 *   conversation keys. Neither is ever kept in WebView storage or logs.
 * - clearNotificationState runs on every logout and account change.
 */
let conversationSecret = null;

export async function notificationCapabilities() {
  if (!isNativeTrial()) return null;
  try {
    const notifications = Number((await RoraDevice.notificationCapabilities())?.notifications);
    return notifications === 1 || notifications === 2 ? { notifications } : null;
  } catch {
    return null;
  }
}

/** A protocol 2 registration: the credential to native, the secret kept here. */
export async function storeNotificationCredential(display, attachmentTag) {
  conversationSecret = null;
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
    conversationSecret = typeof display.conversationSecret === 'string' ? display.conversationSecret : null;
    return true;
  } catch {
    return false;
  }
}

/** A protocol 1 registration (activation off, or an older server): native drops what it holds. */
export async function dropNotificationCredential() {
  conversationSecret = null;
  if (!isNativeTrial()) return;
  try {
    await RoraDevice.setNotificationCredential({ credential: null });
  } catch {
    // Nothing is stored on a shell without the method.
  }
}

export async function clearNotificationState() {
  conversationSecret = null;
  if (!isNativeTrial()) return;
  try {
    await RoraDevice.clearNotificationState();
  } catch {
    // Nothing is stored on a shell without the method.
  }
}

/** The key (`g`) of a Main conversation for this binding, or null before a v2 registration. */
export async function conversationGroupKey(threadId) {
  const secret = conversationSecret;
  if (!secret) return null;
  try {
    const key = await conversationKey(secret, threadId);
    // The binding changed while the key was computed: it belongs to no one now.
    return secret === conversationSecret ? key : null;
  } catch {
    return null;
  }
}

/** The conversation on screen, or null: native posts nothing for it while the app is in front. */
export async function setActiveConversation(groupKey) {
  if (!isNativeTrial()) return;
  try {
    await RoraDevice.setActiveConversation({ groupKey: groupKey || null });
  } catch {
    // A shell without the method shows notifications as before.
  }
}

/** After a read here: that conversation's notification goes at once, and the badge follows. */
export async function conversationRead(threadId) {
  const groupKey = await conversationGroupKey(threadId);
  if (groupKey && isNativeTrial()) {
    try {
      await RoraDevice.clearConversationNotifications({ groupKey });
    } catch {
      // A shell without the method keeps it until the next push.
    }
  }
  await refreshBadge({ force: true });
}

const FOREGROUND_COOLDOWN_MS = 15_000;
let lastForegroundSync = 0;
let lastBadgeSync = 0;

/**
 * When the app comes to the front. The iPhone's icon badge takes the
 * authoritative total. Android launchers count notifications themselves, so
 * Android does not ask for the number; it re-reads the conversation
 * notifications it shows instead, so ones read elsewhere go (an Android
 * addition to the contract, proposed for r3).
 */
export async function syncNotificationState() {
  if (!isNativeTrial()) return;
  if (Capacitor.getPlatform() === 'ios') { await refreshBadge(); return; }
  if (Date.now() - lastForegroundSync < FOREGROUND_COOLDOWN_MS) return;
  lastForegroundSync = Date.now();
  try {
    await RoraDevice.reconcileNotifications();
  } catch {
    // Not provided by this shell.
  }
}

// GET /rora/main/push/badge -> setBadgeCount. An unknown total ({ badge: null })
// or a server without the route leaves the badge as it is; it is never set to
// a made-up 0. An answer from before a logout or account change, or older than
// one already applied, is dropped (badgeSync.js).
const syncBadge = createBadgeSync({
  boundary: nativeSessionBoundary,
  fetchTotal: async () => (await axios.get('/rora/main/push/badge')).data?.badge,
  apply: count => RoraDevice.setBadgeCount({ count }),
});

async function refreshBadge({ force = false } = {}) {
  if (!isNativeTrial() || Capacitor.getPlatform() !== 'ios') return;
  if (!force && Date.now() - lastBadgeSync < FOREGROUND_COOLDOWN_MS) return;
  lastBadgeSync = Date.now();
  await syncBadge();
}
