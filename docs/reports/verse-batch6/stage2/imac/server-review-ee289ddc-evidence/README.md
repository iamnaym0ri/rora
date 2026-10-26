# ee289ddc independent review evidence

See [the report](../server-review-ee289ddc.md) for findings, source/base hashes and limits. All identifiers/data are synthetic. No production credentials, database, storage or phone is used.

`inputs.json` verifies the five supplied artifacts. `source-boundaries.json` records legal-binding hashes and unchanged source domains. Raw `.txt` results retain failures (only trailing blank lines normalized); the JSON files are measurements, not replacement verdicts.

Reproduce in an **isolated** archive of the reviewed source (backend-logic plus shared). Supply dependencies matching its lockfile. The iMac reused an existing node_modules only after both dependency manifests matched. No dependency installation or application build was needed.

Run `prepare-probes.py <absolute isolated backend-logic directory>` from this committed evidence. It appends the three short additions to the exact ee289ddc governance harness and reconstructs the original log negative from the prior committed report. Its database, session and rate-limiter doubles are the supplied harness's; HTTP schemas, handlers, services, role authority, logger and queried model code remain real. This is **fixture evidence**, not Postgres or live evidence.

From that isolated backend, using Node 22.23.3:

```sh
node node_modules/vitest/vitest.mjs run tests/verseB6S2Governance.test.mjs tests/verseB6ChannelHistoryAndGrants.test.mjs tests/verseB6S2InviteLogPrivacy.test.mjs --reporter=verbose
node node_modules/vitest/vitest.mjs run tests/imac-original-invite-negative.test.mjs -t IMAC --reporter=verbose
IMAC_PROBE_OUT=/absolute/output/independent-measurements.json node node_modules/vitest/vitest.mjs run tests/imac-governance-boundaries.test.mjs -t IMAC --reporter=verbose
IMAC_AUTHORITY_OUT=/absolute/output/resolve-only-current.json node node_modules/vitest/vitest.mjs run tests/imac-resolve-only.test.mjs -t 'IMAC resolve-only' --reporter=verbose
IMAC_GRANT_OUT=/absolute/output/grant-recovery.json node node_modules/vitest/vitest.mjs run tests/imac-grant-recovery.test.mjs -t 'IMAC a missing grant' --reporter=verbose
```

For baseline classification, use an isolated **fb33769f** product extraction, but the same ee289ddc test harness/additions (prepare script above). Run only the resolve-only test and the governance boundary tests selected with `-t 'IMAC delayed'`. The base authority assertion passes; both base interleavings fail. Do not count skipped tests as passes. The held-target and grant tests were not rerun on base: their affected underlying implementations are source-identical, while the reviewed no-write and recovery claims are new.

The interleaving wrapper snapshots the first completed report SELECT, suspends that caller, commits a competing real HTTP decision and resumes the first caller. This demonstrates read/update ordering with a database double; it makes no claim about a disposable Postgres race test. The grant test calls the actual owner-list and exact-target model functions; recipeState's mapping was reviewed in source. `resolve-only` creates the role through the real owner PUT endpoint before using it.

One passing boundary test describes resolve-only's new behavior. It is deliberately not a policy acceptance test; the separate base/current regression test applies the no-widening requirement. This distinction is preserved in the report.

`SHA256SUMS` covers this directory's evidence (excluding itself), including raw failures and reproduction additions. No product test is installed into the managed checkout by this report.
