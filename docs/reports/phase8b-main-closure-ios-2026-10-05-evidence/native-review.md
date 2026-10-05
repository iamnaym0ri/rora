# Rora phase 8B: iOS native review (read-only), 2026-10-05

Reviewer: read-only helper for the iMac/iPhone lead. I edited, staged, committed, checked out and stashed nothing. I touched no device and ran no xcodebuild.

## 0. State, scope, method

| Item | Value |
| --- | --- |
| Worktree / branch | `/Users/josh/Projects/rora-ios-p8b`, `ios/phase-8b-device-testing`, HEAD `cd402172` |
| App source | `git diff 36adbe98 HEAD -- rora-frontend` is empty, so the app source is `36adbe98` |
| Native tree | `git diff 8d23fc8b HEAD -- rora-frontend/ios` is empty, and no native commit follows `8d23fc8b`. `379ebb70..8d23fc8b` touches 5 native files (+173/-38) |
| Shared JS | `git diff 0dc91c97 HEAD -- rora-frontend/src` is empty, so it is identical to Android `0dc91c97`, which is also the last-fetched `origin/android/phase8b-device-testing` |
| Contract | `docs/mobile/phase8b-notification-contract-v2.md`, sha256 `041eacaa9df5dc921d125a13e168abfd3eb62d91909543c50b2e5a5c204e761a` (verified), last commit `41dc583d` |
| Live server cross-check | `origin/main` `3b28b1c0` (last fetch; no new fetch): the route constants (`pushRegistrationService.js:66-70`) and the binding answers (`pushDisplayService.js:140-145`) match the native pins and parser exactly |
| Swift fixtures | `node` is not on PATH. I ran the npm script's exact command (`xcrun swiftc -o <dir>/fixtures RoraNotificationStore.swift NotificationPlan.swift Tests/.../main.swift`, from `scripts/mobile/notificationPlan.test.mjs:13-26`) with the output in the scratchpad: **128/128 passed** |
| `npm run test:mobile` | Node v22.23.3 from `~/.cache/rora-audit-toolchain` (the harness's own toolchain): **146/146 pass**, 0 fail, 0 skipped. Before running it I checked that the only test that writes is `notificationPlan.test.mjs`, which writes to an OS temp dir |
| Git status, before and after both runs | `git status --porcelain`: 0 entries before and after. The ignored set is unchanged (10 entries) |
| **Concurrent change during the review (not mine)** | At 01:37 CDT the lead committed `d09ad079` on top of `cd402172`. It is docs-only: the round 3 iOS report and the tri-track status. `git diff cd402172 d09ad079 -- rora-frontend backend-logic` is empty, so every finding here holds at `d09ad079`. An untracked `docs/reports/phase8b-main-closure-ios-2026-10-05-evidence/` (builds.json, an NSE recorder log, tooling copies) appeared at 01:33-01:34 CDT. My commands were read-only and wrote only to the scratchpad |

Legend:
- **RETAINED**: the current source has the property (file:line).
- **DEFECT**: a real gap. Each one is in the ranked list in §11.
- **UNCLEAR**: source alone cannot settle it; the reason is given.

---

## 1. Binding path, bounded status request, revoked-state clearing

| Property | Verdict | Evidence |
| --- | --- | --- |
| `setNotificationCredential` pins `detailsPath` and `avatarPath` exactly, and `bindingPath` exactly or absent (r4 page) | RETAINED | `RoraShared/RoraNotificationStore.swift:18-20` (routes), `:46-47` (exact match), `:54` (absent → nil). Called from `App/RoraNotifications.swift:42-53`. Fixtures `Tests/NotificationPlanFixtures/main.swift:206-211, 222-224` |
| Other input checks: `rpd1.` bearer of printable ASCII up to 4096 chars; https origin with no user info, path, query or fragment (normalized); 32-hex tag | RETAINED | `RoraNotificationStore.swift:40-48, 50-55` |
| `{credential:null}` deletes the stored credential (the tag is inside that item) | RETAINED | `RoraNotifications.swift:38-41` → `RoraNotificationStore.swift:160-164` |
| A different stored tag is cleared before the new credential is adopted, in the same main-queue turn | RETAINED | `RoraNotifications.swift:54-59` |
| `notificationBindingStatus`: one GET of `apiOrigin + bindingPath` with the stored bearer; the credential never crosses the bridge | RETAINED (GET and bearer) | `RoraNotifications.swift:93-118`, `RoraNotificationStore.swift:67-69` |
| Ephemeral session, no cookie store, no cookies sent, no URL cache | RETAINED | `RoraNotifications.swift:111-114` (request), `:135-140` (configuration) |
| 4 s hard limit | RETAINED | `RoraNotifications.swift:112, 141-143`: `timeoutIntervalForResource = 4` covers start to last byte, and `waitsForConnectivity = false`. `RoraNotificationStore.swift:301` |
| **No redirects** | **DEFECT (D1)** | `RoraNotifications.swift:117-118` builds `URLSession(configuration:)` with no delegate, so URLSession follows any 3xx. The extension refuses redirects (`NotificationService.swift:245, 293-302`); the binding check does not |
| Answers `active`/`expired`/`revoked`/`none`/`unknown` per contract §4/§7 | RETAINED | `RoraNotificationStore.swift:304-318` (200 needs `v:2` and `status:"active"`; 401 by `code`; anything else is unknown). `RoraNotifications.swift:96-110`: unreadable → unknown, nothing stored or credential left behind a clear → none, no `bindingPath` → unknown with no request. Fixtures `main.swift:177-194` |
| `revoked` clears natively **before** resolving | RETAINED | `RoraNotifications.swift:126-127`. The extension already marked it revoked: `:89-92` |
| A late answer about a replaced or cleared binding reads `unknown` | RETAINED | `RoraNotifications.swift:122-125`: same credential, same generation and not ended, or `unknown` |
| The extension writes the revoked boundary state | RETAINED | `NotificationService.swift:157-159` → `RoraNotificationStore.swift:214-218` (deletes only that tag's item, then `mark(.revoked)`), state at `:91-97` |
| Full clear at the next sweep or binding check | RETAINED, with a gap | Sweep at every `didBecomeActive` (`AppDelegate.swift:18` → `RoraNotifications.swift:332-336, 340-343`). Binding check at `RoraNotifications.swift:89-92`. `clearEverything` (`:159-176`) marks `cleared` (`RoraNotificationStore.swift:169-172`). Gap (D4): an adopt that lands before either of them overwrites `revoked` with `active` without the full clear |

## 2. Account, tag and generation checks before and after enrichment (extension)

| Property | Verdict | Evidence |
| --- | --- | --- |
| Before any request: payload tag equals stored tag, binding not ended, credential not expired | RETAINED | `NotificationService.swift:51` → `NotificationPlan.swift:91-107` |
| Minimal fallback whenever the push can't be authorized (foreign tag, no credential, unreadable before first unlock, ended, 404, revoked): "Rora / You have new messages", `badge=nil`, `sound=nil`, no attachment, `rora.conversation`, passive | RETAINED | `NotificationPlan.swift:94-102, 173-174`. `NotificationService.swift:111-125` (built fresh, so nothing of the original survives except `userInfo`/`threadIdentifier` for the tap) |
| Re-check after the details answer, before any answer is used (render, read-elsewhere, generic) | RETAINED | `NotificationService.swift:147, 163, 167` |
| Re-check before donation; re-check after donation, deleting its own donation if no longer current (donation undo) | RETAINED | `NotificationService.swift:201` and `:220-226` |
| Out-of-time path re-checks (minimal if no longer current) | RETAINED | `NotificationService.swift:69-83` |
| Content handler runs exactly once | RETAINED | `NotificationService.swift:85-93` |
| Torn keychain read retry | RETAINED | `RoraNotificationStore.swift:181-200`: boundary read before and after the credential, 3 tries, and if it keeps changing → `.absent` (minimal). The write orders make a torn read fail safe: adopt writes the credential then the boundary (`:149-155`), clear writes the boundary then the credential (`:169-172`) |
| Generation | RETAINED (app side); not used in the extension, by design | The extension keys on tag plus boundary state. The tag is `sha256("rora.push.attachment.v1"|installationId|revision)[0..32]` (`backend-logic/pushArch/pushIdentity.js:32-41`) and changes on every revision bump, so a tag check is a revision check. Generations fence the app's async work: `RoraNotifications.swift:106, 122-125, 164-168` |
| Sweeps at +5 s and +30 s after a clear (stale notifications, donations, fenced badge) | RETAINED for explicit clears; **DEFECT (D2)** on the native tag-change path | `RoraNotifications.swift:164-172`. The guard `generation == clearedGeneration` is always false after the adopt at `:59`, so the sweeps never run after the tag-change clear at `:54-58` |
| Logs carry outcomes only | RETAINED | `NotificationService.swift:36, 91` (statuses and kinds only; no credential, event, key or URL) |
| Device proof | partial | Real extension run, recorder tier (round 3 report §11): enriched DM, badge 3/4/5 from details, category `.n1`-`.n3`. Logout or switch during enrichment: fixtures only (`main.swift:83-93`) |

## 3. Hidden-preview categories, communication notifications, badge

| Property | Verdict | Evidence |
| --- | --- | --- |
| Exactly 11 categories: `rora.conversation`, `.n1`-`.n9`, `.n9plus`, with count-only placeholders and no `%u` | RETAINED | `RoraNotificationStore.swift:330-347`. Registered at every launch (`AppDelegate.swift:17` → `RoraNotifications.swift:308-314`) with `options: []` (no `hiddenPreviewsShowTitle`/`Subtitle`). Fixture `main.swift:116-130`. Device C1 PASS (round 3 report §3) |
| Category re-set from the details' current `unread`; every fallback uses `rora.conversation` | RETAINED | `NotificationService.swift:186` (enriched); `:103` (generic), `:117` (minimal), `:153` (read elsewhere) |
| Communication notification only for an authorized push | RETAINED | Intent built only from server details (`NotificationService.swift:193-198`); `donate()` only after `stillCurrent` (`:201-208`); `content.updating(from:)` (`:212`); plain fallback if the capability is missing (`:214-218`). A group is the conversation itself with no sender image (`:179, 191-195`) |
| Entitlement and Info.plist | RETAINED | `App/App.entitlements:3` has `com.apple.developer.usernotifications.communication = true` (app target only). `NSUserActivityTypes = INSendMessageIntent` in `App/Info.plist:55-58` and `RoraNotificationService/Info.plist:30-33`. Works with the entitlement on the app only: the device showed "details + picture" (round 3 §11, recorder tier) |
| Badge = the details' authoritative total, never a local increment | RETAINED | `NotificationService.swift:187` (render) and `:155` (read elsewhere). A null details badge keeps the payload `b`, which is this binding's, after the tag check. The app badge only ever takes the page's `/push/badge` total (`RoraNotifications.swift:180-194`; `notificationBridge.js:217-227`). No increment anywhere in native |
| Note (OS behaviour, owner decision) | — | Round 3 §11: with previews hidden, iOS still showed the sender's picture on the lock screen for these communication notifications. Contract §7 only promises "never shows a name" |

## 4. Foreground suppression, read cleanup, taps, stale reconciliation

| Property | Verdict | Evidence |
| --- | --- | --- |
| `willPresent` returns `[]` when `thread-id` equals the active key | RETAINED | `RoraNotifications.swift:289-296`. The wrapper is installed on `setActiveConversation` (`:224, 281-287`). Capacitor's router holds the handler weakly (`node_modules/@capacitor/ios/Capacitor/Capacitor/NotificationRouter.swift:19`), so the wrapper is kept in a static (`:266`). The page still hears every push (`PushNotificationsHandler.swift:20-22`). v2 device run NOT RUN (tri-track §3, row "v2 matrix") |
| The active key covers only the conversation on screen | **DEFECT (D3, Low)**; the session-end path is **UNCLEAR** (race) | Process-wide static (`RoraNotifications.swift:265`), reset only by the page (`MessagesSection.jsx:1324-1328` cleanup → `notificationBridge.js:139-150`) or by `clearEverything` (`:160`). Definite after a WebContent-process termination: Capacitor resets the bridge and reloads (`WebViewDelegationHandler.swift:164-168`) with no page cleanup and leaves the app's static alone. On a session-end document replace (`Auth.jsx:129-137`) the key stays stale only if the navigation commits before React flushes the Messages unmount; source cannot settle that ordering |
| Read cleanup (a conversation's delivered notifications go when it is read) | RETAINED | `RoraNotifications.swift:197-211` (match on `threadIdentifier`). JS: `MessagesSection.jsx:1305` → `notificationBridge.js:172-178` (a read before the key is known waits in `readsAwaitingKey`, `:165-176`). Device PASS (round 3 §11, 03:07:10Z) |
| Warm taps durable | RETAINED | Native passes taps through unchanged (`RoraNotifications.swift:298-300`). Capacitor keeps the event until it is consumed (`@capacitor/push-notifications/ios/.../PushNotificationsHandler.swift:79`, `retainUntilConsumed: true`). JS has one tap owner (`NativePlatformBridge.jsx:236-242`) and a journal (`pushTap.js:25-58, 71-113`) |
| Cold taps durable | JS RETAINED; native hand-off **UNCLEAR** | JS: 24 h localStorage journal, replay when auth settles (`NativePlatformBridge.jsx:243-250, 313-316`), and the minimal fallback keeps `userInfo` (`NotificationService.swift:115`). Native: the notification-centre delegate is only set when the bridge is created inside `scene(_:willConnectTo:)` (`SceneDelegate.swift:7-14` → Capacitor `CapacitorBridge.swift:211`), after `didFinishLaunching`, and Capacitor's `CAPSceneDelegateProxy.swift:17-35` does not consume `connectionOptions.notificationResponse`. Not device-proven in 8B (round 2 report l.215: "Cold tap with the new JS: NOT RUN"; tri-track l.70: v2 warm/cold tap NOT RUN) |
| Stale-notification reconciliation | RETAINED | At every activation: `RoraNotifications.swift:329-357` + `NotificationPlan.swift:133-140` (removes notifications after a clear or revoke and other tags; keeps v1 and the current binding's; unreadable decides nothing). Fixtures `main.swift:104-113`. iOS has no read-elsewhere reconcile; that is Android-only and optional (contract §7) |

## 5. Account-safe badge ordering and session boundaries

| Property | Verdict | Evidence |
| --- | --- | --- |
| A badge answer for another account (or none) is dropped | RETAINED | `badgeSync.js:43`. Test `badgeSync.test.mjs:181`. Device PASS (round 3 §4, `{7, account 30}` dropped) |
| An answer after a logout or account change is dropped | RETAINED | `badgeSync.js:35, 42`; `accountRequests.js:8-13, 28-36` |
| Sequence fence (an older answer never overwrites a newer one) | RETAINED | `badgeSync.js:34, 46-49`. Tests `badgeSync.test.mjs:94-130` |
| Unknown total never becomes 0 | RETAINED | `badgeSync.js:44-45` |
| Cold start does not clear | RETAINED | Native launch only registers categories and installs the sweep (`AppDelegate.swift:16-20`). JS `session_start` keeps (`pushReconciler.js:29`; `Auth.jsx:123-125`). Device D1 PASS (round 3 §4) |
| 440 and 401 call the binding check and never clear | RETAINED | `Auth.jsx:63-67, 166-170, 318` (`session_ended`; `account_missing` clears). `pushReconciler.js:28, 80-81` → `notificationBinding.js:16-33`. Tests `pushReconciler.test.mjs:122,156`, `notificationBinding.test.mjs:16`. Device D1 440/401 PASS (round 3 §4) |
| Badge fence while no binding is current | RETAINED | `RoraNotifications.swift:345-347` (sweep), `:365-371` (per process), `:162` (reset at clear), `:187` (page set) |
| The badge path is iOS-only, as the contract specifies | RETAINED | `notificationBridge.js:192, 225` |

## 6. Signing, entitlements, keychain and app group (exact values)

| Item | App target | Extension target | Evidence |
| --- | --- | --- | --- |
| Development team | `9W8CN9V8NR` (Debug and Release) | `9W8CN9V8NR` (Debug and Release) | pbxproj `:443, 467` / `:490, 515` |
| Signing | Automatic; project `CODE_SIGN_IDENTITY = "iPhone Developer"` (both configurations) | Automatic | `:440, 464, 488, 513`; `:346, 408` |
| Bundle id | `$(RORA_APP_ID)` | `$(RORA_APP_ID).NotificationService` | `:452, 475` / `:499, 524` |
| `RORA_APP_ID` | Tracked default `com.rorasocial.trial` (`:369, 424`). Device builds pass `RORA_APP_ID=com.rorasocial.app` on the xcodebuild command line (untracked `~/.cache/rora-ios-tooling/harness/build.sh:26-28` + `release-profile.env`), giving `com.rorasocial.app` / `com.rorasocial.app.NotificationService` | same setting | — |
| Entitlements file | `App/App.entitlements` | `RoraNotificationService/RoraNotificationService.entitlements` | `:441, 465` / `:487, 512` |
| `aps-environment` | `development` (one file for both configurations) | none (not needed) | `App.entitlements:3` |
| Associated domains | `applinks:app.rorasocial.com`, `applinks:rorasocial.com` | — | `App.entitlements:3` |
| Communication notifications | `com.apple.developer.usernotifications.communication = true` | — | `App.entitlements:3` |
| `keychain-access-groups` | `$(AppIdentifierPrefix)$(RORA_APP_ID)`, `$(AppIdentifierPrefix)$(RORA_APP_ID).notifications`, i.e. `9W8CN9V8NR.com.rorasocial.app` and `9W8CN9V8NR.com.rorasocial.app.notifications` | `$(AppIdentifierPrefix)$(RORA_APP_ID).notifications` = `9W8CN9V8NR.com.rorasocial.app.notifications` | `App.entitlements:3`; `RoraNotificationService.entitlements:3` |
| `RoraKeychainGroup` (Info.plist, read at runtime) | `$(AppIdentifierPrefix)$(RORA_APP_ID).notifications` | same | `App/Info.plist:59-60`; `RoraNotificationService/Info.plist:37-38`; guard against an unexpanded value at `RoraNotificationStore.swift:127-131` |
| App group | none | none | Contract §7: not required. Consistent |
| Filtering entitlement | absent | absent | Owner option (contract §7.1) |
| `NSUserActivityTypes` | `INSendMessageIntent` | `INSendMessageIntent` | Info.plists above |
| Extension point | — | `com.apple.usernotifications.service`, principal class `$(PRODUCT_MODULE_NAME).NotificationService` | `RoraNotificationService/Info.plist:23-29` |
| Keychain item | — | — | Service `rora.notifications.display`, accounts `credential`/`boundary`, `AfterFirstUnlockThisDeviceOnly`, not synchronizable (`RoraNotificationStore.swift:123-125, 269`) |
| Deployment target / Swift | 15.0 / 5.0 | 15.0 / 5.0; `APPLICATION_EXTENSION_API_ONLY = YES`, `SKIP_INSTALL = YES` | `:445, 455` / `:486, 492, 501, 503` |
| Embedding | "Embed Foundation Extensions" (PlugIns) plus target dependency | Sources: NotificationService, NotificationPlan, RoraNotificationStore; resource `RoraIcon.png` | pbxproj `:41-51, 288-293, 276-285, 253-260` |
| `UIBackgroundModes` | none (not needed: alert pushes with an extension) | — | `App/Info.plist` |

**Consistency.** Both targets name the keychain group in their entitlements and in `RoraKeychainGroup` with the same expression, and `RORA_APP_ID` is set at project level or on the command line, so both targets always resolve to the same group. The device evidence agrees: the app stored the credential and the extension read it (round 3 §10/§11).

## 7. Clean-candidate hygiene

| Check | Result | Evidence |
| --- | --- | --- |
| Diagnostic recorder, harness or command mailbox (`Documents/rora-cmd`, `TEMPORARY-DIAG`, `roraDiag`, `rora.notifications.diag`, `probe2.patch`, `nse.patch`, `SceneDelegate.probe`) | **None** in any tracked file outside `docs/`, and none in `docs/` either | `git grep` returns 0. The only `rora-cmd` matches anywhere (`src/`, and the synced bundle in ignored `ios/App/App/public`) are the product's ⌘K launcher CSS class `rora-cmd-launcher` (`src/blocks/features/selfVerseCommandLauncher.jsx:174`). False positive |
| Working tree equals HEAD | yes | `git status --porcelain` is empty. The harness overlays live outside Git (`~/.cache/rora-ios-tooling/harness`), and `build.sh:14-16, 30-31` restores and byte-checks `SceneDelegate.swift`/`NotificationService.swift` |
| Ignored leftovers | `ios/App/App/SceneDelegate.swift.orig` | Byte-identical to the tracked `SceneDelegate.swift` (sha256 `dd411f20…`), ignored by root `.gitignore:67` (`*.orig`), and not referenced in `project.pbxproj`, so never compiled. Harmless; can be deleted |
| Fixture routing | none | Native has no fixture input path. `Tests/` belongs to no target (0 references in pbxproj). JS harness pages (`*-harness.html`, `designStudioHarness.html`) are separate dev entries; the mobile build only builds `index.html` (`vite.mobile.config.mjs`, no rollup inputs; `scripts/mobile/build.mjs:25`) |
| Hard-coded credentials or tokens | none | Only the format check (`RoraNotificationStore.swift:40`) and fake test values (`Tests/.../main.swift:29, 197-219`; `pushReconciler.test.mjs:52`), which are not shipped |
| Test bypass | none | `trusted()` is always enforced (`SceneDelegate.swift:149-156`). The origin must be https (`RoraNotificationStore.swift:43`). There is no `#if` in any native source. Android's `debugDeliverConversationPush` has no iOS counterpart and no JS caller. `pushProof.js` is behind a build-time `VITE_MOBILE_PUSH_PROOF` (`NativeTrialControls.jsx:11`, `pushProof.js:7`), which no tracked env file sets |
| Debug-only code that would ship in Release | none | The Debug-only behaviour comes from `CAPACITOR_DEBUG` (§8, D6), which Release does not carry |

## 8. Debug vs Release

| Setting | Debug | Release | Where |
| --- | --- | --- | --- |
| Base xcconfig | `ios/debug.xcconfig` (`CAPACITOR_DEBUG = true`), at project and App target level | none | pbxproj `:318, 437`; `debug.xcconfig:1` |
| `CAPACITOR_DEBUG` (Info.plist) | `"true"` | `""` | `App/Info.plist:24-25` |
| → `WKWebView.isInspectable` (iOS ≥ 16.4) | **true** | false (`capacitor.config.ts` has no `ios.webContentsDebuggingEnabled`) | Capacitor `CAPInstanceDescriptor.swift:137-147`, `CapacitorBridge.swift:472-478` |
| → Capacitor logging | **on**: JS `console.dir` of every plugin call **with its options**, including the `setNotificationCredential` bearer; native logs plugin/method/callback ids only | off | `CapacitorBridge.swift:26-37`; `CAPInstanceConfiguration.m:20-29`; `assets/native-bridge.js:908-910` (+ `createLogToNative`); `WebViewDelegationHandler.swift:213`. `console.dir` is not bridged to native (`native-bridge.js:317`) |
| `SWIFT_ACTIVE_COMPILATION_CONDITIONS` | `DEBUG` (project, App, extension) | `""` (App, extension) | `:374, 454, 502` / `:477, 527` |
| `OTHER_SWIFT_FLAGS` (App) | `$(inherited) -D COCOAPODS -DDEBUG` (CocoaPods leftover; no source reads it) | unset | `:451` |
| `GCC_PREPROCESSOR_DEFINITIONS` | `DEBUG=1` | unset | `:355-358` |
| Optimization | Swift `-Onone`; C `0` | Swift `-O`, `wholemodule`; C default | `:375, 354` / `:430, 429` |
| `ENABLE_TESTABILITY` / `ONLY_ACTIVE_ARCH` / `GCC_DYNAMIC_NO_PIC` | YES / YES / NO | defaults | `:350, 367, 352` |
| Debug info | `dwarf`; `MTL_ENABLE_DEBUG_INFO = YES` | `dwarf-with-dsym`; NO; `ENABLE_NS_ASSERTIONS = NO`; `VALIDATE_PRODUCT = YES` | `:348, 366` / `:410, 422, 411, 431` |
| Debug dylibs | `App.debug.dylib` and the extension's `.debug.dylib` (Xcode default; the round 3 receipts hash them) | none | round 3 report §2.2 |
| Native `#if DEBUG` paths | none | none | `git grep '#if' rora-frontend/ios`: 0 hits |
| Identical in both | team, Automatic signing, `CODE_SIGN_IDENTITY "iPhone Developer"`, entitlements (incl. `aps-environment development`), Info.plists, bundle ids, `RORA_*` defaults, deployment target | | |
| Server URL | `capacitor.config.ts:18`: no `server.url` (no live reload), hostname `localhost`, `iosScheme: capacitor`, `cleartext: false`. iOS swaps the host for `RoraWebViewHost` (= `RORA_LINK_HOST`; tracked default `""`, device builds `app.rorasocial.com`; `SceneDelegate.swift:38-44`). The API origin is compiled into the web bundle (`vite.mobile.config.mjs:14-17`, from the release profile; device builds use `https://api.rorasocial.com`) | same | |
| `aps-environment` in Release | `development` unless re-signed for distribution, or the entitlements are regenerated by `scripts/mobile/associations.mjs:130-142` (release → `production`, default output `docs/mobile/staging/.local`). No tracked iOS archive/export script (`scripts/mobile/release.mjs` is Gradle-only) | | |

**Fact for the report:** every iPhone build in round 3, including the "clean candidates", was **Debug** (round 3 report §2.2). Their WebView is inspectable and Capacitor logs plugin options to it.

**Release path (untracked).** The lead's new `…-2026-10-05-evidence/tooling/archive.sh:9-22` runs `xcodebuild archive -configuration Release` with the same `RORA_*` overrides, Apple Development signing ("inspection only"). It then checks for debug dylibs, diag strings in the App/NSE binaries, entitlements, `codesign --verify` and the privacy manifest/icon. Such an archive still carries `aps-environment development` (one entitlements file; development signing). Its diag check greps the native binaries for `rora-cmd`. That is fine there, but if the same pattern is ever pointed at the web bundle it will hit the product class `rora-cmd-launcher`; use `Documents/rora-cmd` instead.

## 9. Duplicate iOS JS? iOS-only branches in shared JS

| Check | Result |
| --- | --- |
| Duplicate iOS-specific JS implementation of the contract | **None.** The only `RoraDevice` registration is `src/platform/roraDevice.js:20`. No notification bridge method is called outside `notificationBridge.js` (`git grep`). No iOS-named modules exist |
| Ownership | `rora-frontend/src` is identical to Android `0dc91c97`; the module headers say Android owns it (`notificationBridge.js:13-14`) |
| iOS-only branches (notifications) | `notificationBridge.js:192` (foreground: badge refresh on iOS, `reconcileNotifications` on Android), `:225` (`refreshBadge` iOS-only), `pushController.js:54` (registration platform string). All match contract §7 JS rules 8-9 |
| iOS-only branches (other) | `NativeFileInput.jsx:27` (iOS system chooser), `NativeSelectMenu.jsx:128` (Android-only menu), `mobileOAuth.js:55` |

## 10. Server changes now live: native impact

| Server change | Native handling | Verdict |
| --- | --- | --- |
| Account replacement on the same APNs token answers **201** with a new tag and credential | Native never sees the HTTP status: registration is JS, and axios resolves any 2xx (`pushReconciler.js:122-134`). Nothing branches on 200 vs 201. The new tag triggers the native tag-change clear when the old credential is still stored (`RoraNotifications.swift:54-59`); JS clears first when its owner record names the previous account (`pushReconciler.js:29, 76-79`) | Compatible; late-cleanup gap D2 |
| The old credential is revoked mid-flight | Extension: 401 `credential_revoked` → minimal plus a tag-scoped forget (`NotificationService.swift:157-159`; `RoraNotificationStore.swift:214-218`); every later checkpoint sees the tag change → minimal (`NotificationPlan.swift:113-126`). Binding check: a late `revoked` about A after B was adopted reads `unknown` (`RoraNotifications.swift:122-125`) | RETAINED; races D4 |
| Old queued pushes dropped (`suppressed:account_changed`) | Fewer late arrivals. Ones already handed to APNs still get the minimal fallback and are removed by tag at the next activation | Compatible |
| Unconfirmed or failed-undo bindings are never sent to; the sweep detaches within about 3 min; the binding route can answer `active` during that window | No pushes means nothing to render. A registration that lost its session answers 401 `{unauthenticated, session_ended}` (`origin/main pushRegistrationService.js:252`): JS treats it as `failed` and stores nothing. An interim `active` keeps state; a later `revoked` clears | Compatible |
| Transactional session revocation | The credential dies with the session → next 401 → `session_ended` → binding check `revoked` → native clear before resolve (`RoraNotifications.swift:126-127`) | Compatible |
| 409 `token_in_use` (additive `reason`) | A JS registration failure; native untouched | Compatible |
| Same account again after expiry → 200, same binding | Same tag, no clear; queued work survives | Compatible |

---

## 11. Ranked defect list

| # | Severity | Where | Concrete failure scenario | Minimal fix |
| --- | --- | --- | --- | --- |
| **D1** | **Medium-low** (a required property is missing; practical exposure is low because the origin is pinned https) | `App/RoraNotifications.swift:117-118` (session has no delegate), `:135-145` | If `GET https://api…/rora/main/push/display/binding` ever answers 3xx (edge or maintenance redirect, domain move, proxy mistake), URLSession follows it. It is then no longer "one GET to the pinned route": the redirect target's answer decides `revoked` (→ native `clearEverything`) or `active`. Depending on whether CFNetwork carries `Authorization` across the redirect (**UNCLEAR** from source), the display bearer can reach the redirect target. The extension's details/avatar requests refuse redirects (`NotificationService.swift:245, 293-302`); the binding check does not | Move `NoRedirects` into `RoraShared`. Build the binding session as `URLSession(configuration: …, delegate: NoRedirects.shared, delegateQueue: nil)`; a 3xx then maps to `unknown` (already the case in `RoraNotificationStore.swift:315-316`) |
| **D2** | **Low** (narrow race; old account's identity can persist) | `App/RoraNotifications.swift:54-59` with `:164-172` | Native-detected account replacement: a cold start, B signs in, and JS has no owner record for A (or it is unavailable), so only the tag change reveals it. `clearEverything` runs, then `adopt` bumps the generation, so the +5/+30 s sweeps (guarded by `generation == clearedGeneration`) **never run**. An A push whose extension passed its last check (`NotificationService.swift:220`) just before the clear and posts after it leaves: A's enriched notification (name and picture) until the next `didBecomeActive` sweep (removed by tag); A's details badge until the page's next `/push/badge` apply; and A's `INSendMessageIntent` donation, which is **never deleted** | Run the delayed sweeps unconditionally (`RoraStaleNotifications.sweep()` only removes other-tag or ended items and only resets the badge when ended). For donations, set `interaction.groupIdentifier = push.attachmentTag` in the extension, and at +5/+30 s call `INInteraction.delete(with: previousTag)` instead of skipping (keep `deleteAll` only when still ended) |
| **D3** | **Low** (functional, no privacy impact; definite in one path, race-dependent in the other) | `App/RoraNotifications.swift:263-296` (static `active`, reset only at `:160` or by the page) | The native "open conversation" key outlives the page that set it. (a) **Definite:** the WebContent process dies while conversation T is open. Capacitor resets the bridge and reloads (`WebViewDelegationHandler.swift:164-168`) and no cleanup runs, so T stays suppressed until the new page's first protocol-2 registration re-announces (`notificationBridge.js:33-37, 144-150`). (b) **UNCLEAR, race:** session timeout with T open. A 440/401 gives `session_ended` (binding kept, nothing cleared: `pushReconciler.js:28, 80-81`), then `window.location.replace('/login')` (`Auth.jsx:129-137`). If the navigation commits before React flushes the Messages unmount, `null` is never sent, and while signed out nothing re-announces. Enrollment is retained (r5), so T's new messages arriving while the app is in front hit `willPresent` → `[]`: no banner, sound or list entry | Deterministic native fix: call `RoraForegroundPresentation.setActiveConversation(nil)` at the top of `notificationBindingStatus` (`RoraNotifications.swift:86`). It runs exactly on `session_ended` and on signed-out foregrounds, when no conversation can be on screen. Also clear it on `didEnterBackground` (the page re-announces on `visibilitychange`, `MessagesSection.jsx:1359-1363`) |
| **D4** | **Low** (cross-process races; functional, or donations left behind) | `App/RoraNotifications.swift:54`; `RoraShared/RoraNotificationStore.swift:149-155, 214-218, 234-245` | (a) The tag-change clear only runs when a credential is **stored**. After the extension has forgotten it (`.absent(revoked)`), an adopt overwrites `revoked` with `active` without the full clear, so the revoked binding's donations stay and its delivered items only go at the next sweep. (b) The extension's delete followed by `mark(.revoked)` is not atomic with the app's adopt (write the credential, then mark). The interleaving delete(A) → adopt(B) → mark(revoked) leaves `revoked` beside a fresh B; the next sweep or binding check (`:89-92, 340-343`) then wipes B (credential, notifications, badge) until the next registration, which is at least 60 s away with the cooldown (`pushReconciler.js:171`). (c) `forget` is keyed by tag only. A protocol downgrade then upgrade reissues a credential under the **same** tag (revision unchanged), so a late `credential_revoked` for the old one deletes the new one | In `setNotificationCredential`, treat `boundary()?.state == .revoked` like a tag change (clear before adopt). In `forget`, re-read after the delete and mark `revoked` only if no credential remains, and delete by tag plus a credential digest (for example `sha256(credential)` in `kSecAttrGeneric`) |
| **D5** | **Low** | `RoraNotificationService/NotificationService.swift:172, 245`; `NotificationPlan.swift:196-201` | The contract (§4) says "cap the read at 2 MB and 4 s". The extension buffers the whole avatar body (`session.data(for:)`) and only then rejects anything over 2 MB. The server streams the stored original with no resize. A large avatar on a fast link is read in full into the extension's small memory budget; at worst the extension is killed and iOS shows the original generic content (this account's own; no privacy impact) without name or picture. The details body is not capped either | Use `session.bytes(for:delegate:)` and stop at `avatarMaxBytes + 1`, or cancel when `expectedContentLength > avatarMaxBytes` |
| **D6** | **Low / Debug-only** | `ios/debug.xcconfig:1` → `App/Info.plist:24-25` → Capacitor (see §8) | All round 3 iPhone builds, including the clean candidates, are Debug. The WebView is inspectable and Capacitor `console.dir`s every plugin call with its options, including `setNotificationCredential`'s display bearer (`notificationBridge.js:60-68`). Anyone who attaches Safari Web Inspector to the paired phone sees it. Not in native logs; not in Release | Build candidate C in Release (`CAPACITOR_DEBUG` empty). Otherwise set `ios: { webContentsDebuggingEnabled: false, loggingBehavior: 'none' }` for candidate builds |
| D7 | Info | pbxproj `:369, 372, 424, 427`; `App.entitlements:3`; `NotificationService.swift:36` | The identity depends on command-line overrides. A plain Xcode build gives `com.rorasocial.trial(.NotificationService)`, keychain group `9W8CN9V8NR.com.rorasocial.trial.notifications` and `capacitor://localhost`. `aps-environment` is fixed at `development` and there is no tracked iOS archive/export path. The extension's log subsystem is fixed at `com.rorasocial.app` | Document the build invocation in-tree, or add a tracked xcconfig for the release identity. Confirm `aps-environment` at export |

**UNCLEAR items and what would settle them**
- **U1. Cold-tap native hand-off.** The notification-centre delegate is set during scene connection, after `didFinishLaunching`, and `connectionOptions.notificationResponse` is not consumed. Settled by the pending device test (cold tap on v2 and v1). If it fails, forward `connectionOptions.notificationResponse` to the push handler once plugins load, as `CAPSceneDelegateProxy` does for URLs.
- **U2. Bearer leak on redirect (part of D1).** This depends on CFNetwork's header carry-over, which source cannot settle. The fix is the same either way.
- **U3. Lock-screen avatar with previews hidden.** This is OS behaviour (round 3 §11), not a code defect, and needs an owner decision. One option: skip the avatar or `updating(from:)` when `showPreviewsSetting != .always`.

**Observations (not defects)**
- The `willPresent` wrapper is installed lazily, on the first `setActiveConversation`. That is fine for suppression, but any future presentation guard would need it installed in `capacitorDidLoad`.
- After `{credential:null}` (protocol 1), a later adopt under a different tag runs no native clear, because nothing is stored to compare against. If the next account is protocol 1, the earlier binding's delivered v2 items stay. JS's owner record covers this; the contract requires the clear only when a credential is stored.
- `serviceExtensionTimeWillExpire` and the generic path keep the payload's count, badge and sound only for a push still current for this binding. This matches contract §4.
