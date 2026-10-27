# Delta review evidence

Exact server5f938b1e404fe4aa74aef1602b747cb0bb70eb19; base7c4e6cc45c8d5ab65874c657125518112866cdb1; consumer02a61e7bdfe86b416e817beea5ac01bd928b51a7. Verdict and limits are in the adjacent report.

- `published.txt`: exact published PW109/109, with policy CHECKs.
- `negative.txt`: same test, old service only,106/109. Three expected failures retained verbatim.
- `independent.txt`: the previous review's unchanged `imacFinalChannelConstrainedPgProof.mjs` against the corrected service,111/111. Includes zero writes and all channel rows/xmin unchanged.
- `*-run.json`: actual subprocess statuses. The wrapper exits separately; inspect the receipt. Negative exit1 and legal exit1 are intentional recorded results, not green suites.
- `legal-bindings.json`, `legal.txt`: by-path assembly composition,349 matching bindings, four inherited readiness issues, activation disabled.
- `freeze.txt`, `operations.txt`:9813/9813 and18/18.
- `input-hashes.json`, `source-integrity.json`: seven input hashes; all2153 original backend Git blobs match before/after tests.
- `changed-files.txt`: complete delta inventory; no migration or shared-contract data changes.
- `owner-prompt-gate.json`: connected-device observation and stopped, denied automation request. Owner then withdrew the request as unnecessary for this source review.
- `cleanup.json`: all review database processes exited; no Rora build/install or phone input.

Reproduction: the managed snapshot is `.b6-builds/server review 5f938b1e`. It copies the previous review composition (client02a61), overlays the three changed product/test files from exact5f938b1e, and merges legal bindings by owning path. Original backend files are verified against Git blobs. Use `run-review.py published`, `negative`, `independent`, `legal`, `freeze`, or `operations` there. It creates an isolated test environment with dummy loopback configuration and UPDATE_CONTRACT_FIXTURES=0, never production credentials.

The Docker-to-embedded18.4 launcher and independent probes are unchanged from `../server-review-7c4e6cc4-evidence/`; that directory's README and prepare-probes.py document construction. The new `imac-negative-loader.mjs` redirects only the service to a sibling `imacNegativeVerseService.js` copied byte-for-byte from7c4e6cc4, plus the same disposable launcher. All other imports stay exact5f938b1e. On another host use its disposable engine, never a live database.

Raw outputs retain their whitespace and original failure messages. SHA256SUMS covers all evidence files except itself.
