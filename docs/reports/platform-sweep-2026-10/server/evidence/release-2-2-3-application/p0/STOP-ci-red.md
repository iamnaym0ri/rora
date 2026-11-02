# PLATFORM-SWEEP release 2.2.3, P0: STOPPED at the CI gate (2 Nov 2026)

**Nothing was applied, deployed or written.** No migration (28, 29), no API or web deploy, no smoke, no receipt commit.

- R2.2.3 = `758c6998ea84b949c58b2170a53b20fbe8b2620d` (head of `server/platform-sweep-22-r`; R2.2.3^ = `2b3db113`).
- `tools/rel.sh ci R2.2.3` (R2.2.3's `rel.mjs` `83ab9619…`, `ciGate.mjs` `91201d7b…`): **ok = false**.
  - Rora Baseline Checks **41468419663** (push, attempt 1): **failure**. Job **Protected Data Codec** (125355297428), step 5 "Protected data contracts": `tests/protectedTokens.test.mjs > inbox invite events > another account, a moved payload, or a damaged seal yields a dead card, not a token`, `tests/protectedTokens.test.mjs:134`: expected the damaged seal to open to `null`, it opened to a token. 79/80 passed in that job. Admin Control Plane, Frontend Lint And Build, Backend Syntax Gate: success; Public Schema Exposure Gate: skipped (by its `if:`).
  - Secret Scan **41468420153**: success. Rora Backend Suites **41468419831**: success.
- **Cause (read-only analysis):** the test "damages" the sealed invite token by replacing its last two base64url characters with `AA` (`tokenEnc.slice(0, -2) + "AA"`). The sealed value is random per run. When it already ends in `AA`, or when the final character carries only a few significant bits and `A` leaves them unchanged, the "damaged" seal is byte-identical and still opens. A chance failure, not a defect in the code under test.
- **Not a 2.2.3 change:** `tests/protectedTokens.test.mjs`, `roraArch/contracts/inviteToken.js`, `roraArch/contracts/verificationCode.js`, `roraArch/services/inboxService.js` and `shared/protectedData.js` are unchanged between R2.2.2 and R2.2.3 (last touched 13 Sep / 20 Oct). The same job passed on R2.2.2 (41382103666), R2.2.1 and the earlier heads.
- **Stop rule applied:** "P0 doesn't match, or CI isn't green: apply nothing." The gate was not routed around; this session cannot re-run CI (its GitHub token is read-only) and was not asked to.
- Full job log: `p0/protected-data-codec-job.log`; gate output: `p0/ci.json`.

**For the owner:** (a) re-run the failed job on the same commit (GitHub Actions, run 41468419663, "Re-run failed jobs"); when it is green, this session repeats P0 from the start and continues the grant. Or (b) send a test fix (a damage that always changes the bytes) through the reviewed relay path, which makes a new release commit and needs a new grant. Either way, the flaky test is worth recording as a P3.
