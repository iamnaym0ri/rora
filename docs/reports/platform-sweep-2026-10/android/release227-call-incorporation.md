# Round 2.2.7 server incorporation and call capture

Task `android-incorporate-server`, execution `android-mw7ig5ew-kfq03`, causation #2212 / `0157f464-9622-4adb-a07f-ad72bd9ffd20`. This containing commit is an intermediate client-work checkpoint, not the final client-source. Parents: Android `fe89eb55098b278cb5972107ef8306a29bf695a1` and fetched server `9747276585adbb842cf1686929c8d9f1abced5aa`. Client baseline `6e479c01`; installed/deployed baseline R `f8b758bf`. One server merge; no conflicts. Backend, admin, shared and iOS bytes equal the pinned server source. No new migration, native iOS edit, contract or legal binding authored here.

## Implemented

**486 / iMac 765, with 764 carried:** a bounded owned capture lifetime now covers native permission preflight and SDK capture. iOS `willResignActive` may be deferred only while one of these operations is in flight. The result cannot continue admission until `appStateChange(true)`. The deadline is 45 seconds. iOS `pause` (`didEnterBackground`) and Android `appStateChange(false)` (`onStop`) always cancel, including during a prompt. Route departure, account reset and bridge teardown cancel pending capture; late tracks are released. Unowned inactivity remains immediate cancellation. Other media activity and session recovery retain their existing gates.

Exact installed dependency trace: Android Capacitor `BridgeActivity.onPause` invokes plugin pause but does not fire inactive; `onStop` fires inactive when activity depth reaches zero. Therefore Android pause is deliberately not treated as the hard background signal. iOS AppPlugin uses `willResignActive` for inactive and `didEnterBackground` for pause. This is source evidence, not a phone observation. No OS permission or trusted-origin gate is relaxed.

**118 / 121 shared media:** iOS configures native audio before SDK microphone capture, avoiding an AVAudioSession category change immediately after creating a track. Android retains its after-capture device routing. Native activation refuses while the shared activity owner knows the app is inactive; owned capture waits for foreground before returning. This supplies the active-state condition requested by server #2215 for iOS 766. iOS native `ba8ca5cab5db41c1da5a667a869930090ed8da57` was fetched/read, not merged; assembly must include that separately reviewed contribution.

Video on an already connected voice call now actually requests/enables the camera. Fresh-token retry keeps the saved camera intent and explicit microphone mute, and repeats only the necessary permission preflight. Initial joins still request an unmuted microphone. Cancelled SDK capture cannot fall through to another capture or claim a connected silent room. The previous checkpoint's unity input/output and suspended-context correction carries.

**490 partial:** IncomingCallIsland pickup opens the global full call screen over the current route immediately, including its connecting state while the canonical read is pending. It pins the original return surface. Canonical state must match session/thread/scope and allow join before preflight or mutation. No DM navigation occurs. Once join starts, the known session remains available to existing authoritative End recovery if the join response is lost. Normal hang-up returns to the origin; the server's existing call history owns the end card. Ordinary notification taps are unchanged and never imply consent to answer.

**117 and 122/487 consumed:** the merged server source fixes Aesthetic's object-shaped staged media routing and supplies `verse-post-outcome-log-2026-11-08.1`. The existing CommandPanelVerseLogsSection already renders all three authored generic summaries as supplied, with the existing owner capability check, 100-row read and incomplete-history wording. Actual component tests against those published writer fixtures pass; no redundant UI or speculative endpoint was added. The missing-contract statement in #2216 is superseded for this read surface. Posting-island outcome handling remains separate unfinished work.

## Verification

- Source/fixture: 641 focused Node tests passed before the final small cancellation guard; final delta 23/23 passed, including the guard, three regression controls and Verse Logs. Counts overlap and must not be added.
- Exact-parent controls: the three new call-control tests fail at `fe89eb55` (existing-call Video does not enable camera, reconnect drops camera/mute intent, token-to-room always enables microphone); all three pass here.
- Browser fixture: 8 existing call-device cases and 14 round-227 checks pass. Actual React controller/provider/SDK hook and video tile rendering; HTTP, SDK and OS permissions mocked. Generated canvas streams supply benign local/remote video; real camera, microphone and RTC are forbidden. Zero external requests and page errors. Direct pickup, original Feed return, denied/mismatched authority, explicit mute on retry, prompt inactivity, real background, account and navigation departure covered.
- Server fixture: real stage/create and outcome-writer tests run locally, 9/9 (4 Aesthetic plus 5 outcome classes). In-memory tables and mocked publication gate only. Aesthetic uses the full image/caption/layout metadata envelope; prior server red control is included in the merged evidence. No owner's draft replayed.
- Scoped lint: 15 client/test files, 0 errors, 0 warnings. Legal integrity: all 357 bindings match, `activationAllowed=false`; no Android-authored bound delta. Server's three binding updates are incorporated verbatim.
- Guarded loopback Vite fixture build served from the managed tree with no proxy under `check_go(android-build)`. Its verified owned Node process was stopped after tests. The first browser attempt lost its fixture document; the unchanged rerun and final post-change run passed. No phone test or install.
- Full round-227 suites, ordinary mobile build, final Android assembly and required hosted CI have not run for a final candidate. Prior Android Java/JVM evidence carries only on unchanged native bytes. This checkpoint is intentionally `[skip ci]`.

## Remaining work

1. Posting island 119 for every image Verse composer: global lifetime, real byte/create progress, thumbnail, Posted/check toast, retained draft, plain persistent error and same-key/status-first retry. `useComposerStages.post` still swallows failure after optimistic presentation. The island must use the 122 plain outcome only for a confirmed outcome; an unknown receipt does not justify saying nothing was posted or blindly resending.
2. Client 120: stop `local:` optimistic post IDs from reaching event/focus/comment/save/mutation endpoints while preserving local author presentation. Server's new rejection is incorporated but does not fix the client.
3. 490 remaining: explicit authenticated notification/lock-screen Answer delivery and canonical video intent for timeline/DM join. The requested server contract is still pending consumption. Current call-state/history has no video field; DM timeline Join still explicitly selects voice. There is no existing iOS CallKit/PushKit Answer action. Do not infer Answer from an ordinary notification tap.
4. Finish Aesthetic client-composer-to-create integration proof alongside the posting island; server's real payload proof alone does not exercise the actual closed composer and surviving failure UI. Frozen production drafts remain untouched.
5. Final cumulative binding request after any bound edits, all final suites/builds, one complete client-source without `[skip ci]` and every required hosted job green.

Historical causes of the owner's exact blank video/muted join and physical loudness remain unproven. Proposed register: 486 fixed-unverified for the identified source defects (764/765 source addressed); 487 fixed-unverified at owner-log renderer scope; 490 open/partially implemented. 485/488/489 carry prior source verdicts. PS-3.11, PS-3.25 and PS-3.26 remain in_progress; PS-4.03 unchanged.

MAIN UI TOUCHED: owner-approved 8 Nov call capture/retry and direct incoming pickup; no other Main changes. SWEEP-SOCIAL ledger delta: 0. Skills used: Playwright. No phone, production action, deploy, production variable, user email or store operation. Forty inherited dirty/untracked artifacts preserved. One context file: `context.md` at the containing commit.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/release227-call-incorporation.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/release227-client/
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/context.md
