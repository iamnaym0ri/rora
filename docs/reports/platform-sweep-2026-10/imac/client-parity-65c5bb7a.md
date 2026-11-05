# Release 2.2.2: PS-FUNC-WEB-068 delta parity

**REVIEW-PASS**, limited to source and isolated fixtures. Exact client:
`65c5bb7a531aeea579dd32947528dc7ada789c1c`, `android/platform-sweep`.
Base: `7dfa382b983809ab185d643ccb4bc4066b3ffba0`; its #1744 pass carries for
unchanged facets. This review does not certify the new recovery controls on a
physical iPhone or the undeployed 2.2.2 backend.

PLATFORM-SWEEP r3, `imac-parity-client`, execution `imac-mvynts0f-c926n`.
Input #1751 / `d6433211-3bd0-46a1-91ab-759669c5decd`. Start check found this
delta unreviewed; the previous completed handoff was #1750 on server85990d77,
docs023708311. The coordinator explicitly limited this turn to source and
fixtures: no build, install, phone interaction or social action.

## Source identity and scope (C)

Fetched the exact client from origin. All three supplied artifact SHA-256 values
match. The frontend delta contains ten source/test files (340 added lines, 42
removed): the two composer-stage modules, four Verse composer consumers, their
three tests, and the Showcase recovery-copy helper. The whole diff additionally
contains the Android/server reports and the two already-reviewed legal binding
replacements. No backend, migration, dependency-lock or native-source change.

The manifest equals the server85990d77 manifest passed in #1750. Independently
recomputed all **352/352** binding hashes and **20/20** requested hashes from
the exact candidate's Git blobs; `activationAllowed=false`. No guard bypass,
copy of frontend product files into the managed branch, or shared-client edit.

PS-FUNC-WEB-068 (P2) remains **fixed-unverified**, with independent source/fixture
parity now accepted. The server owns its register entry. No new finding or
duplicate iMac ID was introduced. Criteria carried from the original finding:
reliable actions and preservation; WCAG 2.2 AA for applicable controls. This is
not a renewed whole-app accessibility or security certification.

## Recovery outcomes (I: isolated fixtures; C: source)

| Outcome | Reviewed behavior |
| --- | --- |
| All original submitted slots published | Consume the frozen operation, return the normal recovered-post result and refresh/exit through the existing consumer callback; zero new Create or upload. Preserve a possibly changed current draft. |
| All slots stored and unexpired | An explicit Publish uses the original operation and exact slot/source references once. Different selected bytes cannot obtain replacement slots or bypass the earlier attempt. |
| Lost response, 400/403/429, raced 409/503 | Read status after the failed Create. No automatic Create or replacement upload. A confirmed committed operation completes normally; otherwise retain the fence. |
| All absent or typed `410 media_upload_expired` | Read-only Check retires the old operation. A subsequent explicit Publish may allocate a new operation. Bare 410 does not authorize this. |
| Mixed, reserved, unreadable, wrong contract/source | Check every submitted slot, preserve the operation, show Check again; no Create/upload. Unused staged slots are excluded from the submitted set. |
| Reload, session change, late check | Frozen submissions are action rows, surviving the seven-day draft expiry. A restored editor without file bytes can check status. Account changes and unmounted consumers cannot acknowledge the previous composer. |
| Text-only and disabled edit paths | Existing behavior retained; media recovery does not intercept these paths. Main-post and native-room staging controls also pass the focused suite. |

All four new Check again controls are native `button type="button"` elements
with visible text, minimum 48-by-48 CSS sizing and the existing busy-state
disable. Their actual callbacks refresh only after confirmed publication.
Aesthetic and PostCuration retain alert semantics; Atlas and Discovery Loop use
their existing message containers. No focus, keyboard, safe-area, scrolling or
Back handler changes. These are source observations, not physical touch,
VoiceOver or large-text observations. Existing iOS outer-scroll/native behavior
and #1744's unchanged physical facets carry.

Showcase's permitted P3 correction returns “Image upload recovered. Review your
draft before publishing.” for both pending and clear recovered uploads. Both
cases were executed; the result preserves the staged resource and exposes no
review state. It does not publish a work.

## Independent verification

- **76/76 Node checks:** `composerStageRecovery.test.mjs`,
  `composerStageConsumers.test.mjs`, `composerStages.test.mjs`, and
  `showcase-draft-recovery.test.mjs`, against an exact Git-archive snapshot.
  The initial run was 75 pass plus one missing-fixture-file error: the extraction
  omitted `composer-stage-contract.json`. Adding that exact candidate file
  resolved the harness omission; no product/test source changed.
- **31/31 desktop WebKit checks:** the 28 recovery cases run with the actual
  source functions and browser File, FormData, Web Crypto and UUID APIs; one
  isolated localStorage/IndexedDB persistence check; two Showcase copy checks.
  Zero external network requests. A fresh Playwright context and localhost-only
  fixture server were closed afterward. No Rora account, live API or owner
  storage was used. The adapter substitutes test registration/assertions and
  React hook primitives; it does not render the app or emulate a physical iPhone.
- **C: CI readback:** candidate runs
  [Baseline 41379228136](https://github.com/iamnaym0ri/rora/actions/runs/41379228136)
  and [Secret Scan 41379228179](https://github.com/iamnaym0ri/rora/actions/runs/41379228179)
  have six successful executed jobs. Public Schema Exposure was conditionally
  skipped and is not claimed as passed. Full combined-release CI is separate.
- Android's nine negative-control runs and restored 46/46 carry on unchanged
  recovery-module bytes. Its ordinary build, broader suites and artifact scan
  are author evidence, not builds or additional tests performed by this review.

The snapshot reused the existing matching dependency installation. No npm
install, application build, signing, simulator or device operation was run.
The fixture runner and results are in `evidence/client-parity-65c5bb7a/`.

## Remaining work and preservation

No defect found in this delta. Server client-contract review and reviewed-source
assembly remain required, with all combined release gates green. The owner grant
controls deployment. Final 2.2.2 iPhone/A16 proof must cover 068 recovery, normal
author rendering under #286, post/room/Reader staging, R221-A2 and Look Into
pick-time upload plus server-correlated prescreen reuse on Send and reversal.
Source/fixture acceptance cannot close installed/live findings.

The phone was untouched and remains on client7dfa382b + native35b27392 from
#1744. Its last five-row preservation receipt, installed artifact hashes and
stopped automation state remain in context sections 3–4. No new ledger entries
or social residue. Production remains coordinator-reported R2.2.1; not queried
or changed here. PS-3.26 remains in_progress. Other owner/store gates carry.

MAIN UI TOUCHED: none authored; no Main-specific UI change in this delta.
Skills used: none; no phone skill needed. Five inherited untracked entries
preserved. All three Vercel deployment guards remain false before docs push.

/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/client-parity-65c5bb7a.md
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/evidence/client-parity-65c5bb7a/
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/context.md
