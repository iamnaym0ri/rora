# C7 R4 — device installation reconciliation

**Both R4 installations and preflights independently reconcile. No identity, candidate-control, signing or preservation mismatch was found.** Android is pr-14/R4, replacing pr-13/R3; iPhone is R4, installed directly over R2. Installation evidence does not certify corrected physical behavior. The coordinator's limited no-send window can continue with owner attention serialized Android first, then iPhone.

Reconciled at 2026-10-10T23:18:06.394179Z. Batch: `RORA-C7-20261008`. This is a documentation publication; the source to identify on both phones remains R below, never this report's publication commit.

| Identity | Verified value |
| --- | --- |
| Candidate revision | 4 |
| Combined R | `f68cfcbfa0cc1cd392928c4f02184bbca8de5451` |
| Client C | `41d97a3a574d97d79fa651478e250cd389ee4be3` |
| Combined frontend tree | `6336fb88af7e7dfd6b99d4bfd94aca8ae9a3051f` |
| Combined root tree | `62fbfeed7dca34eb1b90fd0923f07b6536627c3a` |
| Client frontend tree | `a46d44f2daf7c99c948f6645252a048da7a6ea47` |
| Ready receipt SHA-256, unchanged | `412914f16fa657e3b4bf2e230fb42bc4c1cc86ce6fde133f2f9a5f94181adae2` |
| Server publication checked | `23b1eb1c96445baf8e621c021c37149d1cc95c83` |

**Verification performed.** Fetched both exact platform publications and current branch references using the existing authorized GitHub connection. The current device branch heads equalled their reported publications. Current server candidate control matched the authorized, non-superseded R4 installation control captured by both phones. Independently checked full R/C/revision/root/frontend identities, artifact/install records, before/after preservation and preflight evidence. All **30 Android and 29 iOS published manifest entries** match SHA-256 and, where specified, byte counts. All 66 fetched files, including receipts/manifests/reports/control, match their Git blob identities. Twenty-five reconciliation assertions passed; zero mismatches. This verifies published evidence, with no server access to either phone or fresh binary extraction. No source/browser validation, build or provider diagnosis was repeated.

Git SSH fetch encountered the missing saved agent socket; the existing GitHub connection supplied the records. This access fallback is not a device mismatch and did not require owner authentication or any credential change.

**Android — installation and preflight PASS.** Publication [2695e3fab2c25597280ddf4800a776d8ce4398d2](https://github.com/iamnaym0ri/rora/commit/2695e3fab2c25597280ddf4800a776d8ce4398d2), branch `android/phase8b-device-testing`.

| Android evidence | Reconciled value |
| --- | --- |
| Installed | pr-14, 2026-10-10T22:44:17.7257503Z |
| Preflight verification | 2026-10-10T22:47:21.416Z, PASS |
| APK SHA-256 | `174878807df74f495d36c5c7982cedd112921b2ec91b7b04e4402fd6fb206000` |
| APK bytes | 25,054,862 |
| Existing signer SHA-256 | `2883ac8742823ca3e64e997597c4c6de5fca8b08052b011807841744a28b1556` |
| Packaged/synced web assets | 159 files; both manifest digests `157ec600857d139fc3302b629918ab28bfbab29ab24106547f7f8cb73c342a46` |
| Loaded entry | `/assets/index-Cta_PeuW.js`, SHA-256 `cb335ccf4cf4c070e83d8d4a718184dfcb50c850ba6f5f2a84844361a4530fcc` |
| Preserved state | Account30, session fingerprint, original first-install time, two draft rows and their values, strict journal; zero pending actions |

The build/install/preflight artifacts agree. The previous APK matches the archived pr-13 receipt; the signer is unchanged. Android reports `adb install -r`, then pulling the installed APK and matching its hash to the built artifact. Its loaded entry also matches the packaged/synced assets. The server reconciled this published proof; it did not independently pull or rehash the phone's APK. The build record's `installed:false` describes the earlier build-only stage; the subsequent install record is successful.

Before/after durable journal data, draft metadata and session fingerprints match. `/me` returned account30, the shell and strict journal hydrated, and no runtime exception or message-send/operation request was observed in the bounded preflight. Ordinary lifecycle/API traffic, including POSTs, is present in the evidence; this is not a zero-network-write or complete server-audit claim. Initial background IndexedDB probing timed out while the WebView was suspended. The retained continuity check is not a fresh background durability acknowledgement; later foreground and immediate-preinstall read-only IDB checks succeeded. Pending-action migration was not exercised because no actions existed. No force-stop/power-loss proof is inferred. Settings/permissions were preserved, temporary forwarding was closed, and Android reported Home at publication.

**iPhone — installation and preflight PASS.** Publication [8934e5f18f21e0f95bcf5f675ee364abad93b6e6](https://github.com/iamnaym0ri/rora/commit/8934e5f18f21e0f95bcf5f675ee364abad93b6e6), branch `ios/phase-8b-device-testing`.

| iPhone evidence | Reconciled value |
| --- | --- |
| Upgrade | R2 directly to R4, successful in-place devicectl install; no R3 installation |
| First observed R4 launch | 2026-10-10T22:47:39.999Z |
| Installed web verification | 2026-10-10T22:47:55.933Z |
| Signed Debug app zip SHA-256 | `028b3d4591656b833dd332168b8c83d31d57efc19aab5edfc7a41427a7d50940` |
| Zip bytes | 16,501,236 |
| Debug executable SHA-256 | `5f3e9699faf8f94013b7d8eff9c8cebba4172d6eea372a348757638cbb8e5621` |
| App/NSE existing certificate SHA-256 | `f71de1dfe647d06427af07b9539859dfbfe73f1a5f98ba142ff9f476ff37edc4` |
| Debug/Release/installed web assets | 159 files; manifest `896ee8cee8dd54ae891840d8f33d28b08f9cbffe77648ae04093a9c87b0c3d5b`, zero mismatches |
| Loaded entry | `/assets/index-C6mPYwK-.js` |
| Preserved state | Account28, session, signing/full entitlements, two empty drafts and journal; zero pending actions |

The signed Debug package, successful install record and device inventory agree. All 159 public web files were hashed through the actual installed WebView and match that platform's own Debug and Release assets. **Native executable bytes were not extracted from the iPhone.** Native identity rests on the verified signed artifact, successful devicectl install and inventory; the app bundle installation path is not a private-data-container identity proof. The server did not independently rehash the app zip or native device bytes.

The development-signed Release archive exists, with the same web assets and native configuration. App and notification extension signatures, certificates and complete entitlements match the archived R2 artifact; APNs stays `development`. This is not distribution signing or distribution acceptance. Six generated Capacitor SPM dependency paths resolved to the same packages, as reported by the published path-equivalence record; no client correction or native configuration change was introduced.

Before first R4 launch, recovery/binding/tap/installation/notification-owner values were unchanged and the retained IDB record matched the journal. First-launch hydration and `/me` account28 succeeded; no storage gate/error or pending action appeared. Private backup contents and credentials were not published. The two existing drafts were empty, so nonempty draft/action migration was not exercised. Startup hydration is not abrupt-stop or power-loss certification. The first-launch ResourceTiming snapshot showed no send/action resources; it is bounded browser evidence, not a complete network/server audit or a zero-write claim. Instrumentation cleanup was recorded at 22:48:13.957Z.

**Platform assets remain distinct.** Android and iOS share the verified R/C/source trees. Their build modes/toolchains, signing and packaged assets are platform specific. Each installed platform is compared with its own artifact; cross-platform APK, zip, native-binary or web-bundle hash equality is neither expected nor required.

**Current coordinator window and remaining gates.** Both devices satisfy the installation/preflight gate. No physical case is marked passed by this reconciliation. The coordinator has opened only inbox enlargement/accessibility and Android ordinary edit entry/Cancel, with owner attention Android first, then iPhone. No save/send, shared-fixture mutation, notification measurement or server collector is cued. Device leads publish the actual outcomes and restore temporary settings at safe boundaries.

- Inbox physical proof remains pending: actual normal/enlarged filters, header/list access, representative footer/action reachability and nested-control versus row activation. Source-fixed findings `ANDROID-INBOX-LARGE-TEXT`, `INBOX-ROW-FOOTER-LARGE-TEXT-STRESS` and `INBOX-ROW-NESTED-KEYBOARD-ACTIVATION` are not yet physically closed. Desktop WebKit enlargement/keyboard adaptations and excluded touch-drag checks retain their limitations.
- Android edit/Cancel must retain scope across Main DM, Look Into in MessagesSection, and LookIntoNativeConversation, including keyboard/tighter-scroller transitions and cleanup. Android-only keyboard handling does not itself require repeating physical iPhone keyboard acceptance.
- Shared scrolling/re-entry, late growth, Back/Verse restoration, immediate Jump/later stability, pagination and edit exclusion remain affected physical gates. Actual OS reduced-motion behavior is separate from prior WebView overrides. These broader cases are not automatically authorized by this limited window.
- Independently unresolved or unrun accessibility, actual export destination/opening, camera/picker, iPhone offline/recovery and other Main/media cases remain attached to their original scope. Android's prior TalkBack device-versus-app finding remains unresolved until new scoped evidence disposes of it. State-changing invitation/read/dismiss, recovery fixtures, privileged reviewer/session and A9 cases still require their named owner inputs and coordination; fixture preparation does not complete them.
- Main/production release stays held. A later website-only release requires coordinator authorization outside device measurements plus final currency checks. Existing compatible API/dispatcher/worker deployments retain their actual identities; different commit labels do not require redeployment. No new R4 `server-live.json` is implied.

**History and production preserved.** `server-candidate.json` and R1 `server-live.json` are unchanged. New exact R4 receipt archives and pre-reconciliation copies of device state/control/handoff preserve all prior R2/R3 records. Current device state, candidate control, coordinator handoff and the owner cue now agree that both phones are R4 and physical results remain pending. Installation authorization is completed; no repeat build or installation is requested.

Production/main remain R1 `b4642c052118e47f296f9373b494e0deb673d1ae` according to carried release evidence; no provider read was repeated. Retained API deployment `68126557-d466-4e12-8f82-690704dead69`, dispatcher `4298cb76-8597-4866-b04a-c53ff9ffded6`, media worker `c5a9faa0-9c95-45aa-b745-e8fbeb3be624`, and website/rollback `dpl_J1NMujiNcZ6wvVkqE9yJKMymy3L6` remain the recorded targets. Automatic deployments stay disabled; no main advancement, deployment, migration or configuration change was made. Fable remains excluded; audience-daily stays a separate operational item.

Photo312/operation7cd04a94/event1917 and video323/operationef83ce92/event1928 remain closed without replay. Photo312 does not independently certify banner/sound/vibration. Historical receipt/cardinality/cancellation correlations, A1/iPhone A7, isolated A4 and R1 release/smoke evidence carry within their accepted scope. No collector, independent send, fixture mutation or moderation action was started here.

Records: [current device state](../mobile/product-readiness/c7-2026-10-08/server-device-state.json), [candidate control](../mobile/product-readiness/c7-2026-10-08/server-candidate-control.json), [coordinator handoff](../mobile/product-readiness/c7-2026-10-08/coordinator-device-handoff.json), [reconciliation checks](codex-c7-server-r4-install-reconciliation-2026-10-10-evidence/reconciliation.json), and [all fetched evidence hashes and pinned URLs](codex-c7-server-r4-install-reconciliation-2026-10-10-evidence/published-evidence-verification.json).
