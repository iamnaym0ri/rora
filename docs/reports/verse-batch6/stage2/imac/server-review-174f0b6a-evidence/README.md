# Independent review evidence — 174f0b6a

See the sibling report for verdict, classifications and limitations. Source `174f0b6a3b2d4ec0e696ac98736472eac7d8b261`, base `ad8a093df89cf2b45cce5ee623f1af63f8e9460d`; held source `55927c6af32018e247810784ec0489f082b8b906` included. Exact android frontend for freeze/supply/consumer probes: `be8ec9bf4de71ce2c5e3f7ef3ccbc9c416255dc1`.

Snapshot `/Users/josh/Projects/rora-main-b4/.b6-builds/server-review-174f0b6a`, git archive; no .env. Node `/Users/josh/.local/share/rora-relay/node-v22.23.3-darwin-x64/bin/node`. Dependencies reused from existing release snapshot; nothing installed. Child processes receive only PATH/HOME/TMPDIR/LANG plus a nonexistent DOTENV_CONFIG_PATH, loopback Supabase URL, synthetic fixture key and explicit test zone. No production credentials used.

Commands run from snapshot `backend-logic` are in the report. For disposable proofs copy `imac-pg-loader.mjs` and `imac-embedded-pg.mjs` to `tests/helpers/`, then run the exact source proof with `--loader ./tests/helpers/imac-pg-loader.mjs`, `TZ` and `PROOF_SESSION_TZ` both set to America/Chicago or UTC. Existing PG18.4 substitutes for unavailable Docker; assertions unchanged.

Independent probe: archive `55927c6a` backend-logic/verseArch and package.json to snapshot `base-55927c6a/`; reuse dependencies. Copy `independent-boundaries.mjs` to snapshot `backend-logic/tests/imac-boundaries.mjs`, run with node. It evaluates the exact pure candidate function from the refresh script, without running its entry point. No database client is injected. It tests actual fresh/stored canonical projections and stale stamps, the existing client supply validator, and the exact unavailable fixture through the client outcome classifier. Placeholders prove only ID supply, never runtime commands. The first harness version and its failure are retained separately.

`operations-unsupplied.txt` is an expected current integration FAIL, not a green test. Android must implement the missing commands. `register-excerpt.txt` is read from exact android be8ec9bf, not a canonical-register edit. `reconnect-receipt.json` is sanitized owner-requested native connection evidence; no live image or AX data is published. `inputs.json` verifies seven supplied hashes; `source-checks.json` records diff and carry boundaries. All PG engines and owned phone automation were stopped.

Published transcript line-end whitespace is trimmed; no test result, assertion failure or diagnostic content is removed.
