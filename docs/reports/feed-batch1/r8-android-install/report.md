# Android R8 installation and focused Feed observation

**Installation and preflight PASS. Feed observation is partial: AND-R8-FRIENDS-01 remains open.** Exact R8/pr-19 was installed in place at **2026-10-13T22:28:25.3342271Z**. Account30, session, all **six current draft records**, zero pending actions and first-install time are preserved. Android is parked on Home after cleanup. No owner acceptance or matching iPhone R8 installation is inferred.

## Exact installed source and artifact

| Identity | Value |
| --- | --- |
| R / revision | `aa0044689e4a893eb059b29e0f032c54745fc98a` / 8 |
| Complete reviewed C | `3e4fb601cef7b55cd6be137a24e5f5ecf870a325` |
| Combined root | `7b367c786bc1dfebbc9289c4444243caf75bc741` |
| Frontend, exact C | `0dd4646e7d51d75fcaa22e845b24425600a2c92c` |
| Matching client review | `9b576644ab5ae1b9bd3cae6be4ca93b5f31c0145` |
| API S / rollout | `ad5159af8b7157ff8a38319a364ca6b833403191` / `fe533e38-79d6-45c8-8d87-c2d6662582e5` |
| Source checkout | `C:/rw/feedr8`, complete 13,331 tracked paths, exact clean R through build/install |
| Build / APK | pr-19; `C:/rw/c7-artifacts/pr-19/app-debug.apk`, 25,070,270 bytes |
| APK SHA-256 | `b8e550441f2af133052e5c03186a71975b84b1021cef1bd2026d20c8c864edb0` |
| Signer SHA-256 | `2883ac8742823ca3e64e997597c4c6de5fca8b08052b011807841744a28b1556` |
| Packaged web manifest / files | `610473fd8ea849ea5b178648dd13cb2c9433adb635e5e7989718821b2e74888a` / 159 |
| Running entry | `/assets/index-C_s0Hiyp.js`, SHA-256 `caf80a785265e6d56a90cb18e38b70fb9ad5118b77d8640616ef1a44d6eaec27` |

Initial assembly/rollout publication `3ff1abcfd606ea00a68d06f1a5bf60c52cfdc6cc` was reconciled. The immediate boundary used newer operative publication `7f29367553bde05fee566585a4d876a4dcc5723f`, which records the Verse ownership clarification and continues exact-R8 authority with no hold. Historical R7 controls embedded in R were not used as current authority. No server rollout was performed by Android.

The established build-only helper verified exact SourceRoot/ExpectedSha, inherited unchanged local Firebase configuration from R7 by hash, ran the required mobile bundle/prebuild/exposure gate, Capacitor sync and Gradle debug build. The separate install helper verified the existing signer, used `adb install -r`, then pulled the installed APK and matched all bytes. Debug package identity/version remains `com.rorasocial.app`, 1.0.0/code2; pr-19/source/digests distinguish this artifact. Distribution signing/store release is not certified.

## Fresh boundary and preservation

The owner had used the account since R7: the fresh journal contained **six drafts**, not the historical three. We inspected the current account/session, completed read-only IndexedDB transactions, working journal and all draft key/value hashes. A parked native file inspection independently selected manifest-current LevelDB files and highest records including tombstones; repeated file reads matched. Temporary private copies were removed. The same six records/raw journal and zero actions match after installation and after the brief Feed work. No draft was cleared, fabricated, edited or resent.

The first paused-WebView `IndexedDB.requestDatabaseNames` timed out, and installation stopped before mutation. That failure remains in `immediate-before-install.json`. Fresh foreground acknowledged IDB reads plus an immediate matching parked disk inspection supplied the replacement boundary. The first reconciliation assertion also rejected expected OPTIONS/native push registration; it was corrected to admit those ordinary lifecycle requests. Neither failed check was converted to a zero-action result. The successful gate and exact current control are in `installation-boundary.json` and `boundary-*.json`.

The old R7 document's resource timing included an earlier message-send entry from ordinary owner activity; no send occurred during our attached inspection. Post-install/final fresh-document checks observed no message-send or recovery action request. `/me` returned 200/account30, session fingerprint and original first-install time match. No runtime exception, active editor/attachment, persistent instrumentation or remaining forward was found. Settings match before/after. All raw credentials and draft text remain outside published evidence.

## Physical Feed observations

Observed on Samsung A16/Android16 WebView using actual ADB taps/swipes/Back and the native keyboard, with bounded CDP reads of rendered state. These are platform-controller observations, not owner visual acceptance or screen-reader certification.

| Surface | Disposition |
| --- | --- |
| Search | Open/focus/background isolation and upward handle dismissal passed with keyboard present. The read-only `account` query returned no rows; no search was submitted/selected and no recent-history mutation was requested. Long-list scrolling remains unverified on this live fixture. |
| Friends | Returned open/connected with measurable viewport and correct live focus/isolation; downward handle dismisses. **Scroll restoration failed** as detailed below. Only two real friends were available, so five-row/full-list acceptance is not inferred. |
| Inbox | Six filters rendered; focus/background isolation, selection then cancellation, refresh completion and upward handle dismissal passed. No item, bulk-read or delete mutation was invoked. Very brief pending animation timing and enlarged text are not certified by this bounded sample. |
| Generic comments sheet | Opened from an existing Feed tile; sheet height416/available832. With native keyboard cover358, sheet height237 = half of remaining474; input bottom426 stays above keyboard top474. Downward handle dismissal and focus/inert/scroll-lock cleanup passed. No text entered/submitted. |
| Reader/nested preview | No Reader preview trigger in the currently loaded joined Feed. Native Reader and nested preview/comment/share checks were not run; prior exact-source isolated reviews carry without becoming device proof. |
| Final preservation/cleanup | All six original drafts and zero actions retained; no application hooks/fetch/IDB override; no inert nodes or leaked body/html scroll locks; settings unchanged; temporary forwards removed; phone parked on Home. |

`feed-journey.json` preserves the failing Friends run. `feed-remaining-final.json` records the unaffected checks. Two preliminary remaining-check attempts selected hidden desktop duplicates of Inbox controls; visibility-scoped selectors corrected the local harness. Their initial JSON/source are retained. This is separate from the independently captured product failure below. Ordinary profile lookup (`POST pullUser`), realtime subscriptions and presence heartbeat during navigation are not comment/message/notification test sends; the remaining run made no mutation request.

## AND-R8-FRIENDS-01 — open fractional scroll restoration defect

The real list accepted/saved **10.311111450195312px** before profile navigation. Android Back returned a connected list with `clientHeight=208`, `scrollHeight=218`, `scrollTop=0`. Read-only inspection of the live Feed snapshot confirms the saved10.311111450195312, two friends and current session ownership. Focus remained in the live Friends sheet, and Feed stayed inert. Evidence: `friends-native-mismatch.json`.

R8 `friendsScrollRestore.js` rejects `scrollHeight - clientHeight < target` before attempting assignment. Here integer layout dimensions produce range10, smaller than the valid fractional target by0.311111px. Thus restoration remains pending and zero persists despite a valid, measurable current node. The adjacent `friends-fractional-regression.mjs` reproduces that rejection against **exact R8** and intentionally fails the desired restoration assertion; its output is retained. No test-only delay or reset acceptance was added.

**Not fixed in R8.** Android retains shared implementation ownership. A successor should tolerate layout rounding when testing available range and still verify the resulting scroll position, while preserving truly-too-short/zero-layout pending targets, live-node ownership, cancellation and no later user-scroll overwrite. Route this exact finding through the coordinator for the next focused correction/review; no unreviewed replacement was built or installed. The earlier independent IR-FB1-04 detached-host correction remains present; this is a separate physical fractional-range case. The earlier ambiguous iMac session-reset/zero-height observation also remains explicit and was not forced on the live account.

## Verse ownership and handoff

`../verse-activity-follow-up.md` records the owner rule and follow-up defaults. Verse-owned comments remain originating-Verse activity, including Main entry. Absence of generic Main inbox events is expected. Native delivery and same-event Overview aggregation, authorization/preferences and missing native integrations remain unverified. The existing generic/Aesthetic Main emitter mismatch and pagination/reply-continuation gaps remain deferred to the Verse phase. No R8 response shape, page size, retry identity or notification code was changed.

Android installation/preflight is complete and available for the natural owner recheck with the known Friends issue disclosed. The current iPhone publication checked once was `ea08013f0c52ad533d3bb77083b4f865474fd8b2`, still the R7 receipt; its exact-R8 receipt is **pending iMac**, not inferred. Coordinator should reconcile that independent result before announcing both phones handed back. No renewed readiness approval or owner test checklist is requested.

Exact receipts are published on `android/phase8b-device-testing`; the Android shared-client report/ledger also records this installation. Canonical platform receipt: `docs/mobile/product-readiness/c7-2026-10-08/android-install.json`, archived R7: `history/android-install-revision-7.json`. Detailed local evidence/report: `C:/rw/feed1/docs/reports/feed-batch1/r8-android-install/`. Build source remains exact R, independent of later documentation commits.

No phone data clear/uninstall, live social fixture, notification test, account switch, fault injection, collector, production environment change, migration or deploy occurred. Photo312, Video323/event1928 and closed recovery proof were preserved; operations0947aa67/20dcb1ce were not replayed. Website W/Aesthetic and disabled automatic deployments remain unchanged. Broader accessibility, missing fixtures and store obligations remain open.
