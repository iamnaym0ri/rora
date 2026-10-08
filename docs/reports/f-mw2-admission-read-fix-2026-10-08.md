# F MW2 media admission status repair

The backend fix preserves “Checking media…” when a sender refreshes a conversation during an automatic media check. Genuine human holds retain “Awaiting review”. Conversation previews now retain moderation annotations and redactions, and omit previews the viewer cannot access.

**Status: implemented and tested; production release and phone confirmation pending.** Branch `server/f-mw2-admission-reads` starts directly from production `ae7211531cbbd0205b60b13a9c6245eec07c8f5f`. Implementation commit: `fd5c45e6`.

## Verified cause

The earlier device handoff correctly identified the missing owner admission fields but attributed the loss to absent stored metadata. The database already writes the marker into `moderation_subject_state.metadata.admission`. The batch repository method `getSubjectModerationMap` selected only subject ID, visibility, decision, reasons, and owner. It omitted the metadata, decision actor, and timestamps that `describeAdmission` uses. Earlier filter tests mocked the repository with complete rows, hiding the projection defect.

A read-only production check of existing test messages 287, 288, and 290 confirmed stored admission markers. Passing their rows through the original projection loses admission status; the repaired query preserves it. Those messages are now released, so the checking transition was reproduced in regression tests rather than by submitting new production media. Legacy held message 278 has no admission marker and remains an unchanged human-review case.

Two additional losses occurred in Main conversation previews. `getThreads` used the filtered IDs but returned the original messages, discarding annotations and redactions. `getThread` filtered the page but returned its preview separately without applying that filter.

## Changes

- `moderationArch/moderation/repository.js` includes metadata, decision actor, and timestamps in the existing batched query. The shared read filter already projects the allowed owner status and keeps raw metadata private. This repairs the same omission for Main DM, Look Into and Verse DM, Verse chat, and publication-gate feed annotations.
- `roraArch/services/messagingService.js` returns filtered preview objects. A preview outside an older page joins the same moderation batch, then stays outside the returned message page. Pagination and cursors are preserved.
- The bound messaging-service fingerprint in `shared/legal/release.json` is updated. All 306 bindings verify; legal activation remains false.

The patch adds no queries per message and requires no schema, environment, worker, website, or phone-build changes. Existing visibility decisions remain authoritative. It does not infer “checking” for legacy media without admission metadata.

## Verification

**93 tests passed across seven affected suites**, covering repository projection, Main service reads and sends, moderation filtering and unavailable-store behavior, pagination, Verse sends, and held-media decisions. The two legal guard tests also passed. JavaScript syntax and `git diff --check` passed.

Nineteen new regressions cover owner checking status and timestamps across the three message types, true human holds, refusal/redaction, automated versus human decisions, release, recipient isolation, legacy holds, batch behavior, feed publication gates, conversation previews, and older-page cursors. Before the fix, 17 of these assertions failed; the combined initial run was 17 failed and 32 passed. All now pass.

The existing `moderationSuppressionFailClosed` suite initially failed two cases on both the candidate and the unchanged server worktree: its fake database lacked the contact-boundary RPC. Its independent contact and lifecycle filters are now stubbed so the suite reaches the moderation failure it is designed to test. Its assertions were retained.

Evidence beside this report:

- `f-mw2-admission-read-fix-2026-10-08-evidence/vitest.json`: complete results for 93 passing tests.
- `f-mw2-admission-read-fix-2026-10-08-evidence/live-read-projection.json`: read-only comparison on existing production test fixtures, excluding message bodies and raw metadata.
- `f-mw2-admission-read-fix-2026-10-08-evidence/legal.json`: all 306 source bindings verified, activation unchanged.

## Release handoff

The guarded branch is a direct descendant of deployed main. Release the reviewed candidate to Railway `rora` and `push dispatcher`, keeping their source aligned, and advance main by fast-forward after checking that no newer remote work would be displaced. Preserve Railway autodeploy and all three Vercel Git guards. The worker and website do not need deployment.

Before release, agree that the affected device measurement window is clear and record current deployments and health. After release, verify the selected SHA, API dependencies, dispatcher status, and bounded logs. Android and iPhone can rerun the slow-video case on their existing C6-compatible builds: the initial response, conversation refresh, and preview should retain “Checking media…” until release; a real review hold must still say “Awaiting review”. Check recipient invisibility before release and normal delivery afterwards.

Rollback code remains the immediately preceding media-admission release `ae721153`; this patch has no migration or configuration rollback. This is not permission to roll back to the older publish-before-screening backend.

Deployment remains pending operator authorization under the repository rule: “Environment variables and deploys belong to the operator… If a task needs one, stop and ask.” No production deployment or configuration change was made while implementing this fix.

## Remaining readiness work

Phone confirmation of this fix remains open. Video-latency investigation, A4/A8/A9 acceptance, Android recipient push timing, the shared client integration batch, and the other beta gates from the 8 October orientation report remain separate work. This repair does not declare Main or beta ready.
