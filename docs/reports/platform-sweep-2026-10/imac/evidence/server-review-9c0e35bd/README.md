# Independent correction-review evidence

Reviewed source `9c0e35bd546119a7121a71c249f406db1f63ac47`, delta from
`3bcc2c8017e6338ce4e90bdb91bbbb353e511a06`. No product edit or production call.

- `diff-stat.txt`, `source-checks.json`: full delta inventory, exact migration
  hashes, 349 bindings, three refreshed entries, unchanged trees and guards.
- `ci.json`: exact-head GitHub check observations; independently fetched.
- `dependency-environment.json`: cached dependency versions and lock mismatch.
- `focused-vitest.txt`: 45/45 candidate object-fence, room authority, Hub lookup
  and recheck tests. `room-retry-vitest.txt`: 9/9 additional touched API tests.
- `subjectMediaReview.txt`: 29/29 candidate subject/admission review checks.
  `message-media-release.txt`: 14/14 message release checks.
- `fence-reproducer.mjs`, `fence-current.json`, `fence-baseline.json`: original
  R1 cases through real Supabase JS with mocked HTTP, executed on both sources.
  Candidate fails closed; baseline permits the omitted/unknown target.
- `blur-fence.test.mjs`, `blur-fence.txt`: original benign R2 case now refuses
  before download/render. `negative-blur.txt`: old-source assertion fails.
- `room-authority.test.mjs`, `hub-replay.test.mjs`, `reviewer-vitest.txt`: original
  corrected-state regressions pass. The Hub file also reproduces unresolved
  rollout R4. `negative-baseline/` holds source-path-only baseline variants;
  `negative-vitest.txt` shows both safety expectations fail on the old source.
- `room-redaction.test.mjs`, `room-redaction-result.json`: unresolved R3 through
  the real moderation filter and status handler. A real redacted owner notice
  contains no original text; status returns the original text. Empty-filter
  refusal is the control. Harmless fixture content only.
- `hub-rollout-result.json`: current real lookup falsely permits replay after
  commit/deletion before migration 25. Corresponding SQL proof below.
- `mediaRecheck-pg18.txt`: 16/16 exact migration-24 checks, including four audit
  events across two cycles, privilege checks and rollback negative control.
- `hubReceiptTombstones-pg18.txt`: 6/6 exact migration-25 checks, including the
  concurrent replay race and lock-removed negative control.
- `hub-rollout.pgproof.mjs`, `hub-rollout-pg18.txt`: reviewer extension of the
  candidate's disposable schema. Commit and delete before exact migration 25,
  apply it, then status and replay reproduce R4. Deleting after migration and
  retrying refuses R4A04; service_role can read the synthetic tombstone.
- `pgproof-local.mjs`: startup-only local PostgreSQL 18.4 adapter; SQL and
  candidate assertions unchanged. No Docker or production configuration used.

Execution used Node
`/Users/josh/.local/share/rora-relay/node-v22.23.3-darwin-x64/bin/node` and source
snapshot `<repo>/.b6-builds/review-9c0e35bd/backend-logic`. Cached node_modules
were temporarily linked from `.b6-builds/release-9a2ca7cc/backend-logic`.
Saved text logs have trailing whitespace/extra EOF blank lines removed only.
No dependency install or build. Temporary evidence-directory symlinks were
removed before committing. Three local disposable clusters stopped/removed.

Reproduction commands (from repository root; restore a temporary dependency
link in this evidence directory for Vitest if needed):

```text
node <evidence>/fence-reproducer.mjs <candidate>/backend-logic
node <evidence>/fence-reproducer.mjs <baseline>/backend-logic baseline
node --experimental-test-module-mocks --test <evidence>/blur-fence.test.mjs
node <candidate>/backend-logic/node_modules/vitest/vitest.mjs run --root <evidence> --config vitest.config.mjs
node --experimental-test-module-mocks <evidence>/pgproof-local.mjs <candidate>/backend-logic mediaRecheck
node --experimental-test-module-mocks <evidence>/pgproof-local.mjs <candidate>/backend-logic hubReceiptTombstones
node --experimental-test-module-mocks <evidence>/pgproof-local.mjs <candidate>/backend-logic hubRollout
```

Reviewer tests retain explicit snapshot paths for reproducibility. Change only
that path when relocating. Passing reproduction assertions mean the stated
defect was observed, not that the security requirement passed. Reports label
those two cases explicitly. No real account, media, provider or secret is used.
