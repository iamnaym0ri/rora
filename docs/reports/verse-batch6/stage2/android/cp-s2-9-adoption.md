# S2-9 governance adapter preparation

26 October 2026 UTC / 25 October laptop. Task `android-incorporate-server`, execution `android-mvojhjj9-olqaw`, input #821 `12855497-8df1-4af9-8c60-541c8d20c7cb`.

Client base: `4c74528cf5d9b8c6e1ac0395f2f84d4ea7a89986`. Consumed exact server `ee289ddcd7b880909931f262bf6bf01fd7dfef6e`, merged without conflicts. The full pushed successor SHA is in the handoff and context reference. All five supplied artifact hashes match. Backend and shared contract trees equal that server source; Android authored neither.

This is **client-progress for CP-04 preparation and CP-09 fixture coverage**, not a page-family round. The new browser-free `governanceContract.js` adapter is deliberately not imported by a runtime page yet. No JSX, CSS, existing runtime entrypoint, native file, Main file or freeze file changed. The A16 keeps ordinary product `3fdf8f52` for the owner's design review. No build, install, device operation or production access occurred.

## What is ready

| Request | Adapter/contract preparation | Remaining integration |
|---|---|---|
| R1 reports | Typed `MODERATION_REVIEW_REQUIRED` / `MODERATION_RESOLVE_REQUIRED` override generic `not_authorized` wording. Replay confirms the report decision, without claiming target removal. Duplicate filing names the existing queue entry. Unknown decision requires report **and target** reads and no automatic resend. | Gate Decide on resolve in CP-04 pages; connect recovery to the durable operation and actual target read. Current pages still have their prior review/resolve exposure gap. Resource removal/restore partial outcomes require CP-04 integration; a report replay is not target-effect proof. |
| R2 invites | Creation says “Link created. Copy it to share it”; only `inbox_emitted:true` says sent. `id`, `token_tail` and returned share URL are projected separately from the receipt. Raw token is discarded; list rows cannot manufacture a share URL. Unknown create directs list recovery with no automatic resend. | Connect transient URL only to intentional unified Share; never journal it. Re-read list, identify possible orphan without assuming a unique match, offer revoke by ID, then deliberate create. No page or auto-create behavior added. |
| R3 roles/history | Options use GET `/roles` labels and omit `recipeApplicable:false`; editing visible selections preserves hidden existing grants. Owner-only history adapter sends `subaccount_id`, limit 50 and caller cursor; returns `complete`, filter and next cursor. Denied tiers make zero calls. Failed, legacy/unfiltered or mismatched reads yield unavailable with `events:null`, never empty history. | Wire roster/member editor and explicit next-page action after design gate. Notes remain owner-only; stable role identity, write/reload and rank controls still need CP-04 pages. No authority descriptor copies changed. |
| R4 access | Existing `resolveChannelAccess` accepts published approval/decline replays with one PATCH (proved without modifying it). New receipt adapter recognizes replay. Withdrawal 404 remains unconfirmed until a successful fresh `recipeState.channel_grants` read proves absence; denied/missing/cached-failed reads cannot confirm. | Use the prepared helper in the owner page's recovery. Existing page pending-operation handling is unchanged this turn. No self-withdraw route or automatic replay added. |

## Showcase declaration and freeze preparation

`cp-s2-9-adoption-evidence/showcase-moderation-preparation.json` binds the proposed delta to S2-9: `gallery_showcase.recipes.showcase_wall.commandPanelCapabilities.moderation: false → true`, plus planned shared queue and member-report entries. The current frozen Showcase moderation row set is captured there. A flag alone does not create those provider rows.

Ship this only with CP-04: Android authors the shared provider/destination changes; server owns the catalog declaration, recipe-hash analysis and actual freeze reconciliation. The proposal names `moderation:queue` → `OPEN_COMMAND_PANEL {initialSection:"moderation",moderationPage:"reports"}` and `moderation:report-verse` → `OPEN_REPORT_TARGET_SHEET {target_type:"verse"}`. Queue read uses review, decisions use resolve, member report uses report capability and excludes owner self-report. Do not enable unrelated Hub controls. Include existing-manifest projection and all three Showcase layouts. Reader queue/member-entry deltas join the same round.

This JSON is a proposed semantic delta, **not generated after-change inventory bytes or an approved freeze request**. Rebind the eventual batched request to the latest server-source. Server must check definition-hash/drift consequences before applying. Current freeze remains source-equal to the consumed source; its prior 9603/9603 result carries, not rerun here.

## Verification

- **C:** five exact input artifact hashes; 27 new and one changed fixture copied byte-for-byte from the fetched commit into `tests/fixtures/verse-cp-s2-9`, with provenance. Not deployed.
- **I:** `node --test tests/contracts/verseCommandPanel.s2-9.test.mjs tests/contracts/verseCommandPanel.foundation.test.mjs tests/contracts/verseCommandPanel.cp-v1.test.mjs`: **97/97** (39 S2-9, 58 existing). Each of the 28 fixtures satisfies the existing result classification. Transport doubles prove no denied history fetch, bounded cursor read, no automatic resend, and replay acceptance. Pure recovery checks distinguish absent from unreadable grants.
- **I:** focused ESLint for the new adapter/test: exit 0. `git diff --check`: clean. No build warranted for an unconnected pure module.
- Initial test result **38/39** is retained. Its one failure was an incorrect typographic apostrophe in the new assertion; the real serializer's ASCII apostrophe was preserved and the assertion corrected. This is test-authoring evidence, not a product defect or renamed baseline failure.
- **C:** no changed file has an existing legal binding; no unrelated binding refreshed. `activationAllowed=false`. Backend legal changes came only from the exact server merge.
- **P2/D/O:** none new. No phone, database or owner acceptance claim. Server's 2737/2743 backend result (same six inherited), 38/38 disposable proof and other #821 results are attributed evidence, not rerun here. Prior client execution/Phase8 limits stay in the increment-1 report.

## Register and next work

CP-04/CP-09 and B6-2.08 remain in progress. CP04-CONTRACT-01 R1–R4 is **consumed at the preparation layer**. Canonical family rows LG-ALL-AUD-03, LG-ALL-mod-01/08, LG-ALL-members-04/05/09/10/11, LG-C-mod-02/03/05 and LG-C-recipe-04 gain scoped C/I references only; no complete row advances to reviewed/installed/accepted. Coordinator owns the register.

The design gate is pending. iMac round-parity and server round-contract on `4c74528c` take priority over CP-04 implementation. The prepared adapter is not a claim that the existing UI now consumes S2-9. iMac #818 reviewed the prior SR-D55-01 fallback delta; #821's SR-CE9-01 and governance repairs await their independent verdict. CP04-AUTH-ANALYTICS-01 stays reported for owner/coordinator disposition. Migrations remain unapplied; W-2 keeps one image until live receipt; W-3 deferred. No owner action needed for this checkpoint.

MAIN UI TOUCHED: none. VERSE DIRECTION: none this turn; accepted shell and schemes unchanged.

Skills used: Impeccable `08d5b470`, read as text only: `SKILL.md`/`operate`, `clarify` errors/permissions and success, `harden` errors/concurrency/permission states. They changed the adapter's typed refusal, link-created wording, unavailable-history and status-first recovery decisions. Artifact: `governanceContract.js`; validation: 39 focused tests. No UI edits or renders, so layout/typeset/native/craft-floor work was not invoked this turn. No launcher/hooks ran.

CONTEXT FILE: `docs/batch6/agent-context/android.md` at the handoff commit.

C:/rw/main-b4/docs/reports/verse-batch6/stage2/android/cp-s2-9-adoption.md
C:/rw/main-b4/docs/reports/verse-batch6/stage2/android/cp-s2-9-adoption-evidence/
C:/rw/main-b4/docs/batch6/agent-context/android.md
