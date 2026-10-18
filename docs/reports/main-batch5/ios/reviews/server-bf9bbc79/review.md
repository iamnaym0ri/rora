# MAIN-B5 first server-source review — changes required

Reviewed source: **`bf9bbc795d5a92be0d9eaa59d7c57f0f16b64b16`**, fetched from `origin/server/main-batch5`. Compared with `ce477fc694f2805db541b2a8eec67dae869cd584`. Reviewed on 2026-10-17 by the iMac agent, task `imac-review-server`, execution `imac-mvd2qxmc-kdxte`.

**Verdict: changes-required.** Four functional findings need resolution before this source passes review. The migration is also accompanied by an inaccurate lock-duration comment. This review covers the first contract set, not the server's still-pending units or a release candidate.

## Findings

### R4 — P1: excluded outreach drafts still produce a post packet

**C5-9.3 / B5-09.16 authorization groundwork and preservation.** In [contentDeliveryService.js, lines 340–360](https://github.com/iamnaym0ri/rora/blob/bf9bbc795d5a92be0d9eaa59d7c57f0f16b64b16/backend-logic/roraArch/services/contentDeliveryService.js#L340), `outreachDraftGuard.filterRows` removes a Verse from `verseRowsById`, but its post remains in `posts: [row]`. The packet builder therefore emits the post's content without its Verse metadata. The new endpoint returns `200 access: member` even though the guard excluded the Verse.

**Reproduction:** the real outreach guard is enabled with fixture Verse 303 in its excluded coordinates. A fixture member requests `/feed/posts/3460/packet`; the guard excludes the Verse, but the response still contains `PUBLIC WORK`. The test uses the real guard policy, real packet handler and read rule, with isolated table rows. The existing Joined feed explicitly drops seats for excluded Verses before reading their posts (`contentDeliveryService.js:135–145`); this endpoint does not preserve that behavior.

**Required correction:** make exclusion gate the entire packet, with an unavailable response and no content. Preserve the guard's owner fallback too: the new Verse select at line 346 omits `owner_user_id`, which the real guard needs when its coordinate lookup fails. Include tests for a known excluded Verse and failed-coordinate operator fallback, covering both member and non-member entry paths. Do not modify the Verse-lane guard; fix its use in Main.

### R1 — P2: failure-report deduplication is not atomic

**C5-1.5 / B5-01.5.** [moderationController.js:137](https://github.com/iamnaym0ri/rora/blob/bf9bbc795d5a92be0d9eaa59d7c57f0f16b64b16/backend-logic/moderationArch/moderationController.js#L137) awaits `findFailureReport` and then calls `submitBugReport` separately. [bugReportService.js:117](https://github.com/iamnaym0ri/rora/blob/bf9bbc795d5a92be0d9eaa59d7c57f0f16b64b16/backend-logic/moderationArch/bugReport/bugReportService.js#L117) is a JSON containment lookup; the insert does not atomically claim the operation key. This source supplies no uniqueness/claim mechanism for that key. The serial second-tap test cannot establish the promised one-report guarantee.

**Reproduction:** pause both lookups after they snapshot the empty fixture table, then release both requests. Both return `201`, with different report IDs, two report rows and four initial event rows for the same account and operation ID. Only the database scheduling is controlled; the controller, schema and service are real.

**Required correction:** enforce one report per account/operation at the durable write boundary and return the existing report for a concurrent duplicate or uncertain retry. Cover the two-request race and event count. A process-local lock alone is insufficient across instances/restarts. Any schema step remains subject to the owner's release authorization; none was applied in this review.

### R2 — P2: a stale Remove overrides an already completed Keep

**C5-6.3 / B5-06.5.** The initial undecided check in [privilegeRouter.js:1826](https://github.com/iamnaym0ri/rora/blob/bf9bbc795d5a92be0d9eaa59d7c57f0f16b64b16/backend-logic/moderationArch/privilege/privilegeRouter.js#L1826) is separated from the removal. At [line 1875](https://github.com/iamnaym0ri/rora/blob/bf9bbc795d5a92be0d9eaa59d7c57f0f16b64b16/backend-logic/moderationArch/privilege/privilegeRouter.js#L1875), content is removed before `decideReports` conditionally updates undecided reports. An empty update result does not stop or reverse the removal.

**Reproduction:** pause a Remove after its initial open-report read. Complete a Keep for the same report, then resume Remove. Both answer `200`; the final content state is `removed`, while the report remains `resolved_no_action`. Remove returns `{ decision: "remove", report: { status: "resolved_no_action" }, resolvedReportIds: [] }`. This conflicts with both the completed Keep and the endpoint's promise to refuse an already decided report.

**Required correction:** serialize/claim the report decision together with the guarded content action so the losing request cannot perform removal from a stale read. Preserve child-safety/admission guards, record the winning decision, and cover keep/remove races. Merely checking `resolved.length` after removal would detect the problem too late.

### R3 — P2: private-author rejection disappears for a no-seat recipient

**C5-9.1/9.2.** The published contract explicitly retains `403 share_recipient_post_access_denied` for a private author's post. [mainPostAccess.js:375–392](https://github.com/iamnaym0ri/rora/blob/bf9bbc795d5a92be0d9eaa59d7c57f0f16b64b16/backend-logic/roraArch/services/mainPostAccess.js#L375) discards `decision.reason === author_private` when the viewer has no seat and the Verse is public, returning `joinable` instead. [feedInteractionService.js:645–655](https://github.com/iamnaym0ri/rora/blob/bf9bbc795d5a92be0d9eaa59d7c57f0f16b64b16/backend-logic/roraArch/services/feedInteractionService.js#L645) rejects that reason only on an unavailable position, so this recipient passes the send gate.

**Reproduction:** make the fixture author's persona private, with a public post in a public Verse. A seated viewer without mutual-follow access receives `unavailable/author_private`; a viewer without a seat receives `joinable`, with the reason discarded. The existing send tests prove joinable positions are accepted. The resulting no-seat card contains no post text, so this finding is an authorization/contract inconsistency, **not a demonstrated text/media leak**.

**Required correction:** retain the promised private-author refusal independently of seat state. Add a test using the real access resolver across the send boundary, not just a mocked `unavailable/author_private` return. Preserve the ordinary public-Verse join prompt for otherwise eligible non-members.

### R5 — P3 release note: exclusive lock lasts through validation

The comment at [report_reason_categories.sql:39](https://github.com/iamnaym0ri/rora/blob/bf9bbc795d5a92be0d9eaa59d7c57f0f16b64b16/backend-logic/scripts/sql/MAIN_B5_2026-10-17_report_reason_categories.sql#L39) says the exclusive-lock window covers only the catalog change. DROP/ADD/VALIDATE execute in one transaction; the exclusive lock is retained until COMMIT. The isolated lock observation confirms `AccessExclusiveLock` is still held after VALIDATE.

Correct the comment and release proposal to state the actual blocking window, or restructure validation into a later transaction while preserving the CHECK enforcement. The published live baseline reports only one open report, not a total table size; this review does not claim a measured production pause. The widening and rollback semantics themselves passed the independent SQL checks.

## Passed boundaries and verification

- **Existing isolated suites: 135/135, eight files.** `mainBatch5BugReport`, `mainBatch5Reports`, `mainBatch5ShareAccess`, `mainBatch5ShareSend`, `profileVerseCommentVisibility`, `feedBatch3Share`, `feedBatch3ShareProjection`, `privilegePortalRouteAllowlist`. [Log](existing-tests.txt).
- **Additional checks: 6/6, three generated fixture suites.** Four intentionally assert the bad behavior above, establishing reproduction rather than a fix. Two controls confirm locked cards strip old body/text/media/attachments and that private, archived, mature-for-ineligible-viewer and prohibited posts return no packet. [Log](reproductions.txt), [runner](run-reproductions.mjs), [bug race](bug-race.append.mjs), [moderation race](report-race.append.mjs), [share/packet cases](share-boundaries.append.mjs).
- **Portal production mount: 10/10.** [Log](portal-mount.txt). UUID report routes and `decide` are permitted by the changed allowlist; session, permission and CSRF checks remain in the router. Remove/keep retains the existing removal/child-safety guard path in the sequential cases. The new portal confirmation catches failures and keeps the operator's input.
- **SQL: 7/7 independent checks plus lock observation**, using the exact source proof with only its disposable-cluster bootstrap replaced. Local PostgreSQL **18.4**, not the server's 17.6 runtime; server's published 17.6 evidence remains complementary, not replaced. New codes accepted, unknown codes refused, previous rows/ACL/RLS/index preserved, validated CHECK, rerun, guarded rollback and safe rollback verified. [Log](pg-proof.txt), [runner](run-pg-proof.mjs). No production SQL ran.
- **Failure diagnostics:** the new `failure` object is strict and limits fields to tokens, enumerations, numbers and a timestamp. Unknown content fields are rejected. Existing explicitly typed bug-report prose remains allowed; automatic attachment of member content is not introduced by this source.
- **Share privacy:** member content is reconstructed from an authorized current read. Public-Verse members-only posts yield identity/join data without post content to a non-member. Invite-only locks strip post/Verse IDs, slug, title, media and text, including stale stored snapshots. First-generation protection relies on the existing invite-only catalog state; Aesthetic's later public/catalog change still needs review with that future source.
- **Packet admission:** route requires authentication, validates numeric safe IDs, sets private/no-store, uses the existing moderation/age/read rules and applies packet moderation. Main post IDs and missing posts return unavailable. R4 is the identified gap in exclusion parity.
- **Author identity:** Profile previews/list/create/edit use the Verse owner's account ID; Joined comment projection requires the post author's account and persona with an eligible persona. No display-name inference was introduced.
- **Legal bindings:** exact-source check has only the four inherited readiness issues (`release_prerequisites_unresolved`, `terms_selection_mismatch`, `privacy_selection_mismatch`, `release_evidence_incomplete`), with `activationAllowed=false`. No new source-binding mismatch. [Output](legal.txt).

## Reproduction and limits

Use a clean disposable checkout of the exact reviewed commit and its locked backend dependencies. Run the selected Vitest files with `SUPABASE_URL=http://127.0.0.1:9`, an inert fixture key and `NODE_ENV=test`; no production environment file is used. Then run:

```sh
node run-reproductions.mjs /absolute/path/to/bf9bbc79-checkout
node run-pg-proof.mjs /absolute/path/to/bf9bbc79-checkout
```

The runners verify the source SHA and remove their generated untracked fixture files. The PostgreSQL runner uses `embedded-postgres` already in the lockfile; after `npm ci --ignore-scripts` its Darwin package needs its shipped `scripts/hydrate-symlinks.js` postinstall step. The first local init attempt failed because those symlinks were missing; after hydrating them, the isolated proof passed and the temporary cluster was stopped and deleted. Docker/psql are not installed on this host. Existing suite logs contain expected injected-error messages; the exit status and summary establish the result.

Source diff review included backend, admin portal, SQL, contracts and legal bindings. The exact-source checkout remained unchanged after fixture cleanup. No iPhone build/install, production read/write, real social action, service restart or environment change was performed. No browser/device rendering claim is made for the admin UI. The four functional findings remain unfixed here because the server owns their implementation. Public link/AASA/domain contracts and the other explicitly deferred server units are not part of this source and are not approved by this review.

**VERSE-LANE FILES TOUCHED:** none. Existing Verse read policies and outreach guard were inspected as dependencies only; no Verse files were edited.

**VERSE-LANE CONTACT:** none. No Verse-lane branch, commit or worktree was used. The newly created review checkout was pinned exclusively to the validated B5 server-source.

**Next:** server corrects R1–R4, addresses R5 in the release material, includes regression evidence, and publishes a new bundled server-source for exact-commit re-review. Device work remains independently blocked on the previously recorded UI Automation prerequisite.
