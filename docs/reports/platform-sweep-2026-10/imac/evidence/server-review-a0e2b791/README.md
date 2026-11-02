# Independent review evidence

Exact source a0e2b791954248302678fa06d100cd6604259201; base 73bce26d5e376b37fd4cc7bfb8260de890df593e. Source extracted under `.b6-builds/server-review-a0e2b791/source`; no tracked backend edits. The directory contains no live credentials or personal data; fixture account/post IDs are synthetic.

- `artifacts.txt`: five validated input hashes, checked against fetched Git blobs.
- `check-bindings.py`, `bindings.json`: reproducible Git-blob checks for all bindings and the exact freeze change. Run from the managed repo with `python3 docs/reports/platform-sweep-2026-10/imac/evidence/server-review-a0e2b791/check-bindings.py`.
- `ci.json`: exact-head GitHub workflow results and narrow failure excerpts. No CI rerun was requested.
- `reviewer-extension.txt`: append to the exact source's `backend-logic/tests/heldPostReads.test.mjs` as `tests/reviewerHeldPostReads.test.mjs` in a disposable source snapshot. Changes test inputs/assertions only; does not replace the implementation. Run with the command below.
- `reviewer-fixtures.txt`: final run, 16 passing and three failing tests. The failures separately reproduce 734 on listBoards, getBoard and getSubAccountSavedPosts. No backend bytes were changed between the source suite and reviewer run.
- `reviewer-initial.txt`: initial reviewer run. The anonymous assertion was too strict for an existing public board endpoint and was corrected; the owner-removed failure remained and was expanded to all three paths. It is not an additional product finding.

From the snapshot's `backend-logic` directory:

```sh
DOTENV_CONFIG_PATH=/nonexistent/review.env SUPABASE_URL=http://127.0.0.1:9 SUPABASE_SERVICE_ROLE_KEY=fixture-not-real /Users/josh/.local/share/rora-relay/node-v22.23.3-darwin-x64/bin/node node_modules/vitest/vitest.mjs run tests/reviewerHeldPostReads.test.mjs --reporter=verbose
```

The original focused run used the same configuration and Vitest runner with `tests/heldPostReads.test.mjs tests/publicationGateEdits.test.mjs tests/cs6SendContract.test.mjs tests/profileMainPostsReviewStage.test.mjs`: 102/102 passed. Source tests double identity/RPC boundaries; these outputs prove fixture behavior, not production or phone behavior.
