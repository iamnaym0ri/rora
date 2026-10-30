# Evidence: the iMac's #1301 on `de0dae8a` (phase3-round2.md §32)

| File | What |
|---|---|
| `reviewerHeldTerminal.test.mjs`, `reviewerHeldTerminal.pgproof.mjs` | The iMac's fixtures, verbatim (e0988944). |
| `reviewer-vitest-on-new-tree.txt` | Unmodified memory fixture on this tree: 2/2 defect assertions fail (no longer hold). |
| `reviewerHeldTerminal.adapted.test.mjs`, `reviewer-vitest-adapted-on-new-tree.txt` | The same plus only the fence model (3-line diff): 2/2 no longer hold. |
| `reviewer-sql-unmodified-on-new-tree.txt` | Unmodified SQL fixture: stops at migration 11's new prerequisite. |
| `reviewerHeldTerminal.adapted.pgproof.mjs`, `reviewer-sql-adapted-on-new-tree.txt` | Plus the two minimal receipt tables: 2/2 no longer hold. |
| `prior-reviewer-fixtures-on-new-tree.txt` | #1278, #1289 and #1293 fixtures: 16/17 no longer hold. The 17th runs in a harness with no receipt model. |
| `reviewerHeldRelease-cdfc2419.adapted.test.mjs`, `prior-reviewer-release-adapted.txt` | That #1289 file with the receipt trigger and fence modelled: 5/5 no longer hold. |
| `adapted-reviewerHeldSql-1301.pgproof.mjs`, `prior-reviewer-heldsql-adapted.txt` | #1278 SQL fixture re-adapted (prerequisite tables): H4 refused, D-066 store works. |
| `negative-control-de0dae8a-vitest.txt`, `negative-control-de0dae8a-pgproof.txt` | The new tests on exact `de0dae8a`: 10/40 and 5/20 fail. |
| `heldTexts.pgproof.json` | This tree's SQL proof receipt: 20/20 (docker postgres:17). |
