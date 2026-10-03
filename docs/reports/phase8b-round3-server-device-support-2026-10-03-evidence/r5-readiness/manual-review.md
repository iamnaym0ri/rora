# r5 readiness: manual review of the published phone source (server, 2026-10-03 ~18:45Z)

## What was reviewed

The two readiness records name these installed builds:
- **8B-R3-ANDROID-R5-READY:** `2e8545e50f8a38d5760f6be5c3d4591e3bbe90e4`
- **8B-R3-IOS-R5-READY:** `9e133280c465f044d506bde97414992471d9c2d6`

Both are ancestors of the published heads:
- Android `ac701f1d738ec67852de94ff385f55f7bf19010f`
- iOS `080eba185da109a95380b3eee12876fe1afa4ef1`

Nothing under `rora-frontend/src/platform`, `Auth.jsx` or `axios.jsx` differs between `9e133280` and Android's r5 shared JS. The iOS record says the same.

## Why the static verifier's FAILs are false negatives

The verifier (`verify-r5-readiness.mjs`, outputs `verifier-*.txt`) matches names and shapes. The phones implemented each r5 rule under different names, so the verifier reported FAIL or NOT FOUND for rules that are present. Each one is listed below.

### Shared JS (both builds)

- **`js.bridge.checkBinding` / `js.bridge.compatFallback` / `probe.bridge.checkBinding`: present.**
  - The check is `createBindingCheck` in `src/platform/notificationBinding.js`. `notificationBridge.js:78-86` wires it as `checkNotificationBinding()`.
  - `revoked` → `clear()`.
  - A shell without the method (`UNIMPLEMENTED`) → `"unsupported"` → `clear()`. This is the r4 compatibility fallback.
  - An answer arriving after another boundary → `"stale"`, which changes nothing.
  - `active`, `expired`, `none` and anything unknown keep state.
- **Reasons: present.**
  - `Auth.jsx` `sessionLossReason` maps a 401 or 440 to `session_ended`, and `session_user_missing` to `account_missing`.
  - `setAuthedUser` emits `session_start`, `account_change` or `session_ended`.
  - Logout emits `logout`; restriction emits `restricted`.
- **Reset mapping: present.** `pushReconciler.js` `notificationStateOnReset`:
  - `session_ended` → `check`.
  - `session_start` → `keep`, or `clear` when the stored owner is a different account (an account replacement detected at cold start).
  - Everything else → `clear`.

### Android native (`2e8545e5`)

- **`android.bindingStatus.request`: present.** `ConversationNotifications.java` `bindingStatus(Context)`, at about line 206:
  - no stored binding → `none`;
  - `bindingPath` must equal `RoraDevicePlugin.BINDING_PATH` (`/rora/main/push/display/binding`), otherwise `unknown`;
  - one GET with the bearer credential, within the budget;
  - 200 with `status: active` → `active`;
  - 401 `credential_expired` → `expired`;
  - 401 `credential_revoked` → if this is still the stored binding (generation plus `clearIf(credential)`), `clearAll()` runs synchronously (cancelAll, identity cache) before returning `revoked`;
  - anything else → `unknown`.
- **Cookies:** display, avatar and binding requests carry no WebView cookies (`2e8545e5`).

### iOS native (`9e133280`; native r5 is `379ebb70`)

- **`ios.bindingStatus.*` and `ios.setCredential.tagChangeClear`: present** in `RoraNotifications.swift`.
  - `notificationBindingStatus` (about line 84):
    - unavailable → `unknown`; absent, or stored behind a cleared boundary → `none`;
    - no validated `bindingURL` → `unknown`;
    - one GET on an ephemeral session: no cookies, no cache, bearer only, 4 s;
    - after the answer, it re-reads the store; a different credential, generation or cleared state → `unknown`;
    - `revoked` → `clearEverything` before `call.resolve`.
  - `setNotificationCredential` (about line 54): a different stored tag → `clearEverything` before `adopt`.
- **`ios.nse.minimalFallback` / `minimalCases` / `revokedDeletes`: present.** `NotificationService.swift` `minimal(_:)`, at about line 111:
  - fresh content: "Rora" / "You have new messages", category `rora.conversation`;
  - `sound = nil`, `badge = nil`, passive, relevance 0, no attachments, no original text.
  - Call sites: not authorized for this account; out of time; credential revoked; details unavailable; cleared during details (post-fetch re-check); cleared before donation; cleared before completion.
- **`ios.categories.match` (REVIEW): matches the server.** `RoraNotificationStore.swift` (about lines 306-307) builds `rora.conversation.n1…n9` and `.n9plus`. The iOS record reads all eleven registered categories back from the phone.

## Verdict

Both installed builds meet the r5 eligible-client minimum (contract §2 and §7):
- **Rule 0:** a 401 or 440 runs the binding check, cold start keeps state, logout, replacement and restriction clear, and late answers are fenced.
- **Badge:** answers carry the account (the iOS device test drops an answer for account 30).
- **Native binding check:** present, with the path pinned and `revoked` clearing before the answer.
- **Tag-change clear:** present on both platforms.
- **iOS:** the minimal fallback and the post-fetch re-checks are present.

**Still DEPENDENCY HOLD until activation:** real `active`/`expired`/`revoked` answers against a real credential, and real v2 delivery and enrichment.
- **iOS NSE revoked:** `.minimalAndForget` → `RoraNotificationStore.forget(attachmentTag:)` (label-scoped keychain delete, marks cleared), then minimal (`NotificationService.swift` ~156).
