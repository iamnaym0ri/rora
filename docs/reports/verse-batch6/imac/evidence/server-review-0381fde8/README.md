# Review evidence

Reviewed server0381fde8db8534ce417b7d6440653c08803c6242 against ad661a16398d68ed4161e6e840d2ce7a45274da5. Freeze client1a41e69613a1d44c3db769445d5ff09d554f3991. Full interpretation and limits are in `../../server-review-0381fde8.md`.

The disposable snapshot is `.b6-builds/server-review-0381fde8` under the managed checkout. Server backend/shared/scripts and manifests come from `git archive` of the reviewed source; frontend source/scripts/manifests come from the exact client. No environment file was copied. Backend dependencies are the existing lock-matched local dependencies; no installation occurred.

Commands used (Node22.23.3 is `/Users/josh/.local/share/rora-relay/node-v22.23.3-darwin-x64/bin/node`):

```text
# Inside snapshot/backend-logic, using that Node executable:
node node_modules/vitest/vitest.mjs run tests/verseB6ChannelAccessMembers.test.mjs tests/verseB6ReportRecovery.test.mjs tests/verseB6ReaderSetupWiring.test.mjs tests/verseB6ShowcaseOwnerDecisions.test.mjs -t 'S-GRANT-NAME|D-RECOVERY-01|E-PUBLIC-SHARE-01|E-CREATE-RECOVERY-01'
node tests/commandPanelFreeze.contract.mjs

# Each independent fragment is appended to its corresponding exact-source test
# in snapshot/backend-logic/tests/i6-<original-name>.test.mjs; imports/mocks remain
# those of the original. Original cases are skipped, only the new probes run:
node node_modules/vitest/vitest.mjs run tests/i6-verseB6ChannelAccessMembers.test.mjs tests/i6-verseB6ReportRecovery.test.mjs -t 'I6 independent'

# From managed repository root:
node docs/reports/verse-batch6/imac/evidence/server-review-0381fde8/compare-freeze.mjs
python3 docs/reports/verse-batch6/imac/evidence/server-review-0381fde8/verify-source.py
```

Results: targeted23/23 (47 unchanged skipped), independent6/6 (16 original skipped), freeze9603/9603, all5derived structures equal excluding informational line numbers. No frozen source regenerated. Snapshot blob verification excludes extra reviewer probes but verifies every original source blob. The first integrity-script attempt referenced a nonexistent standalone Showcase replay file; that reviewer lookup was removed, then the complete verification passed. No product file was changed.

`received-pgproof.json` is the server's seven-cell PostgreSQL17.11 receipt, exact source/hash checked. `purge-manifest-loop.sql.txt` is extracted from the unchanged captured definition, with hash checked against the receipt. PostgreSQL was not re-executed on iMac (no local Docker/PostgreSQL). This is not a live catalog receipt or the entire account-purge lifecycle. Four release SQL hashes and owner-run checks remain in `integrity-and-release.json` and the report.

No new P2, D or O evidence. No phone/build/install/production action. Existing native/client review gates remain separate.
