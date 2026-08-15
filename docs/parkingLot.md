Reader Alternative Layouts — Discussion Projection Blocker Closure

Execution key: reader_discussion_projection_blocker_closure
Recommended executor: Codex Sol 5.6
Input authority: reader-alternative-layouts-deep-recon-report and its evidence directory
Current gate: RED / READER_LOGIC_NOT_STABLE
Required exit: GREEN / READER_LOGIC_STABLE_FOR_LAYOUT_DESIGN

1. Outcome

Close the one design-blocking contradiction found by the Reader alternative-layout recon:

Reader work metadata accepts and persists discussionEnabled;

the safe Reader metadata projection currently omits it;

production list/item projections consequently report discussion as disabled;

the production discussion path consequently returns READER_DISCUSSION_NOT_FOUND even for a work saved with discussion enabled;

browser participation fixtures manually inject the missing field, so their passing UI behavior does not prove production reachability.

Restore the already-sanctioned field through the real projection and service path, prove the production behavior end to end, and stop. This is a narrow logical closure, not a redesign and not an invitation to alter the Reader contract.

2. Governing constraints

Required

Treat current executable source and the active frozen Reader successor contract as authority.

Preserve editorial_journal.reader/1 and its current routes, data ownership, authority rules, visibility rules, lifecycle rules, Design Studio contract, presets, previews, controls, hashes, bindings, and sealed fleet behavior.

Preserve historical works that have no discussionEnabled field: they remain discussion-disabled.

Preserve the current rule that discussions are available only when the work explicitly enables them and its lifecycle/visibility permits access.

Keep the server authoritative. A client-supplied or fixture-supplied boolean is not proof of permission or availability.

Keep request counts bounded and introduce no per-work or per-comment N+1 reads.

Forbidden

No UI redesign or alternative-layout implementation.

No Creator layout selector or layout registry work.

No new endpoint, table, column, migration, role, permission vocabulary, or second metadata writer.

No Shape Contract successor, contract thaw, hash change, preset change, preview change, control change, token change, binding, sealing, or Design Studio registration change.

No change to comment threading semantics, moderation ownership, Resource Core, profile/subaccount contracts, presence, paging, drafts, or Work visibility.

Do not bundle R-02 through R-11 from the recon into this patch. Record them unchanged in the final report.

No commit, push, deploy, live database mutation, or production binding unless separately authorized by the owner.

3. Exact defect to verify before editing

The recon identified this production chain:

mergeReaderMetadata accepts/persists discussionEnabled.

projectReaderMetadata omits the field from the viewer-safe Reader projection.

Reader list/item/discussion service consumers interpret the missing field as false or unavailable.

The discussion service returns READER_DISCUSSION_NOT_FOUND for a work whose durable metadata enabled discussion.

The browser participation fixture supplies discussionEnabled directly, masking the projection defect.

Starting pointers from the recon—not substitutes for reading current HEAD:

backend-logic/verseArch/recipes/readerMetadata.js

backend-logic/verseArch/recipes/readerRuntimeService.js

backend-logic/tests/readerMetadataContract.mjs

backend-logic/tests/readerParticipationContract.mjs

Reader participation/closeout/responsive browser fixtures and specs

Recon evidence: discussion-projection-proof.json

Before any edit, trace and report the complete path from durable raw work metadata through normalization, safe projection, list projection, item projection, discussion authorization, HTTP result, frontend transport, runtime model, and discussion presentation. Confirm whether the line references in the recon still match current HEAD.

If current HEAD already differs materially, stop at Checkpoint A and explain the new truth rather than forcing the old diagnosis onto it.

4. Required implementation semantics

4.1 Safe projection

Add discussionEnabled to the intended viewer-safe Reader metadata projection.

Normalize it to the contract's boolean semantics; do not forward arbitrary truthy values or unknown metadata.

Unknown metadata keys remain dropped.

Absence or malformed historical data resolves deterministically to disabled.

The projection must not reveal moderation details, hidden work data, internal identifiers, or any additional metadata field.

4.2 Runtime and discussion behavior

Prove all of the following from real projected metadata:

Durable state

Projected state

Discussion result

explicitly enabled and viewer may read the active work

enabled

existing discussion surface/route is reachable, including a valid empty result

absent, malformed, or explicitly disabled

disabled

existing typed unavailable/not-found result; no discussion content loaded

archived work

governed by the existing archived-work rule

no accidental discussion exposure

private/member work without viewer access

no protected content projection

existing indistinguishable denial behavior

cross-Verse target

denied

no existence or metadata leak

Do not broaden who can read, comment, reply, moderate, delete, or manage a discussion. Do not let the projected boolean become an authority token; all existing server checks still run.

4.3 Fixture honesty

Retain UI fixtures where useful, but they must no longer be the only proof that an enabled discussion can exist.

Add a projection-aware service/contract proof beginning with raw persisted Reader metadata and ending at the real discussion service boundary.

Update any safe-key assertion that currently codifies the omission.

Ensure at least one test would fail again if projectReaderMetadata dropped discussionEnabled in the future.

5. Continuous execution with internal checkpoints

Execute continuously through all three phases. Pause only for a material contradiction, an authorization boundary, an unexpected migration/schema need, or an ownership conflict in the dirty worktree.

Phase A — reconfirm and plan

Read repository instructions and classify the dirty worktree before editing.

Read the deep recon report and discussion evidence.

Map every reader/writer/normalizer/projector/consumer for discussionEnabled.

Reproduce the defect on current HEAD with a minimal deterministic proof.

State the exact files to edit and why each is required.

Checkpoint A: continue automatically only if the defect is reproduced, the field is already sanctioned by the current Reader model, and no migration or contract thaw is needed.

Phase B — narrow closure

Correct the viewer-safe metadata projection.

Correct/update the exact metadata contract assertions.

Add the raw-metadata → projected work → discussion-service regression proof.

Make only the smallest consumer adjustment required if a current consumer mishandles an explicit projected boolean.

Preserve every unrelated behavior and frozen Design Studio artifact byte-for-byte where possible.

Checkpoint B: inspect the scoped diff. It must contain no layout, Creator, CSS, Shape Contract, preset, preview, control, registry, binding, or migration work.

Phase C — certification and handoff

Run the complete verification floor below, capture exact commands/results, and write the closure report. If any active test reveals a new production contradiction, fix it only when it is causally inside this narrow field path; otherwise classify and stop rather than expanding scope silently.

6. Required verification floor

At minimum, run the current repository equivalents of:

Backend and contract

readerMetadataContract.mjs

readerCanonicalRuntimeContract.mjs

readerParticipationContract.mjs

the new projection-aware discussion service regression test

any Reader route/service contract directly covering list, item, and discussion reads

syntax checks for every changed backend JS/MJS file

The regression matrix must explicitly prove:

raw discussionEnabled: true survives safe projection;

raw false/absent/malformed values resolve disabled;

unknown metadata keys are still dropped;

enabled work discussion is reachable through the real service path;

disabled work stays typed unavailable;

archived, unauthorized, and cross-Verse cases remain denied;

no duplicated query or N+1 behavior is introduced.

Frozen Reader and Design Studio integrity

active Reader successor Shape Contract suite;

Reader Design Studio certification suite;

default-binding policy and Apply-convergence tests relevant to Reader;

prove the frozen contract hash, 12-coordinate ledger, 8 surfaces, 6 presets, catalog registrations, fleet bindings, and sealing state are unchanged.

Frontend/browser

Reader participation browser suite;

Reader closeout browser suite;

Reader responsive/accessibility floor at the established targets;

any active Work/discussion/Focus test affected by the projected field;

targeted lint on changed frontend code, if any;

production frontend build.

Browser fixtures may still render deterministic data, but the final report must distinguish fixture presentation proof from the new production projection proof.

Diff and isolation

scoped git diff --check;

changed-file ownership ledger;

no unrelated dirty-path overwrite;

no Design Studio or layout artifacts changed;

no migration created or applied.

7. Exit gates

The execution is green only when all are true:

the omission is reproduced before the fix and impossible after it;

discussionEnabled is viewer-safe, strictly normalized, and carried by the real Reader projection;

enabled discussion is reachable through production service logic without fixture injection;

disabled/absent/malformed, archived, unauthorized, and cross-Verse cases retain their current safe behavior;

no authority is inferred from the client or from the boolean alone;

no frozen contract, preset, preview, control, token, hash, binding, or seal changed;

no migration or new persistence authority was introduced;

active Reader backend, browser, Design Studio, accessibility, and build floors pass;

the scoped diff contains only the narrow causal closure and its proofs.

Required final verdict:

GREEN / READER_LOGIC_STABLE_FOR_LAYOUT_DESIGN

If any gate fails, return:

BLOCKED / READER_ALTERNATIVE_LAYOUT_DESIGN_NOT_AUTHORIZED

and name the exact remaining contradiction.

8. Required final report

Create a concise but evidence-backed report containing:

baseline branch/HEAD and dirty-worktree ownership;

pre-fix reproduction and root cause;

exact safe-projection semantics after the fix;

exact files changed and why;

raw metadata → projection → list/item → discussion route proof;

authority/privacy/adversarial matrix;

request/query-count comparison;

frozen Reader Design Studio integrity proof;

commands and exact pass/fail totals;

fixed, partially proven, deferred, and unchanged recon findings;

migration/commit/push/deploy statement;

the final readiness verdict.

Do not rewrite the deep recon. Append this closure as the missing green gate. Once this report is green, the existing recon is detailed enough to go directly to Claude Design without another Reader recon pass.

Owner handoff after green

After this closure is green, stop. The next separate execution is Claude Design consuming:

the full Reader alternative-layout deep recon report and evidence;

current canonical Reader screenshots at all supplied states/viewports;

current repository access for live/source verification;

a dedicated design brief requesting two structurally distinct Reader layouts, two standalone interactive HTML specifications, and one implementation blueprint.

The alternative-layout implementation remains a later Opus phase. Layout selection remains a Creator/runtime concern, never a Design Studio control.