# c9963f51 independent review evidence

[Verdict and SR6-09](../../server-review-c9963f51.md). Exact head c9963f5161304e60a89c52dc2b8de4c6da66cfdc, base3ea20bb25922dc3d65add57c69979db2ea2953bb. C/I source/fixtures only, plus the owner's separately requested native connection check.

Fresh Git archives of backend-logic/shared/scripts and root package/lock files are under `.b6-builds/server-review-c9963f51` and `server-review-c9963f51-control`. Root/backend node_modules point to the prior review's exact-lock dependencies. No dependency install, operator environment copy or product edit. `verify-source.py` proves every archived backend/shared blob and every legal binding.

Use the existing Node22 binary and synthetic environment, never operator credentials:

```sh
export PATH=/Users/josh/.local/share/rora-relay/node-v22.23.3-darwin-x64/bin:$PATH
export DOTENV_CONFIG_PATH=/nonexistent/b6-review.env
export SUPABASE_URL=https://b6-review.invalid
export SUPABASE_SERVICE_ROLE_KEY=b6-review-not-real
export GOOGLE_VISION_API_KEY=b6-review-fake
```

From head snapshot:

- `backend-logic/node_modules/.bin/vitest run --root backend-logic tests/mainBatch4MainMessageAttachments.test.mjs tests/mainBatch4LookIntoMessageAttachments.test.mjs tests/verseB6Q10ProfileMediaRefusal.test.mjs tests/verseB6ReaderUploadRefusals.test.mjs` → `head-focused.txt`,120/120.
- `python3 /ABS/EVIDENCE/make-probes.py /ABS/HEAD /ABS/BASE` generates reviewer cases. Copy `deletion-review.test.mjs` into head `review-probes/`; it imports the base manifest from the sibling control snapshot.
- `backend-logic/node_modules/.bin/vitest run --root . review-probes/profile-review.test.mjs review-probes/deletion-review.test.mjs` → `reviewer-probes.txt`,17/17.
- `python3 /ABS/EVIDENCE/make-send-probes.py /ABS/HEAD`; `backend-logic/node_modules/.bin/vitest run --root . review-probes/send-review.test.mjs` → `send-contract-probes.txt`,3/3. Real Main DM/Look Into/group handlers and real byte upload path; persistence edges isolated. The accepted observed bodies establish the mismatch with the written contract.
- From backend: `node --test tests/msgMediaSafetyUnits.test.mjs tests/stagedMediaUpload.test.mjs` → `node-regression.txt`,27/27.
- From base snapshot: `backend-logic/node_modules/.bin/vitest run --root . review-probes/mainBatch4MainMessageAttachments.test.mjs review-probes/mainBatch4LookIntoMessageAttachments.test.mjs review-probes/verseB6Q10ProfileMediaRefusal.test.mjs -t 'owner Q10:'` → `base-negative-controls.txt`:3 expected failures,105 skipped.
- `python3 /ABS/EVIDENCE/verify-source.py` → `source-verification.json`,2114 blob matches,349 binding matches; also writes `pg-proof-scope.json` and the exact captured `purge-manifest-loop.sql.txt`.

`send-probe-harness-correction.txt` retains one reviewer-harness mistake: expected numeric77 versus the real handler's normalized string"77". Corrected the assertion and reran the3 cases; final3/3 above. It is not a product finding. Source verification initially used a spacing-specific SQL substring assertion; corrected to the byte-exact SQL spelling. No product source changed for either correction.

Received files are exact `git show` artifacts mapped by `received-provenance.json`. `received-pgproof.json` is the server's6/6 PostgreSQL17.11 receipt. Docker and native PostgreSQL are unavailable locally; proof source/SQL/definition/loop hashes and scope were inspected independently, not re-executed. No SQL application or production query/write occurred. The historical SQL proof does not create a new Q11 migration.

`phone-reconnect.json` and sanitized `phone-reconnect-start.json` record the owner's added request. Existing WDA test-without-building only; native screenshot/tree inspected; no touch, Rora build/install or data mutation. Raw captures are private `.b6-builds/reconnect-c9963f51.png` and `reconnect-c9963f51-tree.json`. WDA/forwards stopped and lock released. No client-slice verdict is implied.

`SHA256SUMS.txt` covers all evidence except itself. Local logs have only surplus final whitespace trimmed; received artifacts remain byte-exact. No backend/shared/client product change was authored.
