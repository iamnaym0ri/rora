# Release 2.2.4 final client source

Task `android-incorporate-server`, execution `android-mvzm7bmc-vdka5`, input #1827 (`e62cab5f-726e-4da6-b78f-8e1aa91b3ab6`). Review delta base: `f147a603bdddcc5e4b3a200181e975c6bc0e6abc`. The final source is the commit containing this report; its exact SHA and exact-head CI receipt are in the relay handoff.

## Outcome and scope

Merged only the requested server source `f6b4e0fb6f0203abf59449f00b6d90758b623fa8` into client `3b01193147298def40419770b18b569e76111a3b`, in merge `1e9175477682e536d680e4153bd0d975afd14002`. Four input artifacts match the supplied hashes. The merge itself preserves the complete frontend tree of 3b011931. The fold resolves all 357 legal bindings; `activationAllowed=false`. No guard bypass or additional binding refresh.

PS-FUNC-IOS-740 remains **fixed-unverified**: bounded transport, status-first recovery and explicit exits have source/fixture evidence. Native picker, independent phone parity and installed/live proof remain separate gates. PS-3.26 remains **in_progress**. No phone, install, production write, migration application, deploy, environment change or user email in this turn. Server owns 732/070; no client-authored backend changes.

## Bytes changed after 3b011931

The only additional product file is `rora-frontend/src/verses/aestheticPhone/AestheticPhoneComposer.jsx`. The coordinator's 18:17Z directive carries iMac #1821: discarding a draft had left its `composer-stage` record behind. The actual discard/close path now removes an **unsubmitted** local stage before removing the draft and leaving. An uncertain submitted post retains its publication fence. Failed local checkpoint keeps the draft and reports failure in place. Account, scope, draft-fingerprint and unmount checks prevent late navigation/deletion; duplicate discard is coalesced. No server cancellation, resend or new endpoint is added. This file is not a legal source binding.

`composerDiscardStage.test.mjs` exercises the actual callback against the real recovery store/stage implementation: matching draft and stage removal, other account/scope preservation, submitted fence preservation, local failure, four late-change cases and double discard. All eight pass. Running these tests against 3b011931's callback catches seven failures; the submitted-fence control passes.

The whole client run also exposed stale tests. Eleven existing test files were reconciled, with no additional product changes and no new skips:

| Test | Correction and retained proof |
| --- | --- |
| commandRegistry.contract | Supply stored governance declarations; assert missing declarations suppress those commands. Replace retired support-sheet expectations with explicit absence checks. |
| verseResources.contract | Pin the current unavailable copy and retain the unavailable flag assertion. |
| tutorial.contract | Verify the self-hosted stylesheet and Cormorant declaration instead of the retired Google Fonts URL. |
| verseRecommendation.contract | Follow the current phone primary action: joined Verse entry versus nonmember canonical preview. Existing keyboard, pointer and transport checks stay. |
| postReviewResponse | Supply authored-post cache dependencies; assert create inserts the exact owner scope while edit does not. |
| readerFileComposer | Assert 740's visible recovery error with file, operation and prose preserved; no scan state. |
| release223HeldReads | Correct the stale hash assertion to the required published `f3a1ada4` fixture. Fixture bytes are unchanged. |
| verseCommandPanel.cp-v1 | Supply loaded-range and navigation refs; retain denied reads, partial outcomes and no-replay assertions. Rule #286 uses quiet Uploaded copy while internal publication state remains distinct. |
| verseCommandPanel.cp09-fixes | Supply current scroll-selector, return-origin and detail-return refs; retain return/focus and dirty/busy guards. |
| verseCommandPanel.cp09-parity | Supply flight/session refs, real curator outcome validator and current 200/ok/canonical-identity response shape. Independent profile/favourites refusal and ambiguity assertions remain. |
| verse-b6-showcase-operations | Accepted author display follows owner rule #286 for all holds; no assertion of recipient access. Recovery, refusal and authority tests remain. |

## Verification (C: source/fixtures)

- Exact-index snapshot, 30,806 tracked files, exact frontend/backend lockfiles, Node 22.23.4 and npm 10.9.9. Inherited untracked/generated files were preserved outside the snapshot. Snapshot evidence records changed file hashes and both locks.
- Focused 740 suite: **237/237**, including the eight discard cases. Earlier four transport mutation controls at 3b011931 carry unchanged; the new discard negative control is recorded separately.
- Whole client collection: **268 files, 2,116 tests, 2,112 passed, zero failed, four existing skips**. Skips require macOS/Xcode Swift compilation; this Windows result does not certify iOS native behavior. First-run failures and the final run are both retained.
- Full frontend lint: **zero errors, 114 inherited warnings**.
- Relay `check_go(android-build)` GO; ordinary `npm run build` passes operations 18, freeze 9813/9813 and **357 legal bindings**. Bundle assertion: 94 text assets, zero forbidden findings. No build bypass, fixture release artifact or changed dependency lock.
- Exact final-head GitHub CI is a publication gate. Its run/job URLs and conclusions are recorded in the relay handoff after the final push, rather than claiming an earlier commit's result here.

Source implementation is ready for delta review; installed/live closure and owner acceptance are not claimed. R222-A4's existing cleanup evidence carries. The A16 remains on R2.2.3 `758c6998` and its preservation/social ledger are unchanged.

MAIN UI TOUCHED: carried approved 740 Main/Look Into attachment recovery; this turn adds only the requested Aesthetic draft-discard cleanup. BOUND FILES FINAL: yes. Skills used: none newly applied (source, fixtures and build verification).

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/release224-final-client.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/release224-final/
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/legal-binding-request.json
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/context.md
