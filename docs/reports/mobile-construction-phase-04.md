# Mobile construction Phase 4 — device integration

Date: September 23, 2026 (America/Los_Angeles). Executor: Astra. **Phase 4 construction is complete**, with source on both platforms, focused local/browser evidence, and Android debug/unsigned-release compilation. This is not production, store, signed-iOS or physical-device acceptance. The next construction owner is Opus for Phase 5.

## Provenance and scope

| Anchor | Verified value |
| --- | --- |
| Branch | `track-b/p4-device-integration` |
| Isolated worktree | `/home/iamnaym0ri/projects/rora-p4-device-integration` |
| Complete Phase 3 base | **`abf87409bb3cff4f04df43bce7c1f0f1b91eb3fe`** |
| Phase 3 main implementation | `e5b6d657fa4a3fb4f7e8ee24bee78a1fd460a96d` |
| Phase 3 closure | `f1d7359d96010ca8587c5ae88f633587bc1ee1a4`; subsequent report corrections `e7cfc9dffcca1009ad48e799757e38cc506dfa7b`, `4876adea218c388f54cd2d7282e69a34cd29671c`, then the base's final legal commit |
| Phase 2 complete tip | `dd5b1fda9614db9779ba6e6febb402c829242258` |
| Phase 4 authorization implementation | **`f2078bc03ada53a68a14c393a7b135530605a898`** |
| Phase 4 final implementation | **`2e00fb964b606de3883ba2935c97aa9fb23db355`** |
| Report-only commit identification | Exact subject: **`docs(mobile): record Phase 4 evidence and Phase 5 handoff`**. Resolve with `git log -1 --format=%H -- docs/reports/mobile-construction-phase-04.md`. This avoids a self-referential commit hash |
| Final complete branch tip | Recorded in the closing execution message after the report and final legal-binding commit; use that full tip for Phase 5, not the implementation SHA alone |
| Main / Track A | `878d9c4fbed96ee0adeb2e96eff0326adaa17fd0`, A2a/A2c merged; not merged into this branch |
| Common main/Track B ancestor | `f83748693d7decb0c9b7fdd2a02265e07e8b241f` |

The current Phase 4 authority was read from the original checkout's **uncommitted `docs/parking3.md`**, together with applicable AGENTS instructions and the parent coordination rules, before creating the worktree or installing dependencies. That dirty original file was not overwritten. Phase 1, Phase 2 plus separate closure, Phase 3 plus closure, phase4-handoff, phase3-surface-inventory, deferred register, mobile/staging READMEs and transport/media evidence were consumed. Closure addenda supersede earlier open items where they actually closed them.

Parent `docs/p2.md` is the September 21 Parallel Launch Packet, SHA-256 `82bc4851d0926205688a5895c5ea916431de470e3bfc853e3c40e99bf9778d2a`. Current `docs/p1.md` is **a different September 22 A3a audience brief**, SHA-256 `3dd462e6437b9f7556dd93a0329aee02276531a32e5b0d3312b474ebbdea7914`. The original September 20 packet was not recovered from checked root/repo/archive/history locations; prior reports retain its hash `d3d2fa8fc689e465be9b2b3a4f87f0d3c29cc401c61e22405c023a4d99e91bc9`. As authorized in the earlier user context, this pass relies on the prior phases' retained analysis for that missing original-only context and assigns reconciliation to its strategy owner. The replacement p1 and parent exeInstruct were contextual Track A documents, not mobile execution authority. The external audience project remains separate from Rora.

All original theme/parking/report edits and other worktrees were preserved. The original checkout remains on main with its existing dirty files. Shared coordination LOG and DATA_INVENTORY were appended locally, with reviewers explicitly pending. There was no broad merge, push, deployment, migration, provider activation, external message, account enrollment or publication.

## Implemented behavior

The [capability inventory](../mobile/phase4-capabilities.md) maps actual user actions, consumers, platform paths, web behavior and evidence. The [transport decision](../mobile/phase4-transport.md) records credentials, authorization, Range, memory limits, cleanup, dependencies, native declarations and privacy inventory. The [Phase 5 handoff](../mobile/phase5-handoff.md) identifies exact push/session/routing hooks.

- **Capture/select/upload:** `NativeFileInput` is used by 23 existing input consumer files across Main posts, messages/groups/profile, Verse generation/covers/resources, Reader, Showcase, Channel Hub and legacy editors. Native Take photo uses bounded orientation-corrected JPEG URI output; photo/document choice uses the WebView's OS picker and original File/FormData handlers. Web input behavior remains. Cancellation, denial/Settings, HEIC refusal and stale navigation/account results are handled. Main comments did not gain a new attachment feature. Main's previously advertised ten files and overly permissive types/sizes were aligned to its existing six-file, 8 MiB, closed MIME backend contract.
- **Private attachment export:** Main message save and raw protected message/resource links reach one authenticated download dialog. Exact API byte-route allowlist, response type/size/sniff checks and sanitized filenames prevent API/HTML/credential export. Native writes are bounded to 64 KiB chunks and 128 MiB per operation, stored in its own cache namespace, then shared only on explicit action. Web download fallback is bounded to 32 MiB. Cleanup runs on cancel/failure/navigation/account change/sheet close, with a ten-minute attempt deadline and next-launch crash purge. An exported destination copy is outside app control; UI reports download requested/sheet closed rather than claiming a completed save.
- **Private video:** every discovered uploaded-video leaf now uses ProtectedVideo; existing local composer previews remain direct, and LiveKit stays with its call controller. Native video uses credentialed CORS HTML media loading with cookies in the existing WebView jar. Engine-generated seeking reaches the unchanged private backend streamer; no whole-video blob/base64 workaround, new proxy, grant, public bucket or cookie copy. Teardown/account reset releases sources and decoders; interruption/foreground preserves position without unsolicited playback. A visible retry/error state replaces the unsupported placeholder for this implemented path.
- **Share and links:** existing ShareSheetModal invokes the installed Share plugin with a validated canonical product URL; exported files pass local URIs only. Cancellation is quiet, and sheet opening/closure is not a completed-share event. The sole NativePlatformBridge handles cold/warm URL delivery, bounded deduplication, product validation and existing account gates. `/p/:token` intentionally uses the canonical Track A **browser fallback** because its renderer is not on this Phase 3-derived branch; no forked preview UI or automatic claim/join/accept was added. The iOS/Android association templates include relevant routes but have no invented signing identity or active domain claim.
- **Native/configuration:** Camera 8.0.2 and Filesystem 8.1.3 added, both projects synced. Fixed-purpose RoraDevice Settings/capture cleanup implemented and registered in Java and Swift. FileProvider limited to shared cache/app-specific capture directory. iOS privacy manifest and explicit empty signing-entitlement template wired. Existing microphone permission is for inherited calls; no new broad storage/location/contact/background feature.
- **Auth/routing carryover discovered during integration:** fixed iOS `capacitor://localhost` opaque-origin continuation, retained native signup/2FA next destination, added the already-supported Apple start path to Swift's allowlist, and defaulted installed-client platform to actual Capacitor runtime when a build variable is absent. Server Apple availability/storage guard and dark theme repair remain. Trial push controls and permission/registration entry are default-disabled by an explicit flag.

## Opening security carryovers — closed

**A. Compatibility privacy/authorization ordering: demonstrated defect, fixed.** Phase 3's middleware loaded persisted recipe metadata before downstream authentication/access and could return 409 before the established denial. The entry gate now creates an AsyncLocalStorage capability scope only, with no Verse read or verdict. Reader/Showcase runtime authority, Channel Hub write authority/profile actor checks, Design Studio and Config Core perform the compatibility assertion after their existing actor/target/access checks and before storage/moderation/mutation. Persisted-identity lookup failures after authorization do not silently allow writes. The 409 response shape, installed entry verdict, absent versus explicit-empty capabilities and undeclared web/older clients are preserved. Capabilities grant nothing.

Profile upload/discard previously queried Channel Hub identity before establishing actor membership; the existing profile-save actor check was factored and reused before those identity reads. No policy, SQL/RLS, immutable recipe identity or service signature was redesigned. Handler error adapters preserve the compatibility refusal instead of rewriting it into generic failure.

Concrete proof uses the actual injected Channel Hub authority: non-member, private-room, channel-policy and missing-target denials occur without reading recipe metadata; authorized supported writes pass; explicitly unsupported writes stop before the fixture mutation. Async scopes remain isolated. The middleware's anonymous case returns the ordinary authentication result without doing its own lookup. This is source/local fixture evidence, not live HTTP/Postgres replay.

**B. Legacy chat: prior report was inaccurate; bypass fixed.** `chatBlock.jsx` and `AestheticPhoneMessages.jsx` call `/verses/chat/send` with room/channel selfVerse targets; it is not exclusively predefined chat. `verseService.sendChatMessage` now asserts compatibility for non-predefined persisted recipe payloads **after** its existing target/room/channel/membership/contact checks and **before** routing tracker/storage/moderation/send effects. Tests exercise the actual handler with injected dependencies: outsider remains 403 without recipe metadata, authorized incompatible selfVerse yields 409/no send or moderation, compatible selfVerse sends and legitimate predefined chat remains supported. Reliable Channel Hub send and attachment error boundaries preserve the same verdict.

## Verification and evidence limits

Logs, consumer inventory, artifact hashes, changed paths and provenance are in [mobile-construction-phase-04-evidence](mobile-construction-phase-04-evidence/). Root/backend/frontend dependencies were installed independently with committed lockfiles. Host Node is 24.14.1; backend's declared supported line is 22 (engine warning retained). No production `.env`/private dataset was used for these fixtures.

| Command / check | Result and scope |
| --- | --- |
| Backend `node --test tests/installedClient.test.mjs tests/recipeCompatibilityGate.test.mjs tests/appleReadiness.test.mjs` | **19 passed**, no skips; capability semantics, authority order, Apple readiness |
| Backend `npx vitest run tests/channelHubAuthorityHandlers.test.mjs` | **20 passed**, including real legacy handler fixture |
| Backend `node tests/channelHubSecurityAuthorityContract.mjs` | **14/14 passed** |
| Backend `node tests/channelHubReliableSendHandler.contract.mjs` | **5 passed** |
| Backend `node tests/channelHubProfileSave.mjs` | **26 passed** |
| Backend `node tests/mediaGateway.contract.mjs` | **57/57 passed** |
| Backend `npm run check:syntax` | Passed |
| Frontend `npm run test:mobile` | **29 passed**, no skips; transfer refusal/cleanup, bounds, links, session/lifecycle and Main upload limits |
| Frontend `npm run test:account-state` | **33 passed**, no skips |
| ESLint on all 54 changed/new frontend source/test files | **0 errors, 23 existing warnings** in touched legacy components; no new-source lint errors. Repo-wide inherited findings were not presented as repaired |
| `node tests/helpers/phase4-browser-proof.mjs` | **11 passed** with actual ProtectedVideo and Main MediaGridPicker, real Chromium/HTTPS and production storageObjectStream; synthetic storage/access cookie |
| Frontend `npm run build` | Passed ordinary web build, legal integrity and private-plane guards: **66 text assets, 0 forbidden findings** |
| `VITE_BACKEND_URL=https://api.rora-trial.test:8443 VITE_MOBILE_SITE_ORIGIN=https://rora-trial.test:8443 npm run build:mobile` | Passed actual trial-configured bundled target, legal integrity/private-plane guards: **65 text assets, 0 forbidden findings**; not placeholder preparation mode |
| Both build prechecks | Existing Command Panel isolation, **18/18 contract** and **9526/9526 freeze** passed |
| `npx cap sync` | Android/iOS/web passed, six installed plugins; explicitly not iOS compilation |
| Existing JDK 21 + API 36: `RORA_TRIAL_LINK_HOST=rora-trial.test ./gradlew assembleDebug assembleRelease --no-daemon` | **BUILD SUCCESSFUL**; final incremental build 32 seconds / 635 tasks. Debug APK 24,181,393 bytes; unsigned release APK 20,732,429 bytes. SHA-256 recorded in native-build.json; binaries remain local build artifacts |
| iOS config checks | Info.plist, App.entitlements, PrivacyInfo.xcprivacy parsed; Xcode project parsed with installed xcode parser; plugin declarations/registration/JS callers inspected. **Swift not compiled** |
| `git diff --check` | Passed |

The browser fixture paces upstream bytes, so a seek must issue a **new positive-offset Range request** for unbuffered video. It verifies real decoding, credentialed cross-site CORS with an HttpOnly synthetic cookie, exact 206 bytes/Content-Range, 416 total, and refusal before upstream read after synthetic revocation. It also proves interruption/account source release, actual Main file delivery, late account-change result discard and default Android installed-client declaration. The generated WebM is 2,521,911 bytes; five upstream range requests were recorded. The fixture is not a fake native playback success: it is explicitly **Chromium**, not WKWebView/Android WebView, and its authority/storage are synthetic rather than the live Supabase policy.

Docker inspection confirmed API source/dependencies/shared/docs and gateway site/config/association mounts still point to **`rora-p2-auth-networking`**. They were not rebound; Phase 4 does not count their responses as its evidence. The isolated media runtime remains closed for missing operational purge/cleanup dependencies, without bypasses or fake provider credentials. No new live media/database proof was claimed.

Warnings/limits retained: frontend three moderate CLI/xcode/uuid advisories, build large-chunk warning, host/backend Node engine mismatch and existing component lint warnings. Backend fixture warnings/errors are deliberate refusal/unavailable test cases, including in-memory rate-limit fallback with no fixture Redis. Historical Redis skips, theme parity divergence and prior screenshots are not new passes. No fresh visual-polish suite, physical-device matrix, remote purge, OAuth provider, APNs/FCM, signed archive, association activation or store check was claimed. A first Android rerun had an incorrect log-output relative path and did not start Gradle; corrected command above succeeded. Source/configuration checks are not substitutes for those deferred proofs.

## Changed paths and release bookkeeping

Implementation is split into two reviewable commits: 18 backend authority/test files and 81 frontend/native/test files. [implementation-paths.txt](mobile-construction-phase-04-evidence/implementation-paths.txt) lists every path. Major shared modules are `recipeCompatibilityGate`, existing recipe/runtime authority services, `NativeFileInput`, `devicePicker`, `attachmentTransfer`, `nativeFiles`, `NativeTransferHost`, `mediaLifecycle`, `ProtectedVideo`, `NativePlatformBridge`, `linkDelivery`, authNext/safeNavigation and the existing picker/video leaves. The [consumer list](mobile-construction-phase-04-evidence/consumers.json) names all 23 picker and 23 video consumer files and the remaining LiveKit raw video owners.

Documentation adds capability/transport/Phase 5 handoff files, refreshes both READMEs and **consolidates** the single deferred register. The last legal commit re-records only nine changed sourceBindings in `shared/legal/release.json`; legal documents/catalogs/selection/release prerequisites and `activationAllowed:false` remain unchanged. Builds used those updated fingerprints. No new migration or change to retention/deletion policy was introduced. Parent coordination files are outside this Git repository, were appended locally, and their review status remains pending.

Fixed items are listed above. Partially validated items are native camera/files/exports/share, engine playback and links: software is implemented, browser/Android compilation evidence exists, physical behavior remains unverified. Deferred future software is production push (Phase 5), broader lifecycle/recovery (Phase 6), release inventories (Phase 7), OAuth-only deactivation (separate owner) and bounded Track A renderer reconciliation. External prerequisites and exact Phase 8 steps/outcomes are exclusively consolidated in [deferred-evidence.md](../mobile/deferred-evidence.md).

## Shared-zone touches

Seven Phase 4 paths intersect Track A changes since the common ancestor: `backend-logic/verseArch/recipes/readerRuntimeService.js`, `verseController.js`, `verseService.js`; frontend `SwitchboardComposerFrame.jsx`, `ReaderParts.jsx`, `VerseGenerateFlow.jsx`; and `shared/legal/release.json`. Preserve Track A publication hooks/outreach/founding routes and default-off preview suppression while applying post-authority compatibility and input wrappers. No audience ranking, founding/preview entitlement or creation rule was altered.

The cumulative Track B overlap additionally includes mainController, server/auth-origin plumbing, sharedModels, friend activity services, main.jsx, Reader/Showcase roots/layouts, VerseOrbitCard, VersePreviewPage and main.css. Exact cumulative paths are in provenance.json. `mainController.js` was reviewed but **not edited in Phase 4**. The original theme work remains in its original checkout. Auth continuation, canonical routing, shared media UI/native configuration and the legal binding changes are recorded in the parent LOG. Reviewers remain **pending**, not implicitly approved by passing tests.

## Owner actions

1. **Opus, Phase 5:** start from the complete final Phase 4 tip and consume phase5-handoff.md. Own production push/event/delivery/token/preferences contracts; use the existing account boundary and sole routing/lifecycle owner. Keep the transient trial flag disabled.
2. **Track A and shared-file owners:** review/reconcile the listed overlaps before integration. Preserve read-only `/p/:token`; current canonical browser fallback is intentional until the existing Track A renderer is integrated. Re-record legal hashes after any reconciliation, with genuine shared sign-off. Recover original-only September 20 context if available.
3. **Astra, Phase 6:** broader lifecycle/reconnection/durable-draft and performance implementation, preserving Phase 4 immediate resource cleanup. **Opus, Phase 7:** final identity/build/SDK/data/permission/privacy/store preparation based on this actual implementation, not plugin names alone.
4. **Account-lifecycle/auth owners:** retain OAuth-only deactivation as open; reviewed Apple storage migration precedes server readiness/provider activation. No action was performed against production in this phase.
5. **Phase 8 release/domain/provider/account holders and Astra:** consolidate enrollment, Mac/signing, real devices, reachable environment, association/provider activation and test–fix–retest work using the single deferred register. Hardware acquisition, credentials and publication are not requested to close Phase 4.
