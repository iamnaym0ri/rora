# Codex C7 iOS Main/media closure — orientation and preparation

Batch: `RORA-C7-20261008`. Recipient: owner, for the central coordinator. Observations: 2026-10-08 21:03–21:15 UTC.
Checkpoint: **IOS_C7_ORIENTED_USB_VERIFIED_AWAITING_CANDIDATE**. Main/media acceptance remains partial.

## Outcome and task list

- [x] Read C7 authority, iPhone packet, AGENTS, named memory notes, prior iOS/Android reports, server media contracts/coverage/release package and notification/inbox contracts.
- [x] Inspect worktrees/refs before changes; fetch origin; preserve all other worktrees and the pre-C6 backup ref.
- [x] Reconnect USB, launch existing Rora and verify live Web Inspector access and sanitized account/recovery state.
- [x] Check preserved T2 artifacts/signatures/entitlements, current website asset and API health.
- [x] Run local account/mobile/Swift/legal/re-pick regression baseline.
- [x] Correct stale iOS status and refresh the existing physical-window runbook for C7; prepare A9/Verse dependencies.
- [ ] Consume current server candidate R and verify all four shared-fix intents, notably the overlapping F-MW1/F-I2 recovery effect.
- [ ] Build exact R, archive with existing development identity, install in place and publish `C7_IOS_INSTALLED`.
- [ ] After matching live/install receipts and owner cues, execute affected recovery/label regressions and W-I/W-S/W-M.

No runtime code was changed, rebuilt or installed in this orientation. Current local tests exercise T2 source, not the unpublished combined C7 client. No readiness milestone for Main, Verses, beta or stores is claimed.

## Verified baseline

| Surface | Evidence at arrival |
|---|---|
| iOS worktree | `/Users/josh/Projects/rora-ios-p8b`, clean before this work; `ios/phase-8b-device-testing` at `26100b227f8b1ced25993823843e98f6eefca54c` |
| Frontend tree | `1e38222af677f5871fb73da2047156beb622d221` |
| T2 source | `f52d048fb80a85535b8b6c3ec9c835a4e1bc8aff`; C6 `301af7af1c93cc6fc9a152dbb9da6d00ee80245c` plus F-I1 `8ad79de30ff0fc5acd12b31798cf8462e72c435c` and F-I2 `36ccf3dad07e7d80cb36e7433255cd744fad42c1` |
| Android published | `14a5946512be98a7df7b8e62d61a9cf455e03b2b`; still C6 runtime; unpublished fixes described by handoff cannot be inspected on this Mac |
| Server implementation | `f68e6dfbbf9ff5a7b57f21c2c87408ed4601a87a` |
| Production/main | `ae7211531cbbd0205b60b13a9c6245eec07c8f5f`; curl health returned `ok` and that SHA |
| Website, both hosts | HTTP 200; `/assets/index-Bal0YWJy.js` |
| C7 control branch | `server/c7-main-media-closure` absent in fetched refs and direct `ls-remote` |
| Toolchain | Xcode 26.3 (17C529); existing Node v22.23.3 path and pymobiledevice3/wi.py reused |
| Guards | All three Vercel files retain `git.deploymentEnabled:false` |

Python urllib's health request returned HTTP403; curl succeeded. Record the client-specific observation without diagnosing a server outage. No production configuration was inspected or changed; Railway autodeploy state is carried from the handoff, not independently audited here.

`/Users/josh/Projects/rora` has unrelated untracked reports/worktree material. The repick worktree and its dependency symlinks were preserved. Backup ref `backup/ios-p8b-pre-c6-2026-10-07` still points to `92f0ad9d39137068c500a383f5382459610dfead`.

## Device and autonomous control

Initial USB enumeration was empty. After the owner connected the cable, usbmux detected iPhone11 (`iPhone12,1`), iOS27.0 (`24A437`) over USB. CoreDevice pairing and process enumeration worked. Rora was brought forward using devicectl; live Web Inspector evaluations completed successfully.

- Bundle: `com.rorasocial.app`, 1.0.0(1), container `42E164D3-6104-4B61-A65E-A2D599956BFC` — unchanged from the T2 install.
- Loaded entry: `index-D1Gs8-J5.js`; origin `capacitor://app.rorasocial.com`.
- Account28 `iamnaym0ri`, notification permission granted, native capability2 with extension/credential-storage support.
- Badge2 = messages0 + inbox2. Two empty drafts; **zero pending action rows**, zero tap journal rows; no open conversation in session storage.
- Binding record retains tag prefix `1fe7994b`; the mutating `notificationBindingStatus()` diagnostic was not invoked.
- One delivered notification exists now. Its content was not opened/printed; this is inventory, not a new A7 result.
- Default text-size marker absent; Reduce Motion false. Current-view geometry/instrumentation check is in `device-webview.json`; it is not full accessibility acceptance. One later inspection found no inspectable page (recorded separately); Rora was brought forward before the next read-only inspection.
- No send, cancellation, account switch or test-thread navigation was performed. No diagnostic wrappers, restart watchers or collectors were armed. The reviewed launch probe used GETs/read-only capability/permission queries; ordinary app foreground behavior remains ordinary app behavior.

Autonomous tooling is operational for app control, WebView inspection, DOM/navigation checks, local tests, builds and in-place installs when R is published. Physical Trust/unlock/cable, inaccessible picker/camera interactions, authentic touch/keyboard behavior, perceived sound/VoiceOver and two-party calls still need narrowly scoped human participation. A scripted click cannot establish a real-tap race or human perception.

## Preserved artifacts and signing

Fresh hashes of the **local preserved build** match T2's prior receipt; live device container/entry establish the installed correspondence. Device executable bytes were not downloaded or independently hashed.

| Artifact | SHA-256 |
|---|---|
| App | `9e6e77d0914603154ffa0492fa8956ac594c672a0daab23e4b68cbe9aa5d64bd` |
| Notification extension | `2b1e57e327d2b3dfd85a773290e25f4c46a2d4e314e3d01215b9f0a3973d342b` |
| Web manifest, 159 files | `fee541646fdd962fafc7930e93ea7e3ba7d58665fb5b3158fed4b37718806026` |

Both local signatures verify. Team `9W8CN9V8NR`, development APNs, communication notifications, both associated domains and shared notification keychain group match the baseline. No App Group is required/present. Existing Release archive is C6, **not T2**. A matching new archive is required for R.

## Fresh local verification

| Check | Result |
|---|---|
| `npm run test:account-state` | 271/271 pass |
| `npm run test:mobile` | 205/205 pass, zero skipped; includes all three Mac-only Swift suites |
| Swift scope | Notification plans; app/extension store race interleavings; bounded network reads |
| `node --test backend-logic/tests/legalArtifactGuard.test.mjs` | 2/2 pass |
| Legal source manifest | 306 bindings, zero mismatches; no publication permission inferred |
| `messages-repick-attached.spec.ts`, Chromium | 2/2 pass |
| Same spec, WebKit | 2/2 pass |
| Re-pick assertions | Attached input; same-operation send; input removed; no stale recovery label; different bytes refused |
| Documentation validation | JSON parsed, referenced evidence checked, `git diff --check`; final checks recorded in evidence |

Browser tests use the existing mocked authenticated API. They create no live test messages. These runs are a reproducible takeover baseline, not combined-C7 or new physical recovery evidence.

## Reconciled case ledger

| Case/finding | State | Required next evidence |
|---|---|---|
| F-I1, F-I2 | Fixed and physically proven previously on T2; fresh local regressions pass | Android must integrate both intents with F-MW1; recheck exact R |
| F-MW1 | Open on installed T2; Android local fix reported, unpublished | Real taps online/offline on combined R; one pending row and server copy |
| Non-finite history Back | Android local hardening reported, unpublished | Inspect C/R and affected history checks; preserve iOS navigation |
| F-MW2 | Server implementation `fd5c45e6`, tested receipt `e8eccd0c`; undeployed | Combined C7 live receipt, then phone proof that automatic check label survives reload |
| A1 | Cancellation/caption restoration done; never recreate | Server post-cancellation no-commit correlation still owed; older pre-cancel no-commit statements do not close it |
| A2/A3 | Prior functional phone passes | Changed combined-code cases only; stage timing uses measured clock offsets |
| A4 | Not run on iPhone | Isolated server fixtures for review/refusal/failure; no production fault injection |
| A5 | Phone playback/range/authorization passes carried | Website MOV296/298 as participant30: upright, audio, seek; restore website54 |
| A6 | Clean T2 re-pick proof309 valid; 305 diagnostic-influenced | Combined R recovery/real-tap/restart and same-operation one-copy proof |
| A7 | iPhone307 first alert, 308 quiet update observed previously | Server correlation and controlled Android-recipient test; no-send/zero-notification run is inconclusive |
| A8 | Not run | Authorized reviewer decision for held278; iPhone observes |
| A9 | DM accept-list proof only; overall incomplete | Controlled assets/surfaces and restore plan; pending never replaces live early |
| W-I | Incomplete | Counts/grouping, real swipes/actions, warm/cold U1, suppression, re-alert, hidden previews, reads here/elsewhere |
| W-S | Not run | Exact server-identified session and genuine binding replacement; restore28 |
| W-M | Incomplete | VoiceOver, keyboard, picker/camera return, call, media/export, Report, Back/menu/large text |
| Verse/store | Deferred to later gate | Inventory prepared; no broad Verse mutations or store actions |

U1 remains a **test gap/suspected native issue**, not a newly reproduced failure. SceneDelegate forwards connectionOptions to Capacitor; the installed CAPSceneDelegateProxy handles URL contexts/user activities but does not consume notificationResponse. Physical cold-notification-tap behavior must be measured before changing notification/auth-sensitive code.

## Documentation audit mismatches corrected

`ios-status.json` described plain C6 as still installed inside `codeTip`, listed T2 proof as a future task, and ambiguously said the C6 archive matched the installed web manifest. These are corrected; historical C5 preflight is explicitly historical. A1/C6 installation/T2 recovery are not repeated owner tasks. A7 remains device-only evidence pending correlation; A4 is not passed.

The existing `w-sessions-iphone.md` now uses C7 receipt/window gates, the current account map, DM images/video-only policy, group209 and a distinct website30 playback substep. Historical case numbers remain usable. Read-elsewhere for account28 requires a specifically available account28 browser session; @rora54 cannot substitute. The old Verse inventory contains C0-era findings and is a source map, not current verified defects.

The named Claude memory already warns correctly that CoreDevice's AppInstallationBinaryDeltas stash is stale for these installs. No redundant memory rewrite was needed.

## Next gates and owner cue sheet

Missing at inspection:

1. `origin/android/phase8b-device-testing:docs/mobile/product-readiness/c7-2026-10-08/android-client-ready.json`.
2. `origin/server/c7-main-media-closure:docs/mobile/product-readiness/c7-2026-10-08/server-candidate.json`.
3. The same server ref's `server-live.json` (needed later, after both installs/preflight and server release).

On a new phase or owner update, fetch once, inspect candidate_status/revision/supersedes, full R/C, legal bindings, frontend/native trees and all guards. Build **exact R**, archive at an absolute path, install in place and record real hashes/container/account28 before publishing ios-install.json. Do not manufacture an install receipt now.

After C7_LIVE and the named owner cue, obtain watcher-ready acknowledgment and run only that lead's window. The USB reconnection request is satisfied. Remaining human inputs are physical observations, participant website playback and the selected A9 originals/restore targets; bundle them in the scheduled sitting. The server/coordinator supplies session/reviewer fixtures. Owner may discard the old unsent Mail draft; this track does not inspect mail.

Carry forward legal publication, key rotation/backup, worker sleep/cost, O-WA4 Mark-all-read semantics, specialist applications and media-quality/HEIC limitations as owner/server/product decisions, not technical passes. First-upload video latency is not promised instant.

## Files and publication

The adjacent evidence contains sanitized device state, local artifacts, orientation and local test logs, plus A9/Verse preparation. Status points here; the prior C6 report links here. Owner copy: `/Users/josh/Downloads/roraDev/2026-10-08-codex-c7-ios/`.

Only the guarded iOS branch may receive this documentation. Source SHA above is the tested runtime source; the separate publication receipt names the docs commit, avoiding a self-hashing commit. No deployments, migrations, production environment changes, provider changes, store uploads, account switches or live message tests were performed.

## Coordinator update: server repair prepared, C7 receipts still absent

On the next owner update, fetched once and inspected `origin/server/f-mw2-admission-reads` at
`e8eccd0c05ce3e03b7c220bf63dc4dc4261840f3`. Its documentation names implementation `fd5c45e6`.
Server evidence reports 93 affected tests, two legal guards and 306 matching source bindings; those are
server results, not newly run iOS tests. F-MW2 remains **undeployed and not live-verified**.

The corrected cause is a batched repository projection omitting existing admission metadata, actor and timestamps,
plus conversation previews discarding filtered annotations/redactions. The metadata was already stored.
No new schema, environment or native change is required by that server patch. The coordinator's combined-C7
candidate/release gates supersede the standalone release suggestion in its historical server handoff.

Android still publishes `14a5946512be98a7df7b8e62d61a9cf455e03b2b` without android-client-ready.json;
the agreed server C7 control branch and server-candidate.json remain absent. No interim install or baseline
rerun was made. T2 remains installed. U1 stays a physical cold-tap test gap; no speculative patch.

Fixture planning is complete to the available information: the A9 matrix already records owners, automation,
originals, visibility checks and restoration; the physical runbook covers window gates and consolidated human
steps. Actual fixture IDs/originals and session/reviewer actions are external window inputs, not invented here.
The runbook now explicitly requires diagnosing a cold-tap failure before selecting a repair and sanitizing older
probe output before capture. Paused for C/R receipts with no watcher. On C, review overlapping recovery intents
and run focused local/WebKit checks; on current R, verify/build/archive/install independently of Android's install.
Docs-only changes do not trigger rebuilds; changed runtime requires fresh verification or documented equivalence.
