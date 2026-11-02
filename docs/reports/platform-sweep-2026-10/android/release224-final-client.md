# Release 2.2.4 final client source

Task `android-incorporate-server`, execution `android-mvzm7bmc-vdka5`, input #1827 (`e62cab5f-726e-4da6-b78f-8e1aa91b3ab6`). Review delta base: `f147a603bdddcc5e4b3a200181e975c6bc0e6abc`. Product candidate: `938dbc1ce7eb0a5fed53ca2bfb52729c2456c78b`. This later receipt changes documentation only. Publication remains **client-work**, pending the coordinator's CI scheduling decision below.

## Outcome and scope

**Unresolved CI scheduling gate:** `.github/workflows/backend-suites.yml:148` runs Legal Artifact Integrity only on a pull request, main/master, or a ref ending `-r`. Dispatching the test-only workflow on the authorized `android/platform-sweep` branch still skips that job. Candidate 938dbc1ce passes Frontend Lint And Build (including its 357-binding guard), Backend Syntax, Protected Data, Admin, both Secret Scan jobs, Security Node Suites and Embed Worker Proofs. Backend Vitest also passed: all nine jobs that ran are green. See `evidence/release224-final/ci-exact-head.json` for the completed exact-product-head receipt. Legal job 125491688508 is **skipped**, never claimed green. The separately conditionally skipped Public Schema Exposure job is also not claimed as a pass.

The coordinator explicitly requires the Legal Artifact Integrity CI job green on the exact client head. Local legal/build success is not substituted for that requirement. Requested action: coordinator schedules an authorized CI path for this exact product candidate or explicitly reconciles the role-branch versus assembly CI requirement; server owns workflow changes if needed. No workflow, release guard, extra branch or production path was changed to work around the condition. No owner action is needed, so this is normal progress, not blocked. Hold another client fix turn until that scheduling decision; no product work remains from this input.

CI runs on 938dbc1ce: [Baseline 41507738077](https://github.com/iamnaym0ri/rora/actions/runs/41507738077), [Secret Scan 41507737826](https://github.com/iamnaym0ri/rora/actions/runs/41507737826), [Backend dispatch 41507866804](https://github.com/iamnaym0ri/rora/actions/runs/41507866804). The dispatch is test-only and does not satisfy the release tool's requirement for push-run CI on the later assembly commit.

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
