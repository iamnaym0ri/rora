# Evidence: the iMac's #1517 R3-A and R3-B on `211f625c`, corrected together

Report: `../../phase3-round3.md` §20. Base of the delta: `211f625cf82ed388067048712da408b7095310f4` (#1511).
Benign generated colour squares only; every matcher answer is a mock; nothing reaches a vendor, NCMEC or production.

| File | What it shows |
|---|---|
| `childSafetyR3Fence-pg.txt` | The new proof `backend-logic/tests/childSafetyR3Fence.pgproof.mjs` on this tree: **8/8**. Migrations 01, 04 and 16 applied verbatim on disposable PostgreSQL 17 (docker `postgres:17`) beside the live-shaped L1 base; the REAL stage, handler, fence and recovery as service_role. |
| `childSafetyR3Fence-on-base-211f625c-pg.txt` | Negative control: the same proof on the base `211f625c` code (`git archive`, this proof and its helper copied in, each check made non-fatal): **7 of 8 fail**. The one pass is the clean-state control. |
| `reviewerPartMatchIndexFailure.adapted.pgproof.mjs` and `-pg.txt` | The iMac's R3-A reproduction with two marked `ADAPTED (server, 31 Oct, R3-A)` lines: its fake Storage gains `list`/`download` (reuse now reads the evidence bucket's pending folder; the unadapted fake has none, so the script stops at its earlier carried check, which is not R3). It now **stops at its REPRO step**: owner 9's repeat is refused `invalid_media_bytes` by `blockAsPriorMatch`, not admitted with `reused: 1`. |
| `reviewerPartMatchSecondPart.adapted.pgproof.mjs` and `-pg.txt` | The iMac's R3-B reproduction with the same two marked adaptations. It now **stops at its REPRO step**: the operation's `matchedSha256s` holds both part digests, not only the first. |
| `whole-vitest-summary.json` | Whole vitest on this tree: 256 files, **3696/3696**, 0 failed. |

Run (from `backend-logic/`, docker available, `RORA_VERIFIER_KEY_ACTIVE` unset):

```sh
node tests/childSafetyR3Fence.pgproof.mjs
cp ../docs/reports/platform-sweep-2026-10/server/evidence/r3-review-211f625c/reviewerPartMatchIndexFailure.adapted.pgproof.mjs tests/ && node tests/reviewerPartMatchIndexFailure.adapted.pgproof.mjs; rm tests/reviewerPartMatchIndexFailure.adapted.pgproof.mjs
```

The unadapted reviewer scripts, run on this tree, stop earlier: at their carried check "the REAL stage as service_role:
a repeat upload by the same owner asks no matcher", because their fake client has no `storage.from()`. Under the
corrected rule, no clearance is reused when the outstanding match records cannot be read.
