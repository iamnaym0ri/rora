# Evidence: iMac review of 79172fd4 — R1 / PS-FUNC-API-729 and R2 / PS-FUNC-DB-730 (exec server-mvyj31y0-2im91)

- `readerWorkFileStages-pgproof.txt`: the disposable postgres:17 proof of migration 27 (.2) and its rollback, 28 steps, on this head.
- `reviewer-probe-run.txt`: the iMac's `reviewer-publication.patch` (applied to `publicationGateEdits.test.mjs` at `79172fd4`, its base), run on this tree EXACT and ADAPTED.
  - EXACT: the create now writes `hold: true` (was `null`). The probe's own state fixture is an empty moderation map, so its read cannot see any hold and still reads `full`. The hold is materialised by the database insert trigger, which the probe does not model.
  - ADAPTED (one marked line, `reviewerReaderPublication.adapted.test.mjs`): the state map returns what `rora_post_publication_hold_v1` writes for the stored block (`TRACK_B_2026-09-23_publication_gate.sql`, = the live body). The other reader then gets **0 rows**; the clean-file control still reads 1.
- The iMac's `reviewer-rollback.patch` targets the replaced step (it asserted the old retire-and-queue behaviour). Its preservation assertion ("not queued for erasure") is now part of the 730 rollback step, together with unchanged status, admission and bytes key.
- `negative-controls.md`: what fails without the change.
- `catalog-read.md`: the read-only catalog reads used to write the rule (names only).
Report: `../../release-2-2-2-source.md` section 9. Contract: `../../contracts/reader-work-file-stage-contract.json` (.2).
