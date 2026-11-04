# Release 2.2.5 — readable board totals and Verse-card count truth

Task `server-fix-continue`, execution `server-mw1mdghm-bhqwu`, PLATFORM-SWEEP r3.
Base/input `f5685dfc8474eebe04de10aa78534e6f5ff75466`, server-work #1944
(`52428821-851b-42ec-a8b7-bc532a65f706`). Source is the commit containing this report.

## Outcome and register

PS-FUNC-API-088, PS-SEC-API-089, PS-SEC-API-090, PS-FUNC-API-091 and
PS-FUNC-API-092 are proposed **fixed-unverified**. This is a source/isolated
checkpoint, not an independent review, live privacy proof or installed result.
The existing C-PRIV071/734/735/736/737 live matrix remains open.

| ID | Failure reproduced against exact base | Result |
| --- | --- | --- |
| 088 | List total becomes preview length; Overview total counts hidden saves; detail total becomes page length and pages before visibility | One readable-entry total before preview/page cuts; consistent list, detail and Overview |
| 089 | Detail checks aliases absent from the model and skips private-persona gate | Stored owner/instance/account privacy checked before item reads; outsider denied, owner admitted |
| 090 | A successful save returns other saved held content without reader authority | Save summary uses the existing complete reader/owner projection |
| 091 | Missing/malformed card RPC rows and missing predefined counts become fabricated zeros | Existing503 unknown-snapshot response; real zero preserved |
| 092 | Optional summary read throws after save commit | Successful save retained; board:null/boardUnavailable:true, no write retry |

## Implementation and authority

`verseModel.listProfileBoards` and `getBoardDetail` accept the reader callback
from their existing services. The same authority applies to all candidates before
counting or slicing: visibility/membership, moderation, lifecycle, contact,
account privacy, then the existing author rendering. Owning a board does not
confer ownership of its saved posts. Authors retain their own held posts and
redacted removal notices; other authors' unreadable posts contribute neither
items nor counts. No checks or headers were removed.

The old preview-only filters in `verseService` and `subaccountContentService`
are replaced by that callback. Every production call site was checked: native
list/detail, Main Overview, internal Post Focus board lookup, and the post-save
summary. Private boards are excluded before loading their items for outsiders.
Detail uses an authorization callback against the stored owner rather than a
response-field alias. The save model's existing ownership/write guard remains;
only its optional postcommit read is caught. Its result is rendered through the
same reader callback. If the read fails, no board or content is returned.

Board items use500-row reads with a stable id tie-break. Post fetches and the
reader callback each use400-entry batches so PostgREST defaults do not silently
truncate posts, distinct owners or settings. At the existing persona-reader
budget of5000 items per request, a further row means all affected returned board
totals are null with countsUnavailable:true. A readable prefix may still render;
an offset beyond a capped readable prefix returns503, never an empty-page claim.
These are bounded reads, not a new discovery system or a transaction snapshot.
Concurrent edits can still change subsequent pages. The budget is shared across
the board list request; clients must not interpret null/empty prefix as a zero
or an end-of-board proof. No raw hidden-item count is exposed.

Verse cards retain their separate Verse identity and `items[].stats` contract.
The existing SQL source (`2026-08-24_profile_verse_engagement.sql`) returns a row
per existing requested Verse, count(*) integer values and an EXISTS boolean.
Node now rejects incomplete/duplicate/invalid rows and invalid predefined like
head counts. The existing GET returns503/verse_engagement_unavailable and
Retry-After:3. The next quiet read can recover; it never retries a mutation.
Comment/share totals already use this authorized read: no new ACK fields or
endpoint are required. This does not change the persisted card count definition.

## Contract and Android input

Walkthrough `.13` adds only `counts.boardReadTotals` and `counts.verseCardRead`
to `.12`; all other sections and the67 existing examples are preserved. Seven
new desired examples bring the fixture count to74. These examples are contract
examples, not runtime proof. Android consumes nullable itemCount and optional
boardUnavailable; retains known counts on unavailable reads; treats true0 as
valid; and refreshes GETs without resending saves or like toggles.

Android #1942 and #1943 were read together once. Exact Android commit
`505a9c78b4b37c39a21739ff72c54f826c4144aa` was fetched. Its count-request carry
and progress are incorporated; shared client/native files remain untouched.
Eight intermediate binding mismatches are Android's carried state; its files
are not final, so no intermediate fold was performed. Only the two changed
server bindings (verseModel/verseService) were refreshed;357 are valid locally.
activationAllowed remainsfalse. The shared contract/fixtures are reviewable
now; complete server-source follows the remaining package work.

## Verification and reproducibility

All tests run with the existing sanitized `release-2-2-5-media/run-tests.mjs`
runner: env files blocked, inert synthetic credentials, isolated IO. No provider,
production HTTP/SQL, user email, phone action or build was used.

| Evidence | Result |
| --- | --- |
| validated-inputs.json |13/13 supplied base artifacts match fetched commit; initial worktree clean and push dry-run passed |
| baseline.txt | Initial regressions against base:29fail/121pass |
| baseline.config.mjs + baseline-final.txt | Vite loads exact fetched base bytes in memory, without overwriting source:39fail/124pass; includes save disclosure and committed-summary negative controls |
| authority-window-baseline.txt | Intermediate patch undercounts1001 distinct owners as1000; one focused negative control, corrected by400-entry authority batches |
| vitest.txt |285/285 tests in5files,48new cases; actual handlers/model/reader filters with isolated mutation/DB seams |
| contracts.txt |13/13 probes,74 desired examples |
| checks.txt | Input hashes, two bindings/357valid, preserved contract sections/examples, registry, source syntax and guards |
| secrets.txt | Scoped changed-file scan; no findings |
| legal-readiness.json | Same four inherited readiness issues; no activation |

Focused command:

```sh
node docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-5-media/run-tests.mjs backend-logic/tests/heldPostReads.test.mjs backend-logic/tests/mainBatch5R2VerseEngagement.test.mjs backend-logic/tests/publicationGateEdits.test.mjs backend-logic/tests/verseB6ReaderCreateReplay.test.mjs backend-logic/tests/walkthrough225Overview.test.mjs
```

The exact-base control uses the same sanitized runner with `--script`, the
existing Vitest entry point, and `--config .../release-2-2-5-board-counts/baseline.config.mjs`.
It covers the163-case checkpoint; the final distinct-owner test was added after
that control and has its own failing evidence above. The unchanged116 tests in
the two directly edited suites and121 touched-surface cases carry in the final
285 total. One new HTTP recovery assertion initially expected top-level counts;
it was corrected to the unchanged `items[].stats` response shape, not product code.

## Release entry and remaining limits

Include these four backend source files and two legal binding hashes in the
combined owner-granted release. No migration, configuration, dependency, portal
build or environment change is needed for this chunk. Check deployed signed-in
board list/detail/Overview/save results for readable totals and privacy, then
quiet Verse-card count recovery. No production grant is requested in this turn.
Rollback is the reviewed prior backend source through the operator release
procedure; there are no data/schema changes from this chunk.

Remaining, in order: whole-Verse **content** aggregates (`countVersePosts`,
`sumVersePostLikes`, public preview and owner Control Overview metrics), then
PS-MON-API-061 completion-route logging; call UI server needs and the next E2EE
step OFF last. These content aggregates differ from completed Verse-card
engagement counts. The old carried aggregate P3 is not closed here.061's request
ID support already exists; matched route capture at completion remains. No
repeated portal work, W09 expansion or early phone parity. C-PRIV live checks,
www hosting correction, Play signing key, combined release and final phone
parity remain as previously recorded.

MAIN UI TOUCHED: none (backend data/authority only).
SWEEP-SOCIAL ledger delta:0; no reversal needed. Phone and preservation state unchanged.
Skills used: none applicable. No subagents. No main/prod-pin push, production
read/write, deploy, variable change or user email. Three deploy guards remainfalse.

Report: /home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/release-2-2-5-board-counts.md
Context: /home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/context.md
Contract: /home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/contracts/walkthrough-225-contract.json
Evidence: /home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-5-board-counts/
