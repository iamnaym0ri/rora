# MAIN-B5 final integration checkpoint — paused before build

Task `android-incorporate-ios`, execution `android-mvd6n8h1-2edgh`, causation iMac #350 `25e6e73d-b45b-4219-8195-723df32091a9`. Parent publication `9bede78cb3121aa77d67715f95008fdb9e0b1bc2`. Implementation **35a7daafa7c4813995ce0241085a16d3fbf17261**. This is a source checkpoint, not a cleared client candidate, combined R, or owner acceptance.

## Stop condition

After implementation and fixture validation, `check_go(android-build)` returned **go=false**, reason **owner pause is in effect; checkpoint and end your turn**. No build or install began. Only checkpoint documentation/publication and cleanup followed. The owner must lift the relay pause and resume this Android task to finish the build and publish client-candidate for iMac review. This is an owner-pause gate, not a new automatic approval rejection.

## Exact inputs

Fetched origin; [inputs.json](candidate-evidence/inputs.json) verifies all three supplied iMac artifact hashes against Git bytes. iMac #350 exact **ec19d603937fae926b34d98ffd03e721540610bd**: native-universal-links report and unit3 report/receipt consumed. iMac #352 declares ios-complete at this same commit; native source is unchanged from ac2836c3. Native iOS files remain assembly inputs and were not modified or merged here.

Server #353 exact **c27eca4c85f49fb0c5870e91fffe3cc37e6f6ac0** (code fc36233b) consumed: C5-14.2 explicit dormant state, C5-11.6 five staged slots, C5-6.7 admin-only CSAM routing. No backend files merged or edited. C5-6.7 has no client part. Server-source independent re-review and owner release steps remain separate.

## Changes and findings

- **B5-14.2/14.3:** Reactivate requires cockpit `state=deactivated` AND `deactivationMeta.mode=dormant`; generic inactive/left/banned rows are not described as dormant or offered Reactivate. Dormant Tech/Anime/Car receive the action even when the older membership widget omits it. The phone quick action opens its membership panel so a refusal remains visible. Friendly in-place handling now includes 409 subaccount_already_left, 403 verse_membership_banned and 503 deactivate_unavailable; prior owner403/missing404 and no-duration Deactivate remain. No persona mutation was made to verify this.
- **B5-11.6:** confirmed existing client matches the final server contract: ordered slots0–4, five files, 50,000,000 bytes per file, one staged file request at a time. No new attachment code was needed. Existing tests cover five-file order and exact original operation on refused retry. Server D7/B1 and worker risk remain release-proposal matters; no config changed.
- **ZOOM-01 / B5-04.3:** Main's media hook suspends native video controls at first touch, before a second finger can enter iOS fullscreen. It restores the original controls attribute after release/settling, cancellation, blur and cleanup. The original media node, playback state and time remain. Chromium synthetic gesture proof passes; **physical iPhone confirmation, including ordinary controls/play-pause taps, is still required**. A Chromium native-control coordinate-tap experiment did not start playback with either the hook enabled or disabled; that experiment is inconclusive, not evidence that native controls work.
- **LINK-02:** URL validation retains bounded positive post/sharedPost IDs as strings through both parser/dispatcher passes. Duplicate, invalid or ambiguous IDs fail closed. Browser escape `rora_web=1` survives and opens the canonical website. OAuth retains its separate validated delivery branch.
- **LINK-01:** one document-lifetime owner registers `App.addListener('appUrlOpen')`, then reads `App.getLaunchUrl()` exactly once. Pending destination/token/account survives bridge remounts; duplicate retained event/launch deliveries are coalesced. A settled read gets a bounded deadline; unresolved sign-in does not consume it. Stale resource/account/token events cannot release the cover. Failures keep a retryable error cover; no route-only timer reveals an unrelated screen. Existing authentication/legal gates remain reachable.
- **B5-09.17 Main posts:** `/main/feed?post=…` enters the existing authorized share resolver and Profile full-post renderer. The Verse-only packet API is never used for Main posts. Fixture testing found `isPostsMode=false` had disabled that renderer entirely; explicit post links now enable it. Ordinary Profile Verse-card layout stays as before. Profile waits for the actual selected card, bounds older-post lookup to eight cursor reads/18 seconds, rejects stale read results, and scrolls to the card under the cover. Canonical username redirects retain query and delivery token. Profile/share resolver errors acknowledge the same pending token with friendly error copy.
- **Verse links:** the shared post host includes the delivery token in its selection identity and acknowledges only after its post, join prompt, locked card or error renders. Intentional later taps on the same post work without a launch-snapshot replay.

## Verification before pause

- [Node tests](candidate-evidence/node-tests.txt): **69/69**, covering native owner event/launch order, remount lifetime, token/account/resource identity, timeouts, browser escape, OAuth separation, exact post IDs, dormancy rules, five-file admission/order and reliable retries.
- [Browser proof](candidate-evidence/browser-proof.json), [reproducible script](candidate-evidence/browser-checks.js): **38 assertions**, actual ShareLanding/Profile/shared-post components at360/390/430px; delayed readiness, share/profile errors, retry, missing/older Main posts, locked Verse card, video paused/playing through pinch and restoration. All external requests denied; no real mutations. Isolated Chromium is not physical phone evidence.
- [Lint](candidate-evidence/lint.txt): zero errors, two pre-existing warnings (SharedVersePostDialog Fast Refresh export and Profile geometry ref cleanup).
- `git diff --check` passed. `scripts/checkLegalRelease.mjs`: activation remains false, no source-binding mismatch; four inherited release issues (prerequisites, terms selection, privacy selection, evidence). None of this turn's changed files required binding updates.
- Build **not run**, [gate receipt](candidate-evidence/build-gate.json). No phone was touched this turn. Existing Android receipt remains dev66999753e, APKacff4c346e0ba85f5244d5109b8978be132ec1e67c3f550f98ad886f0d51dd3e, account30/all16 draft values preserved. This is carried evidence, not a fresh inspection.

## Peer physical evidence carried into ledger

At iMac #350, dev assembly a027d491dc6aeca749eb250842b5ecbf8d563144 (clienta56aa2b7 + nativeac2836c3), archive d3d4214ffa0a479325d68f6ce8c329bc5ccaf7d5a404416887ef546c976654f3, container47C36653-20CF-4CB4-AAA7-49024975B618: physical image pinch3.684x returned with page scale1, outerY0, feed641 unchanged; actual five-preview component reordered (isolated component, no composer/stores mounted); actual Create header and edge swipe returned Library. Controls-enabled video entered native fullscreen; controls-disabled experiment stayed inline with play/pause preserved. Account28, all35 recovery rows (32drafts+3failedactions), journals/cookie/push unchanged;159 assets matched;220 frames hashed. This does not certify35a7daafa or combined R.

## Remaining and resumption

1. Lift owner pause; run check_go before the required mobile/Android build, then publish client-candidate. iMac reviews the exact candidate and physically retests iOS video/native controls, pending link arrival and significant touched surfaces. No second shared implementation is requested.
2. Native Reader/Showcase discussion edits still lack a keyed edit-receipt contract. Existing Retry remains read-only reconciliation there; B5-01.2/01.4 remain partial. This unchanged limitation must not disappear from candidate/final reporting.
3. Cold/warm frame proof moves to release observation via owner tap after W1, per coordinator. Last turn's explicit-package Android VIEW intent was rejected by automatic approval review as **blocked by policy**; it did not execute and was not retried or circumvented. No new link frame evidence this turn.
4. No social apps are installed on Android per last receipt. Installed-app targeting is unverified. Website fallback exists in source; new physical fallback observation was not performed before pause. No external share completed.
5. Production D/B/W release steps, read-only deployment verification, independent reviews, same combined-R installations, all-family physical media coverage and final performance observation remain. No production changes or real social actions were made.

VERSE-LANE FILES TOUCHED: rora-frontend/src/pages/ShareLandingPage.jsx (B5-09.17/10.1, minimal route handoff/token retention at the Verse-entry boundary). Other edits are Main/platform-owned; no recipe internals, commands, designStudio, backend or iOS files touched. Earlier declared boundary edits remain in their checkpoint reports.

VERSE-LANE CONTACT: none. No Verse branch/worktree/session used. No phone build inspected or changed this turn.
