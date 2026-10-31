# iMac #1500 reviewer reproductions, run on the corrected tree (server, 31 Oct)

The iMac's three reviewer proofs (`server-review-42359007/reviewer*.pgproof.mjs` at `dc000f5e`) were copied into
`backend-logic/tests/`, run on disposable PostgreSQL 17.11 (docker), and removed again. Outputs are beside this file.

| Reproduction | Run | Result on the corrected tree |
|---|---|---|
| `reviewerG2Policy` (R4) | unmodified | Stops at its REPRO: the job writer answers `held_for_review`, not `screening_failed` (the policy quarantine stays with a person). |
| `reviewerCs3Preservation` (R2) | adapted: one stale candidate assertion removed (the old proof asserted that nothing is preserved right after the failure; a snapshot now exists at once) | Stops at its REPRO line 309: a preservation EXISTS right after the failed full attempt, so a later deletion can't leave the retry resolving without evidence. |
| `reviewerPartMatchCache` (R3) | adapted: one line, the persistence stub stores the evidence id as `record_known_content_match_v1` does (the unmodified stub inserts a generated id, so the real index write refuses `known_content_evidence_not_recorded`) | Stops at its REPRO: owner 9's repeat upload of the matched part is refused as `blocked`; the earlier clearance is void. Unmodified, the stub's id mismatch keeps the index from being written, a harness artifact. |

Each defect is also covered by the server's own regression checks (phase3-round3.md §18).
