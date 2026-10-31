# Evidence — correction review 211f625c

Exact source `211f625cf82ed388067048712da408b7095310f4`; delta base
`42359007926f07ca86b299a140215aa0233d053f` (#1500).
Read `../../server-review-211f625c.md` for the changes-required verdict.

| Evidence | Result and scope |
|---|---|
| `source-integrity.json` | Five supplied artifact hashes; changed files and six SQL/rollback hashes; 349/349 bindings against exact android 41743f16; zero changed bound files; activation false; three false deployment guards. |
| `childSafetyCs6VerdictCache-pg.txt` | Unmodified candidate proof, 9/9. |
| `cs3ConversationPreservation-pg.txt` | Unmodified candidate proof, 19/19. |
| `cs6ScreeningFailed-pg.txt` | Unmodified candidate proof, 10/10. |
| `reviewerCs3Preservation.*`, `reviewerPartMatchCache.*`, `reviewerG2Policy.*` | Previous reproductions stop at their defect assertions: snapshot exists, single matched part is blocked, policy hold remains reviewable. CS3 removes the documented stale earlier assertion; cache stub stores the evidence id as production does. Otherwise unchanged; these are expected nonzero negative controls, not passing suites. |
| `reviewerPartMatchIndexFailure.pgproof.mjs`, `reviewerPartMatchIndexFailure-sql-pg.txt` | New R3-A: actual SQL index INSERT failure, then healthy reads. Recorded evidence + retained bucket operation; digest invisible to cache; old clearance reused. 9/9 assertions including reproduction. Storage/provider/extractor/match-record projection are stubs; stage/handler/sealing/index/cache are real candidate code. |
| `reviewerPartMatchIndexFailure-pg.txt` | Earlier experiment injecting the RPC error instead of the actual SQL error. Final script and deciding receipt are the SQL-fault version above. |
| `reviewerPartMatchSecondPart.*` | New R3-B: two parts match in one completed batch, first alone indexed, second reused. No injected database failure. 9/9 assertions including reproduction. |
| `reviewer-pdf-inventory.mjs`, `pdf-inventory.txt`, `benign-pdf/` | Three prior benign PDF fixtures now each inventory one image and decode the exact original JPEG. Does not require or claim PDFium execution. |
| `focused-vitest.txt`, `focused-vitest-final.txt`, `reportReasons-vitest.txt` | Initial partial source extraction missed test inputs; no completed test failed. After hydration: five files 187 passed, then the remaining contract file 6 passed. Total 193 distinct checks. No whole-suite claim. |
| `freeze-combined.txt` | Exact candidate backend and android 41743f16 frontend, 9813/9813. Contract execution, not a build/install. |
| `pgproof-local.mjs` | Local adapter replaces only disposable cluster creation. Loopback PostgreSQL 18.4, stopped/removed in finally. |
| `sha256.json` | Evidence-file hashes, excluding the hash manifest itself. |

The original source extraction is under
`.b6-builds/platform-sweep-review-211f625c/source/` in the managed worktree.
It is not a consumable source. Candidate source was extracted with `git archive`;
the combined freeze uses only android's exact frontend subtree. Existing cached
dependencies are symlinked locally and are not an exact-lock installation.
PDFium and music-metadata remain unavailable locally; the author's 36/36 real
worker proofs carry with that limit. No dependencies were installed.

To run the SQL checks, copy the review scripts to the candidate extraction's
`backend-logic/tests/` directory, leaving product source unchanged, then use:

```sh
NODE=/Users/josh/.local/share/rora-relay/node-v22.23.3-darwin-x64/bin/node
SRC=/Users/josh/Projects/rora-main-b4/.b6-builds/platform-sweep-review-211f625c/source/backend-logic
EVIDENCE=/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/evidence/server-review-211f625c
"$NODE" --experimental-test-module-mocks "$EVIDENCE/pgproof-local.mjs" "$SRC" childSafetyCs6VerdictCache
"$NODE" --experimental-test-module-mocks "$EVIDENCE/pgproof-local.mjs" "$SRC" cs3ConversationPreservation
"$NODE" --experimental-test-module-mocks "$EVIDENCE/pgproof-local.mjs" "$SRC" cs6ScreeningFailed
"$NODE" --experimental-test-module-mocks "$EVIDENCE/pgproof-local.mjs" "$SRC" reviewerPartMatchIndexFailure
"$NODE" --experimental-test-module-mocks "$EVIDENCE/pgproof-local.mjs" "$SRC" reviewerPartMatchSecondPart
```

Source checks use disposable fixture identities and generated colour squares.
No real report, vendor call, external reporting, phone action or production
write occurred. RSA keys are generated only for fixtures, never printed or saved.
Local role reads and rollback proofs do not certify live migration application.

/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/server-review-211f625c.md
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/evidence/server-review-211f625c
