# Run16 — S01 successor review evidence

Exact full checkout `/Users/josh/Projects/rora-ios-feed2-server-d075`, HEAD d075861bf4a0d3281db2665fad7e68f73e6e1e84; backend9c70636bf7c0d085f64228a4f7fd88644d1546a1. `materialize-source.py` reconstructs changed blobs from the exact fetched `/tmp/rora-s3-review-blobs.json` and verifies Git blob/full tree/original commit bytes. The base is exact S2 in a separate worktree. Product tracked state remains clean. `source-input.json` retains commit/delta metadata. `server-publication/` contains exact bytes at c2ffff8bd8221ce95fdc37ff3132f82939c28c4d.

Node22.23.3/Vitest4.1.11 use the existing dependency cache. No credentials or .env required. Test DB/RPC/receipt/external authority and moderation hooks are isolated; implementation service/persona projector are real. The independent fixture also forbids fetch. No API/provider/phone access or live fixtures.

Commands from S3/backend-logic:

```sh
node node_modules/vitest/vitest.mjs run tests/feedBatch2ModerationProjection.test.mjs tests/feedBatch1CommentBoundary.test.mjs --maxWorkers=1 --reporter=verbose
node node_modules/vitest/vitest.mjs run tests/imacS01Original.test.mjs -t IR-FB2-S01 --maxWorkers=1 --reporter=verbose
node node_modules/vitest/vitest.mjs run tests/imacS01Extensions.test.mjs --maxWorkers=1 --reporter=verbose
```

Copy original-s01-boundaries.test.mjs and independent-s01-extensions.test.mjs into the corresponding imacS01 test paths. The original fixture is byte-identical to Run14 and the server's publication; only its S01 test is selected. Other18 checks are carried, not counted. `s3-affected.txt` records8 supplied regression and14 create-boundary checks passing. Its invocation originally also named the not-yet-created extension file; Vitest selected the two existing files (22PASS); the14 extensions were subsequently prepared and run separately in s3-independent-extensions.txt. There was no passing test rerun.

For the negative control, copy byte-identical supplied-moderation-regression.test.mjs to exact S2/backend-logic/tests/imacS01SuppliedNegative.test.mjs and run just that file. `s2-supplied-negative.txt` records8 expected failures at the unchanged one-moderation-call assertion. `initial-negative-fixture-setup.txt` retains an earlier no-test-files setup failure: a local publication-copy step added one trailing blank line and failed its byte-identity assertion before copying the negative/extension fixtures. Exact downloaded content was restored and byte identity passed. No product test assertion was weakened. Log trailing empty lines alone are normalized to one newline.

The14 iMac extensions adapt the supplied isolated fixture setup, adding repeated failure→repeated success replay for all4 identity queries × root/reply, invocation-before-projection event ordering and Verse origin, delayed/rejected hook cases, and precommit authority/missing-parent denials. Pending moderation is intentionally not awaited by the service; hook invocation and single ownership are established, completion/durable scheduling are not. Actual hook implementation was inspected and preserves its existing internal catch/log behavior. No process/counter-failure or persistent moderation queue guarantee is inferred.

No browser/server was started. Executable review fixtures/dependency links remain untracked in source worktrees; only report/evidence files are published. Original reports, protected recovery proof and preexisting untracked files were preserved. Publication and owner-copy receipts follow publication locally.
