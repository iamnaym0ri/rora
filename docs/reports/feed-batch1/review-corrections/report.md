# Feed Batch 1 — review corrections

Historical IR-FB1-01/02/03 implementation report for C6f92; independently passed in iMac review `195c68f0a1dbecc545cbfe2a23f94eb04e3aa20a`. Its Friends entry-settling assurance did not close IR-FB1-04. `../friends-correction/report.md` and `../publication.md` contain the successor correction and current identities. The remainder preserves the original evidence.

2026-10-13. Android owns the complete shared client on `android/feed-repair-batch1`, worktree `C:/rw/feed1`. Exact corrected C, frontend tree and root tree are recorded in `../publication.md`. This proposal supersedes reviewed C `6587ccc7b5c9f57a5b42ebe08a163e9ec0d0604b`; it includes all preceding Batch 1 repairs.

Consumed exact iMac review: `519836cc943964c0804a4860855202d79019fe12`, branch `ios/feed-batch1-review`, report `docs/reports/codex-ios-feed-batch1-exact-review-2026-10-13.md` and its supplied regressions. That publication contains findings/evidence, with no competing client or native implementation to incorporate. Corrected-source iMac recheck remains pending.

## Disposition and implementation

| Finding | Proposed-source disposition | Change and evidence |
| --- | --- | --- |
| IR-FB1-01 | Fixed; not installed | Feed tracks read/mutation generations separately for like, save and comment counts. Starting a newer read/mutation and acknowledging a mutation retires older same-action reads. State updates recheck ownership when React applies them. A recovery read validates and applies only its action's fields; missing boolean/count projections cannot fabricate false/zero or clear uncertainty. Like reads preserve saves, comment/share/save counts and other uncertainty; save reads preserve likes/counts. Comment reads cannot overwrite a later comment acknowledgment. `before.txt`, `after-all-final.txt`, `concurrent-actions.txt`, `uncertain-actions.txt`, `focused-tests.txt`. |
| IR-FB1-02 | Fixed; not installed | Reader delegates Escape to the shared focus hook. The top non-inert modal consumes it; the lower preview stays mounted. Share also delegates Escape, registers stable Back ownership, and waits for its final portal before binding focus/isolation. The prior detached placeholder missed the preview sibling. Bottom sheets, Share and Inbox retain dismissal ownership through exit; repeated Escape/Back cannot pass through to the preview. Preview close is idempotent during exit. `after-all-final.txt`, `nested-dismiss.txt`. |
| IR-FB1-03 | Fixed; not installed | Phone Inbox has its own wrapper containing scrim and dialog, making shell siblings inert. Dialog name/modal semantics and focusable container are explicit. The panel takes focus once its two-frame hidden entry becomes visible; isolation remains active from mount through exit. Mobile uses its scrim/shared focus handler; desktop keeps its existing non-modal behavior. `after-inbox-final.txt`, `inbox-lifecycle.txt`. |

Related defects fixed within these findings: Share's focus hook previously retained the detached inline dialog after portal relocation; Inbox's initial focus attempt occurred while the panel was `visibility:hidden`; controlled sheet exit previously released its Back registration early. These were observed in affected-consumer checks, not speculative redesign.

Changed executable/test files relative to reviewed C:

- `rora-frontend/src/main/sections/FeedSection.jsx`: action-scoped reads/acknowledgments and Reader dismissal ownership.
- `rora-frontend/src/main/feed/packetReconciliation.js` and `.test.mjs`: validated field projections, read generations and four regression tests.
- `rora-frontend/src/main/mobile/useModalFocus.js`: top-layer Escape consumption.
- `rora-frontend/src/main/mobile/MobileOverlayPrimitives.jsx`: keep Back registration through rendered exit.
- `rora-frontend/src/main/components/ShareSheetModal.jsx`: final-portal focus/isolation, shared Escape and stable retained Back ownership.
- `rora-frontend/src/main/components/MainInboxOverlay.jsx`: dedicated mobile modal boundary, semantics, entry focus and exit ownership.
- `shared/legal/release.json`: refresh only the FeedSection content binding. Legal policy, activation and document identities are unchanged.

No CSS, backend, native package, signing, dependency, production environment or deployment changes. Search, IME, accepted comment identity/drafts, Friends return and clipboard behavior remain in the complete client.

## Final server reconciliation

The client is reconciled against final B **`ad5159af8b7157ff8a38319a364ca6b833403191`**, not merely the review's earlier `97a42fada8ce9c43ff4fcd91a02ace3e05ed5b75`. Read the final `feed-batch1-server-contracts.md`, runtime saved service diff, tests and final saved receipt from that exact object.

The runtime delta from 97a42fad is in `savedContentService.toggleSave`: first look up the authenticated user's existing bookmark; allow deletion of an existing native `reader_work` bookmark, scoped to its owner; propagate lookup/delete errors as HTTP 500; retain HTTP 409 `native_save_required` for attempted new native creation via generic toggle. The previous early 409 prevented the existing Main Saved removal caller from working.

The unchanged `ProfileVerseLibrary` caller posts `{contentId:String(item.contentId),contentType:item.contentType}` to `/rora/main/saved/toggle`. It removes the displayed row only after `saved === false`. `saved-contract.txt` exercises that actual component using a native Reader null-media bookmark: simulated lookup and delete errors each retain the row; acknowledged `{saved:false}` removes it; all three requests keep `contentType:reader_work`. Feed Reader saves continue to use native desired-state PUT `/verses/:verseId/reader/works/:workId/save`.

The final native comment contract is unchanged: paired body/header operation UUID, existing `main_comment` journal/recovery, exact work/text/parent checks, typed native persona/capability refresh, and no generic/unkeyed fallback. Both Reader and Showcase lost-acknowledgment cases pass in the supplied rendered checks. The final server's 14/14 saved service result is carried server evidence, not an independently rerun backend suite here. No backend tree was merged into C and no server deployment or SQL was applied by Android.

Required operator-owned API/database rollout remains a delivery dependency. Proposed source compatibility does not establish that the deployed API has that contract.

## Focused verification

- **Negative proof:** all three supplied cases failed at their reported assertions on the previous runtime implementation (`before.txt`, `before.json`): preview disappeared after one Escape; Inbox left Feed non-inert; old like read reverted Saved.
- **Supplied review set:** 11/11 pass in local Chromium (`after-all-final.txt/json`), retaining Search scroll/handle cancellation, IME/Shift+Enter, late comment acknowledgment and newer draft, Reader/Showcase identity/recovery, Friends return, clipboard completion and the three corrections. The last subsequent source edit was Inbox's visible-entry focus effect; its supplied regression was rerun and passed (`after-inbox-final.txt/json`), with the lifecycle checks below. Other executable source is unchanged since the 11-case run.
- **Nested layers:** `nested-dismiss.txt`: comments Escape preserves preview, draft and focus; two rapid Back calls stay with exiting comments. The analogous Share Escape/Back paths preserve the preview and return focus to Share; separately closing preview returns to its card. Final inert count and native-dismiss depth are zero. Back is the actual shared stack invoked in a browser, not a physical Android-button claim.
- **Inbox lifecycle:** `inbox-lifecycle.txt`: named modal, inert Feed, live scrim, focus inside dialog, isolation during exit, interrupted close/reopen, scrim dismissal, restored opener/body overflow, preserved pre-existing inert node, cleanup on open/closing unmount, zero leaked Back registrations, and non-modal desktop dismissal.
- **Concurrent state:** `concurrent-actions.txt`: hold like recovery and an older comment-count read; acknowledge save and two native root comments; return newer count before the older reads. Final Saved/liked/3 likes/3 comments are retained, with exactly one like, one save and two comment writes.
- **Uncertainty:** `uncertain-actions.txt`: fail both initial writes and reads; a like-only reconciliation cannot settle save uncertainty. A malformed save projection keeps uncertainty; subsequent save reconciliation preserves likes. Five recovery reads issue no blind writes; only later explicit actions after confirmation cause the second like/save writes.
- **Node:** 11/11 focused checks (`focused-tests.txt`): four new ordering/projection cases plus the existing seven Feed interaction/identity/IME/merge checks. No historical baseline-suite restart.
- **Build:** `build.txt`: `npm run build` succeeds, including mandatory Command Panel prebuild (17-file isolation, 18 contracts, 9526 freeze checks) and private-data-plane postbuild (69 text assets, zero forbidden findings). Existing chunk-size warning remains.
- **Lint:** `touched-eslint.txt`: the same four pre-existing Feed unused declarations reproduced in `../evidence/r7-eslint-baseline.txt`; no added lint findings. This is not a clean repository-wide lint claim.

All browser API/action responses are isolated fixtures using fake viewer 1001; unmatched external/API requests and all WebSockets are blocked. No real account actions, sends/calls, inbox mutations or production faults occurred. Saved error checks activate the real UI control by keyboard, avoiding a fixture error toast covering the compact test card; no host clipboard is changed.

### Harness and audit mismatches

The supplied assertions are unchanged. `supplied-harness-adaptation.diff` records the local helper path and one setup wait: settle Friends' entry animation before measuring the starting scroll. The unadjusted Chromium case failed (initial all run 10/11; three focused repeats failed). Diagnostic traces show Chromium's click automation scrolling the moving list after the measurement; the app retains that actual position: measured 120, then click/saved snapshot/Back all 221 (`friends-diagnostic-click.txt`). With entry settled, click/saved snapshot/Back all retain 120 (`friends-settled.txt`). Friends source was not modified. iMac's original WebKit result remains separate evidence. Review the setup adaptation during exact-source recheck.

An initial 45-second local rerun timed out during app startup before the Reader assertion (`after-three.txt`); Inbox and stale-save passed in that run. The harness startup/test allowance is now 120 seconds; a cache directory under `node_modules` prevents dev Babel from reprocessing optimized dependencies. A run interrupted when the turn was resumed produced no completed result and is not counted. These are harness limitations, not suppressed product failures.

WebKit is not installed locally. Chromium uses the existing cached 1208 executable; no browser or package dependency was installed into the project. CLI probes and the copied configuration live beside this report; replay instructions are in `replay.md`.

## Installed versus proposed / handoff

Proposed fixes above await iMac's exact-source recheck and server assembly. No matching corrected-source review or combined R is asserted here. Both phones remain accepted R7: R `6da463d5717148160dd05c243ae3f38c6b3d2b39`, C `b4ebb0e42bbcc9f11955b65dedf21989d805a4e6`, frontend `50eea0d0ec79f5fe6dbba73ec81bd17aa904536f`, root `6635b2ac74d3d2a2d664ed89f81b622df2837cba`, review `19f75428cf5d81e684578ccd71f76073fb85bbeb`. Android pr-18/account30; iPhone account28. Historical three-draft receipts are not a fresh replacement inspection.

Next: coordinator relays corrected complete C for iMac recheck, then server assembles the reviewed combined source and records the required operator rollout. Device builds/installations happen only at the coordinated safe boundary with fresh account/session/draft/pending-state inspection. **Owner retry now: none.**

Native WKWebView/WebView, hardware Back, trusted gestures, software keyboard/IME, system text scaling, TalkBack/VoiceOver and native share remain platform coverage. This is targeted DOM accessibility evidence, not a broad accessibility certification. Existing first-page feed reconciliation, native reply fanout/generic pagination, notification parity and historical duplicated generic Reader bookmarks remain the limitations recorded in the original report/contract.

Preserve website W `deddcfb937bbd2327cf7d319259a76a187b6f057`, Aesthetic `1c37a9ed053d366d28723897a6038185245cf548`; this phone branch must not replace its design tree. No phone polls, collectors, device builds/replacements, data clears, migrations or deployments. Automatic deployment remains disabled. Photo312, Video323/event1928 and closed recovery proof are preserved; operations 0947aa67 and 20dcb1ce were not replayed. Previously policy-blocked temporary `.playwright-cli` cleanup was not retried; untracked logs stay excluded from publication.
