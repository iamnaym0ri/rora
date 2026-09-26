# Phase 5 push handoff — Opus

Begin from the **complete Phase 4 tip**, including this handoff, report and last legal-binding commit. The closing execution message records the full tip; the [Phase 4 report](../reports/mobile-construction-phase-04.md) identifies the implementation separately. Keep the existing bundled Capacitor architecture and one WebView session. Production push is still unimplemented and belongs to Phase 5; provider/device validation belongs to Phase 8. No permission, enrollment or provider action is requested now.

## Concrete integration points

| Responsibility | Existing implementation / Phase 5 boundary |
| --- | --- |
| Plugin and registration callbacks | `@capacitor/push-notifications` 8.1.2 already installed/synced. `platform/pushProof.js` demonstrates `registration`, `registrationError`, `pushNotificationReceived`, `register()` and `unregister()`. It is a transient test protocol, not the production installation model |
| iOS APNs forwarding | `ios/App/App/AppDelegate.swift` forwards device-token success/failure to Capacitor notifications. Empty entitlements deliberately contain no APNs claim; Phase 5 prepares needed templates, Phase 8 supplies actual signing/team/provider capabilities. Swift remains uncompiled here |
| Android registration | Existing plugin Gradle setup; actual FCM application/service config is absent. No fabricated token, Google services file or test success is committed |
| Permission ownership | Production flow must have one explicit user-action owner for `checkPermissions` / `requestPermissions`; no launch-time bundle. Reuse `devicePicker.openDeviceSettings` for fixed app settings where appropriate. Handle denial and settings return; don't copy the proof's UI into production |
| Account/session boundary | `platform/sessionBoundary.js`: `capture()`, `current(generation)`, `register(cleanup)` and `onReset(callback)`. `Auth.jsx` resets it on account changes; leaving an established native account reloads the bundled document. Use observer for a controller that survives resets, cleanup registration for one account-bound operation. Attach only after authoritative `/me`; ignore callbacks from an old generation. Same-account refresh preserves generation |
| Foreground/reconnect ownership | `NativePlatformBridge` is the **single** App `appStateChange` listener; refreshes user with `clearOnError:false`, coordinates realtime and signals `mediaLifecycle`. Extend its integration point rather than add a competing app/URL listener. Phase 6 owns wider lifecycle hardening |
| Token refresh | Production controller owns one registration-listener set and idempotent update/detach behavior. A new callback is a token replacement under the current installation/account, not evidence of a new user. Backend must invalidate prior account/session associations even when the device is offline during logout; proof removal alone is inadequate |
| Notification tap | Existing Bridge `pushNotificationActionPerformed` validates `notification.data.target` with `urlPolicy.parseInternalDestination`, refreshes account authority, then calls `dispatchProductDestination`. Preserve exact route/origin allowlists and existing account gates. Add production message-ID deduplication/replay contract here; don't install a second tap router |
| Cold/warm URL routing | Same Bridge owns `App.getLaunchUrl`, `appUrlOpen` and OAuth event. `linkDelivery` deduplicates OS links for three seconds in memory. This is **not** a durable push delivery/read receipt store. Arbitrary app links cannot redeem OAuth |
| Pending destination | `authNext`/`safeNavigation` preserve validated paths through login, signup and 2FA, including the iOS opaque local origin. `/p/:token` uses the Track A canonical browser fallback until the preview renderer is reconciled; no claim/join/accept mutation |
| Back/focus and transient UI | `useDismissLayer`, `useModalFocus`, one Bridge hardware-back owner. Picker/export dialogs already register here; avoid another overlay stack |

## Disabled trial behavior

Both `NativeTrialControls` and `startPushProof` require **`VITE_MOBILE_PUSH_PROOF=1`** before any permission/registration. The delivered build has it unset. Existing backend trial routes still require the isolated trial configuration, designated test account, real authenticated session and Redis. Their encrypted registration expires in ten minutes. Phase 4 did not call them, mint tokens, send push or enable the flag. Keep this protocol isolated or remove it deliberately when replacing it; never silently promote it to production.

## Contracts for Phase 5 to implement

Opus owns production installation registration, account attachment/detachment, token rotation, notification preferences, privacy-safe payloads, outbox/dispatch, retries, idempotency and expired/revoked event handling. Reuse existing notification/event vocabulary and logger/rate-limit/validation patterns. Coordinate shared auth, notification interface, routing and any data fields before integration; add stores to the shared data inventory. Device tokens stay server-private and out of logs, links and analytics.

Track A owns audience/founding/preview semantics. The September 21 packet names request-shipped, owner alerts and Verse activity as initial notification categories; these are input requirements, **not an already implemented event/delivery schema**. Inspect current Track A/main and its external `rora-audience` integration rather than inferring events from this branch's older source. The audience project remains separate; it neither writes the Rora DB nor receives member/device-token data. No Phase 4 push schema or outbox contract was invented on Opus's behalf.

Available checks and remaining prerequisite ordering are in the single [deferred register](deferred-evidence.md). Phase 7 owns final identifier/permission/SDK/privacy inventories. Phase 8 owns APNs/FCM consoles, signing, real devices and delivery/tap proof. Preserve the Apple readiness guard and unapplied token-storage migration; OAuth-only deactivation remains a separate account-lifecycle follow-up.
