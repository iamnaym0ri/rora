# Independent iPhone CP-09 review — ce76bc7f

27 October 2026, VERSE-B6S2 revision2, `imac-adapt-round / imac-mvq7d9lf-enuqj.a2`. **Shared-client verdict: CHANGES REQUIRED**, two scoped P2 findings below. The iOS native contribution is unchanged and ready for final source publication; these findings belong to android. No owner acceptance or batch completion is claimed.

## Exact scope and recovered state

Owner directives #148/#149 superseded the original02a61 target: review the latest pushed client-progress **at this turn's start**, `ce76bc7ff753c75d5f06b543e165030d8a78ba29` (#992). Later Android commits are excluded. Validated round/base `02a61e7bdfe86b416e817beea5ac01bd928b51a7`, product c5ec369a; original cause #966 `c778f5b2-b794-480f-a82b-b6762d621a59`. Final server `5f938b1e404fe4aa74aef1602b747cb0bb70eb19` remains independently passed at #983.

Shared source tree `f47487de1ae0fb0f85f5cf2846293c42a1518195`. iOS tree `3c19c1672ae73f92c270ef583e5d9100c39490c8` equals both this branch and client ce76. Full clean detached checkout `.b6-builds/cp09-ce76bc7f` supplied the source; no partial snapshot build was repeated. Existing managed-tree untracked files were preserved.

Before any build/install/input, read the context, pushed abe499e2/10ade4c9 checkpoints, earlier reports and this execution's combined board updates. Prior attempt had not performed the phone work. Existing ordinary ac94 build was identified, owner-authorized WDA was ready without another XCTest prompt, and fresh account/session/recovery preservation was recorded. No repeated old install or test was inferred from a message body.

## Carried evidence, not rerun

- #950 CP05 and #962 ac94 physical passes, with their exact path/tier/layout limits; unchanged B4/B5 outer-WebView hold, keyboard ownership, modal isolation and root/edge Back.
-02a61 two-product source delta and focused11/11; legal349 exact bindings and four inherited readiness issues, activationAllowed=false. The two failed incomplete snapshots remain **harness failures**, not product build failures or passes.
- #977 cumulative backend review and #983 corrected alias review (PW109/109, old negative106/109, independent111/111), unchanged migration sensitivity/runtime/authorization/storage evidence. No production SQL or new disposable proof this turn.
- Previously published CP04/05/0607 setting chains, with their independent iPhone cells and unverified portions. The server's142-row inventory and android's latest setting/task tables were reconciled against this scoped delta; this report does not turn all rows into installed passes. Existing server G gaps and live prerequisites remain.

## New verification

**C/I:** independently read the nine changed shared source files since02a61 and their consumers: report keyboard safe area, Setup origin Back,44px resource/role targets, image read/Retry states, named Leave/Archive, access-request wording. Native source equality checked. Focused tests **28/28** (cp09 fixes11, images13, access receipt4); first wrong-working-directory invocation is retained as a harness failure. Mandatory ordinary build checks: isolation17 files clean, operations18/18, freeze9813/9813; private API/media bundle67 text assets/8,417,122 bytes/zero forbidden findings. Vite, Capacitor sync and Xcode Debug succeeded.

**P2/I:** [acceptance table](cp09-iphone-proof-table.md) and [142-setting delta ledger](cp09-iphone-setting-delta.md) gives each R1–R7/H1–H6/S1–S5 clause and the twelve-page normal OS text pass. All mutation journeys used synthetic identities and memory transport behind deny-default/CSP fixture isolation. Fresh fixture requests prove the client read/write chain, not deployed server persistence. Native screenshots and input logs are separated from Inspector geometry. Setup/reload via a fixture query is explicitly not navigation proof.

The previously reported curator422/503 now names the refusal, keeps the uncertainty and draft, and sends exactly one PATCH plus one PUT without resend. HubCSS200 entry shows heading/target/name without autofocus, with field and Save reachable above the keyboard. Setup Add first reference→Back returns to Setup. Reader report title/close clear the safe top with the keyboard and raised text. Resource/role target corrections, image unavailable vs empty/held/refused, and worded lifecycle confirmations were inspected on this composition.

R2/R4 add Main exit/re-entry with fresh runtime/works reads; R5 adds moderator resolution and fresh open/resolved queues; H2/H3 add same-channel restricted read plus access approval/withdrawal/history; H4/H5 add moderator30-minute timeout/end/peer restriction, custom role assignment/fresh reopen and visible unknown/duplicate refusals. S2/S3 add exclusive feature, series edit, panel return, and material creation appearing on the owning wall shelf. These are narrow installed fixture proofs.

**O:** owner authorized one or two normal Larger Text steps, never accessibility sizes. Original50%/accessibility OFF was recorded; the native slider reached67% (one step, app112%), twelve pages were checked and50% restored immediately. CSS200 is separate. No further owner acceptance is inferred. Auditory VoiceOver order/toggle speech and a synchronized second-device report conflict remain unverified.

## Findings for android — batch together in the candidate

### CP09-IOS-STATEMENT-01 — P2, stale saved statement in reopened editor

Canonical `LG-S-recipe-02`, `CP07-SHOWCASE-LINKS-01`, CP-07/09, setting134; proposed **reproduced**. iPhone11, ce76 fixture ZIP93a2deda, Home Rail owner, normal text.

From panel Wall identity, open the real statement editor. Original51-character statement is shown. Append ` iPhone checked.`, Save. One PATCH `/verses/9700/admin/config` confirms67 characters; runtime refresh displays the new statement on the wall. Reopen from Content and identity: editor shows the original51 characters. Expected current saved value on reopen. No second save was sent.

Source: `ShowcaseHost.jsx:422` refreshes runtime and recipeState after save, but `:511` supplies editor initialValue from original `rawPayload.verse.builder_config.tagline`; `ShowcaseStatementEditor.jsx:38` ignores the confirmed config response when calling onSaved. `verseNav.jsx:837` refreshRecipeState updates recipeState only. This is a stale client projection, not a backend persistence assertion. Preserve the raw tagline/blank-fallback distinction when correcting it; update the editor's authoritative current value from a confirmed response/read without resetting unsaved drafts.

Evidence: `s1-current-statement`, `s1-statement-keyboard`, `s1-statement-saved`, `s1-statement-saved-receipts.json`, `s1-statement-reopen`; request/runtime evidence also retained through `s2-return-panel-receipts.json`. The fixture updates runtime only; the source trace explains why a same-entry reopen cannot refresh rawPayload in the product either.

### CP09-IOS-RESOURCE-ENTRY-01 — P2, edit task opens above the visible scroll position

Canonical `UX-ALL-resources-02/04`, `LG-ALL-res-02/05`, CP-05/09; proposed **reproduced**. iPhone11, ce76 fixture, Reader Reading Room owner, native OS one step up (112%).

Open the long first resource detail, scroll to Edit, tap Edit. The editor retains the old detail scroll; focused `Edit resource` heading is at y−165..−133 while the visible panel starts below its search/header. Expected editor title/context visible at task entry, while preserving the detail/list return anchor. Title/description and Save can be reached; no data loss or false Save was observed. Keep the fix scoped to this page transition.

Evidence: `os-resource-detail`, `os-resource-editor`, `os-resource-field-keyboard`, `os-resource-save-keyboard`. No Inspector scroll/focus was used to manufacture an entry pass.

Both findings require shared-client correction and focused successor/candidate verification. Neither requires a new native dependency, server contract, production action or owner decision. Other deferred proof gaps remain separate; do not restart unrelated suites.

## Evidence discipline and harness limits

Full-host fixture and real ordinary app have separate origins. Temporary synthetic edits never touched account28's recovery store. Fixture entry adaptation only stopped overriding native OS text size unless an explicit CSS scale query exists. A test launcher occluded the Hub menu atCSS200 and was removed by fixture setup; no product source changed. Family fixtures use `/verse/71` to exercise the existing Swift hold; they are labeled separately from full-host journeys.

Raw failed attempts remain: missing/wrong selectors stopped before a gesture, search typing before a stable focus, numeric versus string feature ID assertion, title-case versus uppercase label assertion, native multiline replacement retaining a suffix, expected83% versus actual permitted67%, and expected100% versus default WebKit `auto`. Actual request/state receipts determine the scoped result; no historical failure is renamed PASS. The first H1 capture checked the list while still on the create form. The full-host fixture implements channel creation but its predecessor rejects the automatic setup-task completion POST with503 (verse-b6-device.js fallback). The native service notice was closed without Retry; its later continuation supplies the created-channel fresh-read and Back/list evidence. This is a fixture limitation, not evidence of a production outage. Inert background Preview duplicated the modal label; the input guard refused it, and the corrected visible-modal selector completed the journey. No blind replay of a business mutation occurred.

Capacitor sync rewrote six local SPM dependency paths to their symlink targets in the build checkout; names, versions and native product sources are unchanged. This build-only path rewrite and the fixture-only text setup are not committed as product changes. The managed iOS tree remains unchanged.

## Publication and remaining gates

[Final native contribution](final-ios-source-20261027.md) binds this verified composition and the carry chain. One relay handoff is permitted for this execution; it must identify the exact shared-client verdict and final native artifact, without claiming two structured satisfies fields. The coordinator schedules any owed structured publication at the existing pushed checkpoint, with **no rebuild/re-review** of unchanged evidence.

Implemented: android's scoped corrections; no product edit by iMac. Independently reviewed: ce76 delta and the named fixture chains, with two findings. Installed/observed: development composition only. Owner accepted: no new acceptance. Unverified: remaining142-setting inventory gaps, uncoached usability/timing, auditory VoiceOver, concurrent second-device conflict, all-layout repetitions, production migration/application/bytes and final release. Release still requires final candidate after final server/iOS sources, reviews, combined R2, operator grant/deploy verification and both-phone receipts. Standby follows release while the owner reviews; no batch closure.

MAIN UI TOUCHED: none. VERSE DIRECTION: D3 nested return, D8 keyboard/safe-area/scroll, D12 named accessible controls advanced by the named P2 captures; no recipe redesign or scheme override.

Skills-used: Impeccable08d5b470 `operate`, `adapt.native`/`ios`, `layout`, `typeset`, `harden`, `audit.native` (123/123 kit verification carried; read as text). Native adaptation rules kept the existing outer hold and required actual keyboard/scroll evidence; layout/harden checks caught the hidden editor heading and stale saved value. `rora-iphone` skill supplied exclusive `imac-managed` locking, fresh native screen/target checks and teardown. No skill launcher/hooks. No native UI edit required craft-floor.

CONTEXT FILE: `docs/batch6/agent-context/imac.md` at this report's pushed publication commit.

## Final ordinary installation and preservation receipt

Ordinary ce76 ZIP **96254f12dd6354fb4d138e50a2a5713fa6ae1bd352648cb34d45d7dc9b8b124a** was restored in place after a fresh `check_go(ios-install)` and native safe-stop check. [Receipt](cp09-ce76bc7f-evidence/ios-install-receipt.json): installed152/152 asset hashes match, seven fixture markers absent, expected app origin/signing/API/site paths, account28 `/me`200. Startup resumed the owner's remembered Profile route; one fresh native Feed tap returned to `/main/feed`, keyboard closed. WDA runner/8100/9100 stopped, lock holder null.

**Preservation exception reconciled, not hidden:** pre-restoration storage still held3 draft rows and3 failed actions, all six exact. Ordinary startup applied the existing seven-day draft TTL: two empty comment/reply rows expired04:18Z before this turn; the empty message draft expired09:58Z during the fixture work. They were pruned on startup, leaving0 drafts/3 failed actions/0 mutations. An in-memory replay of the exact ce76 `recoveryStore.retainAccount` against the private pre-install checkpoint produces **exactly** the observed post-install journal SHA256 `2d1bd4a73f3e24b840f18dd4a73b6adcc507e5f94bfca283e086c244b20541f8`. All three unresolved action row hashes, account/session and push hashes are unchanged; final durable IndexedDB and working journal agree. See `expiry-reconciliation.json`, `ordinary-preinstall-storage.json`, `ordinary-final-storage.json` (each names its comparison baseline). No clear/logout/account switch or manual restoration of expired data occurred. The task does not claim all six initial rows remain.

The first ordinary-final helper expected only `/main/*`; the actual existing Profile route is `/profile/iamnaym0ri`, so that assertion stopped before any gesture. Its corrected allowed-route check and native Feed return are preserved separately. The copied storage verifier initially referenced an old evidence filename and stopped read-only; corrected baseline was explicit. These are harness failures, not product failures.

Full report paths:

/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/stage2/imac/cp09-ce76bc7f-review.md
/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/stage2/imac/cp09-iphone-proof-table.md
/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/stage2/imac/cp09-iphone-setting-delta.md
/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/stage2/imac/final-ios-source-20261027.md
/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/stage2/imac/cp09-ce76bc7f-evidence/
