import { registerPlugin } from '@capacitor/core';

// The app's own Capacitor plugin (Android: RoraDevicePlugin.java; iOS: its
// counterpart). One proxy for every caller.
//
// Notification contract v2 §7 (r5) pins seven methods both shells implement:
//   notificationCapabilities() -> { notifications: 1 | 2 }
//   setNotificationCredential({ credential, expiresAt, apiOrigin, detailsPath, avatarPath, bindingPath, attachmentTag })
//     ({ credential: null } deletes everything stored; a new tag clears the previous binding's state first)
//   clearNotificationState()
//   notificationBindingStatus() -> { status: "active" | "expired" | "revoked" | "none" | "unknown" }
//     (one GET of bindingPath with the stored credential; native clears a revoked binding before answering)
//   setBadgeCount({ count })
//   clearConversationNotifications({ groupKey })
//   setActiveConversation({ groupKey })   (null when none is on screen)
// Android also has reconcileNotifications() (re-read the shown conversations),
// and debuggable Android builds debugDeliverConversationPush({ data }).
// Callers go through notificationBridge.js, which treats a missing method as
// a shell that predates the contract.
export const RoraDevice = registerPlugin('RoraDevice');
