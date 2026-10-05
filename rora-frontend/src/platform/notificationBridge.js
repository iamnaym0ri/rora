import { Capacitor } from '@capacitor/core';
import axios from '../axios.jsx';
import { createBadgeSync } from './badgeSync.js';
import { conversationKey } from './conversationKey.js';
import { isNativeTrial } from './native.js';
import { apiOrigin } from './nativeMedia.js';
import { createBindingCheck } from './notificationBinding.js';
import { RoraDevice } from './roraDevice.js';
import { nativeSessionBoundary } from './sessionBoundary.js';

/**
 * The JS half of notification contract v2's native bridge
 * (docs/mobile/phase8b-notification-contract-v2.md §7, r5). Android owns this
 * shared module; each platform owns its native side.
 *
 * - The capability is the native side's own answer: 2 only once its renderer
 *   (Android) or extension (iOS) and its credential storage work. A shell
 *   without the method sends no capability, which is protocol 1.
 * - The display credential goes from the registration answer straight to
 *   native storage. The conversation secret stays in this module's memory, for
 *   conversation keys. Neither is ever kept in WebView storage or logs.
 * - clearNotificationState runs on logout, account replacement, a restriction
 *   and a revoked binding. A session that merely ended asks native about its
 *   binding first (checkNotificationBinding).
 */
let conversationSecret = null;
// The Main conversation on screen (Messages), kept here so native hears about
// it as soon as a key can be computed, however late the secret arrives.
let activeThreadId = null;
// Conversations read here while no secret was known yet; cleared once it is.
const readsAwaitingKey = new Set();

function secretChanged(next) {
  conversationSecret = next;
  if (!next) readsAwaitingKey.clear();
  void announceActiveThread();
  if (next) void flushReadsAwaitingKey();
}

export async function notificationCapabilities() {
  if (!isNativeTrial()) return null;
  try {
    const notifications = Number((await RoraDevice.notificationCapabilities())?.notifications);
    return notifications === 1 || notifications === 2 ? { notifications } : null;
  } catch {
    return null;
  }
}

/**
 * A protocol 2 registration: the credential to native, the secret kept here.
 * The secret is replaced, never blanked first: every foreground registers
 * again, and a read credited meanwhile still clears its notification.
 */
export async function storeNotificationCredential(display, attachmentTag) {
  if (!isNativeTrial() || !display?.credential || !attachmentTag) { secretChanged(null); return false; }
  const next = typeof display.conversationSecret === 'string' ? display.conversationSecret : null;
  if (next !== conversationSecret) secretChanged(next);
  try {
    await RoraDevice.setNotificationCredential({
      credential: display.credential,
      expiresAt: display.expiresAt || '',
      apiOrigin: apiOrigin(),
      detailsPath: display.detailsPath,
      avatarPath: display.avatarPath,
      bindingPath: display.bindingPath,
      attachmentTag,
    });
    return true;
  } catch {
    return false;
  }
}

// After a session ends without a logout: is this installation still enrolled?
// (notificationBinding.js; contract r5 §7 rule 0). Native clears a revoked
// binding itself; the conversation secret goes here.
const checkBinding = createBindingCheck({
  bindingStatus: () => RoraDevice.notificationBindingStatus(),
  boundary: nativeSessionBoundary,
  clear: () => clearNotificationState(),
});

export async function checkNotificationBinding() {
  if (!isNativeTrial()) return 'none';
  return checkBinding();
}

/** A protocol 1 registration (activation off, or an older server): native drops what it holds. */
export async function dropNotificationCredential() {
  if (conversationSecret) secretChanged(null);
  if (!isNativeTrial()) return;
  try {
    await RoraDevice.setNotificationCredential({ credential: null });
  } catch {
    // Nothing is stored on a shell without the method.
  }
}

export async function clearNotificationState() {
  activeThreadId = null;
  secretChanged(null);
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

/**
 * The Main conversation on screen (a thread id), or null when none is: native
 * posts nothing for it while the app is in front. Sent again whenever the key
 * becomes computable (a secret that arrives after the thread opened).
 */
export async function setActiveThread(threadId) {
  activeThreadId = threadId ? String(threadId) : null;
  await announceActiveThread();
}

async function announceActiveThread() {
  const threadId = activeThreadId;
  const groupKey = threadId ? await conversationGroupKey(threadId) : null;
  // Another thread opened, or none, while the key was computed.
  if (threadId !== activeThreadId) return;
  await setActiveConversation(groupKey);
}

async function clearConversationByThread(threadId) {
  const groupKey = await conversationGroupKey(threadId);
  if (!groupKey) return false;
  if (isNativeTrial()) {
    try {
      await RoraDevice.clearConversationNotifications({ groupKey });
    } catch {
      // A shell without the method keeps it until the next push.
    }
  }
  return true;
}

async function flushReadsAwaitingKey() {
  for (const threadId of [...readsAwaitingKey]) {
    if (await clearConversationByThread(threadId)) readsAwaitingKey.delete(threadId);
  }
}

/** After a read here: that conversation's notification goes at once, and the badge follows. */
export async function conversationRead(threadId) {
  if (!(await clearConversationByThread(threadId)) && threadId != null) {
    // No secret yet (the registration is still on its way): cleared when it lands.
    if (readsAwaitingKey.size < 32) readsAwaitingKey.add(String(threadId));
  }
  await refreshBadge({ force: true });
}

const FOREGROUND_COOLDOWN_MS = 15_000;
let lastForegroundSync = 0;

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

/**
 * A registration was confirmed: the first one after a launch or a sign-in is
 * where the iPhone's icon badge first learns the account's total, without
 * waiting for the app to leave and come back to the front. Not forced: on a
 * foreground the foreground's own ask has just run, and the cooldown makes
 * the two one request.
 */
export async function notificationsRegistered() {
  await refreshBadge();
}

// GET /rora/main/push/badge -> setBadgeCount, through badgeSync.js, the badge's
// one scheduler: an unknown total leaves the badge as it is; an answer for
// another account, from before a logout or account change, or older than one
// already applied, is dropped.
const syncBadge = createBadgeSync({
  boundary: nativeSessionBoundary,
  fetchBadge: async () => (await axios.get('/rora/main/push/badge')).data,
  apply: (count) => RoraDevice.setBadgeCount({ count }),
  cooldownMs: FOREGROUND_COOLDOWN_MS,
});

async function refreshBadge({ force = false } = {}) {
  if (!isNativeTrial() || Capacitor.getPlatform() !== 'ios') return;
  await syncBadge({ force });
}
