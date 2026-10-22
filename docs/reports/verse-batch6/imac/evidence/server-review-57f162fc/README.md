# Independent server delta evidence

[Review](../../server-review-57f162fc.md). Exact head `57f162fc41105530a1fdb9e5e8ec4c86cdab6ab7`, base `a52c6cbf147ea9d5ea0eaeb9aab1c9db41107866`. C/I only. No phone, app build/install, production query/write, environment change or deploy.

## Reproduce safely

Archive the exact head into a disposable directory. The local review used `.b6-builds/server-review-57f162fc` under the managed checkout. Its root and backend `node_modules` link to the earlier review's unchanged locked dependencies; no install or dependency update. All 2111 backend/shared files match Git blobs. Tests write only in-memory stores. Product source is untouched; reviewer cases are generated in `review-probes/`.

Use Node22.23.3 with these **synthetic values**, never an operator `.env`:

```sh
export PATH=/Users/josh/.local/share/rora-relay/node-v22.23.3-darwin-x64/bin:$PATH
export DOTENV_CONFIG_PATH=/nonexistent/b6-review.env
export SUPABASE_URL=https://b6-review.invalid
export SUPABASE_SERVICE_ROLE_KEY=b6-review-not-real
export GOOGLE_VISION_API_KEY=b6-review-fake
```

From the snapshot:

- `backend-logic/node_modules/.bin/vitest run --root backend-logic tests/verseB6ReaderCreateReplay.test.mjs tests/verseB6ChannelHistoryAndGrants.test.mjs tests/verseB6MainSeamMute.test.mjs tests/verseB6MainSeamMuteEdit.test.mjs tests/verseB6ShowcaseOwnerDecisions.test.mjs` → `head-focused.txt`, 74/74.
- Same command with `tests/channelHubAuthorityHandlers.test.mjs tests/feedBatch2CommentProjection.test.mjs tests/feedBatch2ModerationProjection.test.mjs tests/feedBatch3CommentMutation.test.mjs tests/publicationGateEdits.test.mjs tests/verseB6CommandPanelOps.test.mjs tests/mainBatch4FirstGeneration.test.mjs tests/mainBatch5ShareAccess.test.mjs tests/readerDiscussionProjectionContract.test.mjs` → `head-regression.txt`,187/187.
- From any directory: `python3 /ABS/THIS-EVIDENCE/make-review-probes.py /ABS/HEAD-SNAPSHOT`. It reuses the committed a52 and a8 reviewer generators, imports current server seed fixtures and adds reviewer cases. Run Vitest `--root .` with the six exact generated files: `review-probes/reader-review.test.mjs`, `reports-review.test.mjs`, `setup-review.test.mjs`, `extra-verseB6ChannelHistoryAndGrants.test.mjs`, `extra-verseB6ShowcaseOwnerDecisions.test.mjs`, `grant-erasure-review.test.mjs` (all under `review-probes/`). `independent-probes.txt`:78 cases,77 pass/1 fail. The real invalid-byte expected400 is the failure.
- The final generator adds one more observed-defect case using actual `uploadToBucket`. It was run separately with `... vitest run --root . review-probes/reader-review.test.mjs -t 'actual uploadToBucket'`: `actual-upload-probe.txt`,1pass/33skipped. The full final generated collection consequently has79 cases; only this added case needed a delta execution. Do not describe all79 as one recorded run.
- `python3 make-negative-controls.py /ABS/HEAD-SNAPSHOT /ABS/BASE-SNAPSHOT`, then Vitest `--root .` against the four exact `review-probes-57fnegative/{verseB6ReaderCreateReplay,verseB6ChannelHistoryAndGrants,verseB6MainSeamMute,verseB6MainSeamMuteEdit}.test.mjs` paths from BASE. `base-negative-controls.txt`:24fail/31pass,55cases. Corresponding55 pass at head. This is a feature negative control, not whole-suite regression certification.
- `node scripts/checkLegalRelease.mjs` → `legal.txt`. Checker exits1 for exactly four inherited issues; no hash mismatch, activationAllowed=false. The shell's final `cat` returned0; the JSON is the substantive result.
- From backend, `node tests/verseB6ChannelGrants.pgproof.mjs` → `local-pg-prerequisite.txt`. Docker absent, ENOENT before container/network creation. Server's immutable eight-cell receipt and migration were independently read and hashed, **not executed locally**. No live fallback.

## What the extra cases establish

- Original SR6-01 pause/retry/resume, moderation read failure, receipt expiry/missing row, header alias, SR6-04 no-index/index-model overlap and report-read failure, SR6-05 density: carried or re-executed.
- SR6-06 original real-byte-validator probes: actual changed-byte stage conflict409 and expiry410 now pass; invalid-signature400 still fails. Second receipt read failure remains unknown503. The actual upload-wrapper trace independently confirms the signature failure's code survives unchanged into Reader.
- Q4: populated wall and separate public detail strip anonymous identity sentinels; failed card load also strips them; restricted works refuse.
- Q6: grant cannot bypass private room, absent membership, custom role lacking chat-write or foreign hierarchy.
- History:130 equal microsecond timestamps, insertion after page1, all original rows exactly once.
- SC-OP: expiry, missing committed row, disappeared image admission do not create another work.
- **Observed-defect assertions, not passes of the requirement:** grant erasure uses the actual manifest and a model of its per-column purge loop; it proves omitted actor cleanup, not a live or PostgreSQL purge. Cursor test shows `abc` passed to the model; the fixture does not validate UUID, so it reports200. Real PostgreSQL error/HTTP shape is inferred from the source UUID predicate, not executed here. Actual upload-wrapper test intentionally asserts the observed503; the separate acceptance probe asserts400 and fails.

## Initial harness limits retained

`independent-initial-harness.txt`: an extra custom-role fixture mistakenly used unsupported capability `verse.read`; the role was discarded by existing normalization and the ordinary member bundle applied. Corrected to supported `verse.resources.view`; grant role denial passes. This is not a product authorization defect. The independent invalid-signature failure was present in both runs and remains a product finding.

`base-negative-initial-harness.txt`: the import-rewriter initially handled double quotes only, leaving the single-quoted Main-edit imports unresolved. Also the new Showcase fixture lacks the old plain-insert RPC double, so its base pause case could not reach the pause and produced an unhandled rejection. None of those counts are used as feature evidence. Corrected quotes; narrowed the control to the four compatible Reader/Hub/Main suites. Current Showcase head tests/extra probes pass; whole-base comparison remains the server's separate receipt.

## Integrity

`source-verification.json` contains exact source/tree identities,2111 blob matches, unchanged dependency/helper/index blobs and hashes for the reviewed server artifacts and two new SQL files. `SHA256SUMS.txt` covers this evidence folder except itself. Only surplus terminal blank lines were trimmed from raw logs. Logs contain synthetic test identities, not production account state or credentials. No material was imported from old investigation product trees.
