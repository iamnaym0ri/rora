# Release 2.2.5 — W24 command supply and CI retry

PLATFORM-SWEEP r3, server-address-review `server-mw1qjclb-rjis4.a2`.
Base: `5956e8743a3dd8e6ca5ef3faf91a33bddc3275bc` (diagnostic checkpoint).
Reviewed product source: `1411632c32059fc8865cc54895d19303249fed7a`.
Android request: `fa7226224afa79bfcc6d51c3f66894523f210c11`, #1974.

## Result and scope

The command supply fixture now represents an explicit server-issued `canShare`
permission. Its existing matrix represents an allowed public read. The optional
`sharePermission` fixture selector also models denied/private and missing/unknown
responses; invalid fixture selectors throw. Roles and ownership do not derive
permission. No runtime authority, payload, client file or workflow changes.

The exact Android request and its two base-file hashes were verified. The only
changed test-framework file is `commandPanelFreeze/contexts.mjs`.
`commandPanelOperationsContract.mjs` and every existing assertion remain intact.
No frozen inventory refresh was needed. The two W22 GET additions carry unchanged.

The original fixture fails the original supply assertion with the exact Android
providers (missing `showcase:share-wall`). With the corrected fixture, the same
18 operations checks and 9,813 freeze checks pass. A further 120 cases execute
Android's real registry/providers: six layouts, four actors (active owner,
drifted owner, moderator and member), and allowed/denied/missing/string/null
permission. Only boolean true emits the appropriate Share command. Existing
3,024 generated / 1,008 mountable matrix cases remain unchanged.

The peer proof loads exact Git blobs in memory, including source-scanner reads;
1,116 client blobs, no client writes or imported client commits. This verifies
Android's requested integration without replacing the server branch's older
shared client. The final client candidate and cumulative binding fold remain
separately scheduled (`boundFilesFinal=false` at fa722622).

## Verification

- Whole backend Vitest: 4,609/4,609 in 294 files, fresh.
- Migrations 31–37: 110/110 fresh disposable PostgreSQL assertions, including
  rollback and runtime-role checks. SQL/proof/rollback files are unchanged.
- Existing release CI gate: 11/11 tests, fresh.
- Exact peer operations 18/18, freeze 9,813/9,813 and 120 permission cases, fresh.
- Exact-base negative control fails the existing supply assertion, not a loader.
- Source/hash, binding and scoped secret checks are recorded beside this report.

Tests run with an isolated environment and a preload that prevents opening the
repository's `.env` files. No production reads, writes, provider calls or email.
No build, dependency installation, migration application or device action.

## R225-CI-1 and source identity

The owner now confirms the November Actions allowance was exhausted and is
adding a budget. This replaces the previous UNKNOWN cause with an owner-supplied
account-level fact; it is not a newly retrieved GitHub annotation. The previous
request to rerun old1411632c runs is superseded. No old run is rerun.

This source commit is pushed without `[skip ci]` as instructed. Required workflow
results are then read for that exact source. The final CI disposition and source
SHA appear in the handoff and a following documentation-only `[skip ci]` receipt
checkpoint, so saving evidence does not launch another full suite. That receipt
checkpoint does not replace the tested server-source identity. No workflow,
release guard, check_go rule or production setting is changed. If a job fails
before any step again, stop for the owner account-level action.

## Register, carried package and limits

PS-FUNC-API-083 gains fixture evidence; PS-SEC-CI-102 gains retry/CI evidence.
Both retain fixed-unverified; no duplicate finding or live-resolution claim.
The iMac's #1969 accepted source/fixture facets carry. Review only this test
fixture delta and exact-source CI. Cumulative R2.2.4 base77f4db66, all findings,
31–37 hashes/rollbacks/grant order, www hosting and deferred P3s remain in
`release-2-2-5-server-source.md` and its migration/package manifests.

Final client incorporation/bindings, combined release checks, live catalog and
D-066, www 200 JSON, C-PRIV/provider/portal verification, phone parity, legal/store
and seal remain separate gates. No grant is implied. E2EE stays OFF.

MAIN UI TOUCHED: none. SWEEP-SOCIAL ledger delta: 0; no reversal. Skills used:
none applicable. No production/environment/phone/account/email action. Guards,
activation false, protected media and closed recovery evidence are preserved.

/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/release-2-2-5-share-supply.md
/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-5-share-supply/

## Final hosted result — account-level stop

Exact source: `b1e666f7fcfdb1060759fce477ba9f60eb097a8f`. Fresh GitHub GET receipt at
`2026-11-04T07:32:40.254Z`: all three push workflows completed/failure; ten
required jobs failed with **zero recorded steps**, plus one configured skip.
The existing `evaluateCi` returns false. Per the latest coordinator directive,
this is an account-level stop. The owner supplied the exhausted-allowance fact;
we have not retrieved a new annotation or verified the budget setting itself.

- [Baseline run41792976557](https://github.com/iamnaym0ri/rora/actions/runs/41792976557)
- [Backend Suites run41792976349](https://github.com/iamnaym0ri/rora/actions/runs/41792976349)
- [Secret Scan run41792976504](https://github.com/iamnaym0ri/rora/actions/runs/41792976504)

No rerun, extra CI-bearing push or workflow change follows. The source's fixture
work is complete, but R225-CI-1 remains unresolved and no server-source pass is
claimed. The following docs-only checkpoint uses `[skip ci]`, records this result,
and strips trailing whitespace from the captured Vitest log (no result changes).

Owner: finish restoring Actions execution, rerun these three **new b1e666f7**
workflows, then `admin retry server server-mw1qjclb-rjis4`. Do not rerun1411632c.
On retry, read b1e666f7 results and carry the completed fixture/local checks; do
not create another code/source commit solely to trigger CI. Any agent rerun
still requires the appropriate relay permission. No production grant implied.

/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/release-2-2-5-share-supply.md
/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-5-share-supply/
