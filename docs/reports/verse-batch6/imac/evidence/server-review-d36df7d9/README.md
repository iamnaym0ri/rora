# Independent d36df7d9 delta evidence

[Review](../../server-review-d36df7d9.md). C/I only. Exact head `d36df7d993a6b64a7e58c3225c0015088228b33f`, base `57f162fc41105530a1fdb9e5e8ec4c86cdab6ab7`. No phone, app build/install, production query/write, environment change or deploy.

## Source and safe test setup

The review used an exact Git archive in `/Users/josh/Projects/rora-main-b4/.b6-builds/server-review-d36df7d9`. Archived backend/shared/scripts and root package/lock files, then fetched the remaining exact source-bound legal files from the same commit. Root and backend node_modules link to the prior review's identical locked dependencies; no dependency install. `source-verification.json`:2112 backend/shared Git blob matches;349 legal binding matches; exact SQL hashes and captured authority definition MD5s; unchanged shared-client/iOS trees. No product file was edited. Reviewer cases live only under the scratch archive's `review-probes/`.

Use Node22.23.3 and these **synthetic values**, never an operator `.env`:

```sh
export PATH=/Users/josh/.local/share/rora-relay/node-v22.23.3-darwin-x64/bin:$PATH
export DOTENV_CONFIG_PATH=/nonexistent/b6-review.env
export SUPABASE_URL=https://b6-review.invalid
export SUPABASE_SERVICE_ROLE_KEY=b6-review-not-real
export GOOGLE_VISION_API_KEY=b6-review-fake
```

From the snapshot:

- `backend-logic/node_modules/.bin/vitest run --root backend-logic tests/verseB6ReaderUploadRefusals.test.mjs tests/verseB6ReaderCreateReplay.test.mjs tests/verseB6ChannelHistoryAndGrants.test.mjs` → `head-focused.txt`,61/61. Actual byte inspector/decoder executed; lifecycle/bucket and receipt storage are isolated.
- `python3 /ABS/THIS-EVIDENCE/make-review-probes.py /ABS/SNAPSHOT`. This chains the already committed57f/a52/a8 generators and updates the original acceptance assertions. Product source remains exact. Run `backend-logic/node_modules/.bin/vitest run --root . review-probes/reader-review.test.mjs review-probes/extra-verseB6ChannelHistoryAndGrants.test.mjs review-probes/grant-erasure-review.test.mjs` → `independent-probes.txt`, initial65cases:62pass/3calendarfail. Original actual-upload400, non-UUID400 and grant-erasure acceptance all pass.
- The final generator adds3 valid calendar controls and diagnostic JSON for the3 failures. A targeted run `... vitest run --root . review-probes/extra-verseB6ChannelHistoryAndGrants.test.mjs -t 'reviewer cursor malformed calendar|reviewer valid calendar'` → `calendar-boundaries.txt`:3pass/3fail/27skipped. Final generated full collection has68cases; no single68-case run is claimed. JSON records the exact invalid timestamp reaching the message model; this model accepts it and returns200. No PostgreSQL or real HTTP500 execution is claimed.
- A second fresh archive of57f in `.b6-builds/server-review-d36-control-57f` reused the same locks and a copy of those reviewer tests. Run the same three paths with `-t 'original actual uploadToBucket|original non-UUID|SR6-07 original'` → `base-negative-controls.txt`:all3fail/62skipped. Confirms the repaired original boundaries, not a wholesale base regression run.
- Initial regression selection mistakenly passed two Node-runner files to Vitest. `head-regression.txt` retains the two “No test suite found” harness errors and the valid `uploadBytes`5/5 result. Correct command from backend: `node --test tests/stagedMediaUpload.test.mjs tests/accountDeletionReauth.test.mjs` → `head-node-regression.txt`,11/11. These harness errors are not product failures.
- `node scripts/checkLegalRelease.mjs` → `legal.txt`,exit1:the same four inherited readiness flags, no missing/hash-mismatch source, activationAllowed=false.
- From backend: `node tests/verseB6ChannelGrants.pgproof.mjs --image=postgres:17` → `local-pg-prerequisite.txt`,Docker ENOENT before container/network creation. No live fallback. The server's9/9 PostgreSQL17.11 proof is independently inspected but **not locally executed**.

## Received server evidence, immutable provenance

Copied read-only via `git show d36df7d9:<path>`:

- `set10-2026-10-21.md` ← `docs/reports/verse-batch6/server/set10-2026-10-21.md`.
- `set10-tests.txt` ← `docs/reports/verse-batch6/server/evidence/set10-tests.txt`. Server's broader test/freeze claims remain attributed to server.
- `set10-grants-pgproof.json` ← `docs/reports/verse-batch6/server/evidence/set10-grants-pgproof.json`. Independently hashed against both current SQL files and captured function definitions. G7 is the captured live manifest loop with grants-table entries, not a full account purge.

`SHA256SUMS.txt` covers every evidence file except itself. Only surplus terminal blank lines were trimmed from local test logs; received server artifacts are byte-exact. Logs use synthetic identities, no production credentials. Main/iOS product trees, owner data and unrelated untracked files were untouched.
