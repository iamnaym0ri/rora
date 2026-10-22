# Independent calendar delta review

Exact head `3ea20bb25922dc3d65add57c69979db2ea2953bb`; base `d36df7d993a6b64a7e58c3225c0015088228b33f`. C/I only. [Verdict](../../server-review-3ea20bb2.md).

Fresh Git archives of `backend-logic`, `shared`, `scripts` and root package/lock files were created at `.b6-builds/server-review-3ea20bb2` and `.b6-builds/server-review-3ea20bb2-control`. Root/backend node_modules link to the prior exact-lock review dependencies; no package install. No operator environment file was copied. No existing scratch source was modified. Product source remains exact; reviewer cases are under each new snapshot's `review-probes/`.

Use Node22.23.3 with these synthetic values, never operator credentials:

```sh
export PATH=/Users/josh/.local/share/rora-relay/node-v22.23.3-darwin-x64/bin:$PATH
export DOTENV_CONFIG_PATH=/nonexistent/b6-review.env
export SUPABASE_URL=https://b6-review.invalid
export SUPABASE_SERVICE_ROLE_KEY=b6-review-not-real
export GOOGLE_VISION_API_KEY=b6-review-fake
```

Commands (from the head snapshot unless specified):

- `backend-logic/node_modules/.bin/vitest run --root backend-logic tests/verseB6ChannelHistoryAndGrants.test.mjs` → `head-suite.txt`: **38/38 pass**. Full supplied suite, real service/authority over the existing in-memory model.
- `python3 /ABS/THIS-EVIDENCE/make-calendar-probes.py /ABS/HEAD-SNAPSHOT /ABS/BASE-SNAPSHOT` creates only reviewer test files. It uses the exact head suite's authorized-member harness, retaining the six original reviewer calendar cases and adding field/domain endpoints.
- `backend-logic/node_modules/.bin/vitest run --root . review-probes/calendar-review.test.mjs` → `head-reviewer.txt`: **29/29 pass**. Logs show status, error code, history-read count and exact keyset argument; no production database or phone involved.
- From the base snapshot, the same command with `-t 'reviewer original'` → `base-original-controls.txt`: **three invalid-date acceptance assertions fail; three valid controls pass;23 skipped**, expected exit1. This demonstrates the original defect at the old source, rather than a new failure at the reviewed head.
- From any directory, `python3 /ABS/THIS-EVIDENCE/verify-source.py` → `source-verification.json`: **2112 snapshot blobs,349 legal bindings**, sole changed legal hash is verseService; activationAllowed=false. Whole frontend/admin/model/SQL/stage-error mapper/deletion manifest unchanged. All source objects are read from Git or the new snapshot, never operator runtime data.

`source-delta.diff` records the service/test/binding/contract delta. `set11-2026-10-21.md` and `set11-tests.txt` are immutable received server files from the exact head, mapped in `received-provenance.json`. Their whole-backend/freeze/legal-readiness results remain attributed to the server; no redundant broad suite was run here. `SHA256SUMS.txt` covers all evidence except itself. Only surplus final blank lines in locally generated terminal logs were trimmed; received files remain byte-exact.

No app build/install, phone action, PostgreSQL migration, production read/write, environment change or deployment occurred. No migration or product code was authored. The source review carries the prior sensitive-migration release conditions and does not authorize application.
