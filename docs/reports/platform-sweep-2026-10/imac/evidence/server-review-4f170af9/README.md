# Independent review evidence: 4f170af9

Only delta 9c0e35bd..4f170af9, R3/725, R4/726 and the three Android binding
entries. No phone, live or production evidence. Source snapshots are local
Git archives under `.b6-builds/review-4f170af9` and `review-9c0e35bd`; no product
file in the managed branch was changed. Tests use synthetic data and loopback
services only. Paths in the reviewer fixtures intentionally pin those snapshots.

- `source-checks.json`: supplied artifact hashes, complete diff inventory,
  comment-only migration check, unchanged trees, 17/17 Android request hashes,
  server-only three mismatches, virtual composition 349/349, legal/deploy guards.
- `focused-vitest.txt`: exact candidate room authority10, retry9, Hub lookup12.
- `reviewer-vitest.txt`: real moderation filter/status plus Hub lookup, 3/3.
  `room-redaction-result.json` preserves removed notice and admission metadata.
  `hub-rollout-result.json` is the real lookup's legacy-absence response.
- `negative-vitest.txt`: same safety assertions against 9c0e35bd, expected
  two failures; previously corrected post-migration case remains passing.
- `hubReceiptTombstones-pg18.txt`: candidate database proof, 9/9.
- `hub-rollout-api-pg18.txt`: independent exact migration and real-API rollout;
  deleted-before-migration and never-sent keys unknown; recovery writes0.
- `hub-rollout-baseline-pg18.txt`: negative control swaps only the lookup to
  9c0e35bd; old permission recreates one message. Its PASS means the expected
  unsafe baseline was reproduced, not that the old behavior is accepted.
- `ci.json`: final exact-head GitHub checks. Both legal and frontend fail for
  the same three binding mismatches. Only the named legal job was exempted.
  The two `ci-*-excerpt.txt` files contain just the pertinent failure lines.
- `dependency-environment.json`: cached local dependency differences. Local
  tests are not an exact-lock installation claim; CI is separate.

Invocation patterns, with Node22.23.3 at
`/Users/josh/.local/share/rora-relay/node-v22.23.3-darwin-x64/bin/node`:

1. In snapshot backend-logic, run `node node_modules/vitest/vitest.mjs run
   tests/cs6RoomStatusAuthority.test.mjs tests/cs6RoomRetry.test.mjs
   tests/cs6HubReceiptLookup.test.mjs`.
2. In this evidence directory run `node node_modules/vitest/vitest.mjs run
   --config vitest.config.mjs`; repeat in `negative-baseline` (expected exit1).
3. Run `node --experimental-test-module-mocks pgproof-local.mjs
   /Users/josh/Projects/rora-main-b4/.b6-builds/review-4f170af9/backend-logic
   hubReceiptTombstones`; substitute `hubRollout` for the independent proof and
   add `baseline` after that argument for the old-source control.

The temporary node_modules links are removed from this report directory before
commit; dependencies remain in the existing ignored cache. The PG adapter
replaces only cluster startup, uses local PG18.4, and stops/removes its clusters.
No production credentials are loaded. Log trailing whitespace is normalized
for Git; result text is otherwise retained. No application build was run.
