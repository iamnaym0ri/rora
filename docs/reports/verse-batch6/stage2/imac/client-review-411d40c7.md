# Client candidate 411d40c7 — changes required

27 October 2026. `imac-review-client / imac-mvqlbr9t-tgobz`, cause #1002. **CHANGES REQUIRED on `411d40c7490cbd5a4d65026f194eb1ff655f522c`: CP09-IOS-STATEMENT-01 remains P1.** A real-API-shaped Showcase entry opens the statement editor blank, and pressing unchanged Save sends an empty tagline. The candidate fixes same-entry reopening only for its synthetic `builder_config` shape.

This turn is **source and isolated fixture only**, as the coordinator directed: no app build, WDA, iPhone access, install, production access or real account action. The physical review runs once on the corrected candidate. Native ios-complete #1001 and server ios-review #1000 on FINAL95ae9d777 remain valid.

## Exact scope and carry

Fetched candidate411d40c7, product `eef4bf0f1933e2c3061ed1ff50a5eb33e940129f`, shared-client tree `2524d738b925f1babe3e8eabe29a84f7671587fe`, delta from `3c5c32d35f368bbf95f2248575de1f2f8c71b7c8`. All four supplied candidate artifact hashes match. Exactly five product files differ: ShowcaseHost, ShowcaseStatementEditor, commandPanelResourcesSection, commandPanelAudienceSections, commands/commandInformation. Backend, shared, Android and iOS trees are equal to3c5; native tree remains `3c19c1672ae73f92c270ef583e5d9100c39490c8`.

The six Back files are byte-identical to the preceding pre-review: Verse, commandPanelBlock, designStudioRuntimeHost, reader/useReaderRuntime, DesignStudioOverlay and DesignStudioRuntime. Carry their actual-callback7/7, source review and completed fixture build without rerun. **Their iPhone gestures did not pass previously**: XCTest prevented installation/input. That limitation carries too. Earlier ce76 and #950/#962 physical evidence, the normal OS50→67→50 twelve-page pass and separate CSS200, previous11/11 and28/28, legal349/four inherited issues/activationAllowed=false, and #977/#983 server review remain attributed to their exact sources. Nothing in this review closes their outstanding setting/tier/layout, auditory accessibility, second-device or usability gaps.

## P1 CP09-IOS-STATEMENT-01 — canonical initial value and fresh-entry return still wrong

Canonical IDs: **LG-S-recipe-02, CP07-SHOWCASE-LINKS-01**, setting134, CP-07/09. State remains **reproduced, P1**; the candidate's proposed source-fixed state is not supported for the real entry contract. Android owns the fix. No native or new backend contract change is required.

Source at candidate411d40c7:

- `ShowcaseHost.jsx:519` still reads `rawPayload.verse.builder_config.tagline ?? rawPayload.builder_config.tagline ?? ''` for statementValue.
- `ShowcaseLayoutParts.jsx:413` passes that model value directly to the statement editor.
- `ShowcaseStatementEditor.jsx:15` seeds a new durable draft from it; `:61` disables Save only when busy. `:27` creates the existing keyed request from `saved.text.trim()`; `:35` ignores the PATCH response body; `:42` passes the requested string to onSaved.
- `ShowcaseHost.jsx:422` then writes a local `builder_config` through applyVerseUpdate. This leaves the authoritative `manifest.builderSurface` unchanged and does not survive a fresh entry. `verseNav.jsx:910` can also merge a frozen builder_config supplied by another existing consumer; that must not win over the authoritative projection in this editor.

The backend at the unchanged final server source explains the correct contract. `verseService.js:8395` selects the canonical runtime projection, and `:8485` spreads it into entry. It adds owner/governance/member metadata, **not builder_config**. `templateCompiler/compiler.cjs:1294` carries the raw effective owner surface as `manifest.builderSurface`. For canonical config updates, `verseService.js:18927` commits Config Core/projection while preserving the frozen column, `:19007` re-reads the row, and `:19110` returns it. Thus the response's current value is `data.verse.compiled_payload.manifest.builderSurface.tagline`; `data.verse.builder_config` may be pre-cutover data. Server #1000 gives the same exact sources in its report at `5f452a8bc820c9087855b866aaf2851ad252ca22`; that report is copied with provenance in evidence. Its transactional D1/R1 proofs are carried, not rerun.

### Independent reproduction

[real-entry.test.mjs](client-review-411d40c7-evidence/real-entry.test.mjs) uses the actual backend compiler, whose entire tree is verified equal to411d40c7. Its synthetic valid Showcase projection has the real seven top-level projection keys, `manifest.builderSurface.tagline = "Current canonical statement"`, and no builder_config. It is nested as entry.verse; unrelated entry metadata is unnecessary to the tested expression. Candidate AST expressions, the full statement component function and its Save handler, host callback and real applyVerseUpdate execute with explicit React-hook, journal and memory-transport doubles. No HTTP, DOM, database or phone runs. This is **C/I fixture evidence**, not mounted React or installed proof.

| Correct-behaviour assertion | Observed candidate result | Result |
|---|---|---|
| Initial editor equals the canonical raw statement | Empty string | FAIL |
| Unchanged Save is disabled or sends no request | Enabled; one PATCH with `builder_config.tagline:""`, then “Statement saved” | FAIL |
| Confirmed compiled projection is consumed and survives a fresh entry | Local builder_config shows new text; manifest stays old; new entry with the new compiled projection opens blank | FAIL |
| Stale builder_config cannot override the canonical projection | Editor chooses `FROZEN PRE-CUTOVER` | FAIL |
| Raw blank remains blank rather than description fallback | Empty raw value remains empty | PASS |

Final independent suite: **1 pass / 4 failures**, retained verbatim. The original candidate suite was independently executed at exact411d40c7 and remains **5/5**. Its text/blank cases seed `verse.builder_config` and stub the PATCH with that same field; neither checks a real initial entry, unchanged Save, the compiled response, or a fresh entry without the synthetic field. Its green result therefore does not refute the P1. The first independent fixture used invalid privacy=`members`; the compiler rejected it before any product assertion. That setup failure is retained separately; corrected privacy=`public` is schema-valid. No failing product assertion was weakened or renamed PASS.

### Required correction, batched under this one finding

1. Seed the editor from **`rawPayload.verse.manifest.builderSurface.tagline`**, preserving raw empty string separately from the description-resolved runtime display. A frozen/stale builder_config must never override that value.
2. After a confirmed Save, use **the PATCH response's `data.verse.compiled_payload.manifest.builderSurface.tagline`**, or complete a fresh entry read, and update the existing authoritative projection. Never use response `verse.builder_config`. Keep the request's existing `builder_config` transport shape; that request field is valid and unchanged.
3. Disable/no-op an unchanged Save before creating a new operation. Preserve legitimate durable drafts, pending same-key recovery, status-first retry and uncertainty handling; a pending “Check and retry” is not an ordinary unchanged Save.
4. Replace/supplement the synthetic tests and phone fixture with a real-API-shaped entry **without builder_config** and a response containing **both a stale frozen column and the new compiled projection**. Prove nonempty initial value, no-op unchanged Save, edited Save → fresh entry → correct reopened editor, raw blank/description distinction, stale-column resistance and retained uncertain drafts/keys. Reconcile setting134 and the candidate report's unsupported source-fixed claims.

## Other candidate changes and remaining physical scope

**CP09-IOS-RESOURCE-ENTRY-01**, UX-ALL-resources-02/04 and LG-ALL-res-02/05: source and actual callbacks support the narrow correction. `openEdit` stores detail origin/scroll separately and resets the existing scroll owner to zero; closePage restores detail725 then original list410 in the supplied test. Busy/pending/dirty guards and transport remain unchanged; existing heading focus remains owned by CommandTaskPage. No additional source finding. Retain source-fixed with independent C/I evidence; iPhone heading/focus, keyboard, editor-to-detail/list return are still pending. A16 CSS130 captures remain Android-attributed proof.

**CP09-ABOUT-ACCESS-LABEL-01**, LG-ALL-AUD-02/UX-ALL-AUD-02: Reader CHAT_WRITE label becomes “Comment on Reader works” through the existing information adapter. Actual role-derived tests pass for Reader member, other recipes and visitor absence. Shared descriptors/authority remain unchanged; no fetch was added. No additional source finding. Source-fixed label only; full setting110 remains P-half as explicitly recorded.

The candidate proof supplement was checked: its three changed clauses retain request/authority/persistence distinctions and18 partial rows. Setting134's claimed real current-value/re-entry correction must now be revised to this reproduced P1; its A16 fixture evidence remains historical synthetic-shape evidence. No new whole-row or platform completion is inferred. The Back delta is unchanged; its prior source review and7/7 carry. After correction, one physical pass must cover that pending Studio/composer Back delta **and** the candidate's statement/resource/About changes. No rerun of unchanged historical evidence is requested.

SR-ADMINCONFIG-FROZEN-ECHO-01 remains the server's existing P3 proposed deferral from #1000. This client fix can use the current compiled response contract; do not expand the batch into an API echo change.

## Delivery and boundaries

Implemented: five candidate product changes by Android; no iMac product edit. Independently reviewed: scoped source/callbacks, with the P1 unresolved. Installed/observed: no new iPhone evidence this turn. Owner accepted: none. Unverified: physical corrected-candidate checks and carried CP09/live gaps. No new ios-source or native change is needed.

MAIN UI TOUCHED: none. VERSE DIRECTION: D7 current-value/accurate-result violation reproduced; D3/D8 source return/entry checks scoped, physical proof pending. Skills-used: Impeccable08d5b470 text-only harden/operate drove the real-data-shape and unchanged-action boundary; layout/adapt.native/ios kept the resource fix on its existing scroll owner. Previously verified kit123/123 carries. Validation: exact compiler fixture, AST callback tests and source-equality map. No launcher/hooks or phone skill execution.

CONTEXT FILE: `docs/batch6/agent-context/imac.md` at this review's pushed docs commit. Next: Android fixes the four clauses of STATEMENT-01 together and publishes a corrected candidate; the coordinator schedules one physical review on it. No owner action is needed to make the source correction.

/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/stage2/imac/client-review-411d40c7.md
/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/stage2/imac/client-review-411d40c7-evidence/real-entry-tests.txt
/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/stage2/imac/client-review-411d40c7-evidence/real-entry-observations.json
