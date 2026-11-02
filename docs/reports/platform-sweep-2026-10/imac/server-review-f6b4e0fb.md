# Release 2.2.4 binding fold — f6b4e0fb

**Verdict: REVIEW-PASS** on `f6b4e0fb6f0203abf59449f00b6d90758b623fa8`, `server/platform-sweep-22`. This accepts only the binding fold from `67101a60818a2d3e73b604315fafd83aa0ec030b`. Review #1824 carries unchanged. This server-only source is not a green release candidate: the approved split-source legal failures must disappear after Android's incorporation.

Task `imac-review-server`, execution `imac-mvzm7ak6-v6uvn`, PLATFORM-SWEEP r3, 2 November 2026. Input #1827 / `e62cab5f-726e-4da6-b78f-8e1aa91b3ab6`; Android request #1825 at exact `3b01193147298def40419770b18b569e76111a3b`.

## Independent checks (C)

Fetched both remote sources. The four supplied server artifact hashes and the four Android artifact hashes in the fold receipt match their exact Git objects. The server's saved Android request is byte-identical to Android's request. All **25 requested file hashes** match Android's actual bytes and the resulting manifest; **19 already matched**.

Only the following six `sourceBindings` values differ. There are five replacements and one addition, taking the count from 356 to **357**:

| File under `rora-frontend/src/` | Change |
| --- | --- |
| `main/messages/lib/nativeAttachmentActions.js` | refreshed hash |
| `platform/composerStages.js` | refreshed hash |
| `platform/useComposerStages.js` | refreshed hash |
| `blocks/features/reader/readerWorkFileStage.js` | refreshed hash |
| `platform/ComposerRecoveryExit.jsx` | refreshed hash |
| `platform/stageTransport.js` | new binding |

All other `release.json` fields are identical; **activationAllowed remains false**. The legal catalog and guard are unchanged. The delta is eleven files: the manifest plus ten server documentation/evidence files. Backend, frontend (including native projects), portal, worker, builder, infrastructure and workflow trees are identical to #1824's source. All three Vercel deployment guards remain false. No product files were carried onto the server branch.

The independent verifier ran the **unchanged `assertLegalArtifactIntegrity({verifySources:true})`** against a temporary view of the exact server source. It failed with precisely the five expected mismatches and the missing `stageTransport.js`. Replacing only bound frontend inputs with the pinned Android bytes makes the same guard **pass all 357 bindings**, with activation still false. No dependency installation, bundling or build was performed. The temporary view was removed. This proves binding integrity, not 740's behavior or phone parity.

Reproduce from the repository root:

```sh
python3 docs/reports/platform-sweep-2026-10/imac/evidence/server-review-f6b4e0fb/verify-bindings.py
```

The verifier uses only exact Git objects, Node's standard library and the existing guard. It never reads production configuration or prohibited parking files. Its `verification.json`, `server-only-legal.txt` and `combined-legal.txt` are the independent receipts.

## Exact-head CI

Read all five completed workflow runs on **f6b4e0fb**, including jobs and the logs for every red job. On `server/platform-sweep-22-r`, eight jobs succeeded, two failed only for this fold and one configured schema gate was skipped:

| Job / run | Result |
| --- | --- |
| Frontend Lint And Build, job **125475313621**, [Baseline 41503086655](https://github.com/iamnaym0ri/rora/actions/runs/41503086655) | **red** at Build frontend: exactly the five binding mismatches and missing stageTransport |
| Legal Artifact Integrity, job **125475314214**, [Backend 41503086601](https://github.com/iamnaym0ri/rora/actions/runs/41503086601) | **red**: exactly the same six issues |
| Admin Control Plane, Backend Syntax Gate, Protected Data Codec | success |
| Backend Vitest (whole suite), Embed Worker Proofs, Security Node Suites | success |
| History Secret Scan, Tracked Source Secret Guardrail, [Secret 41503086607](https://github.com/iamnaym0ri/rora/actions/runs/41503086607) | success |
| Public Schema Exposure Gate | configured skip, not counted as a pass |

The corresponding `-22` Baseline run [41503086366](https://github.com/iamnaym0ri/rora/actions/runs/41503086366) has the same frontend failure (job **125475312559**), also verified to contain only those six issues; its other three jobs succeeded and schema gate was skipped. The `-22` secret run [41503086374](https://github.com/iamnaym0ri/rora/actions/runs/41503086374) passed both jobs. Across both branches: **13 successful jobs, three red instances of the two named jobs, two configured skips**. No other failure was found.

This matches the coordinator's explicit exception for this bindings-only server fold. No guard was weakened, skipped or bypassed. The final combined client/assembly source must pass every required job; this review does not waive that gate. Raw CI logs were not committed; `exact-head-ci.json` and `ci-failure-excerpts.txt` retain the summaries and exact six-error excerpts.

## Disposition

- **PS-FUNC-IOS-740:** binding dependency accepted/implemented. Android's functional review, ordinary build, final client source, native-picker reproduction and installed/live proof remain separate. No claim about an iOS-native cause or fixed phone behavior.
- **PS-FUNC-IOS-732 / PS-FUNC-API-070:** #1824 source/disposable acceptance carries by product identity. Still fixed-unverified pending the release's live proofs. No database suite was needlessly rerun.
- **PS-3.26:** remains in_progress. No new finding or product defect from this fold.
- **Unresolved outside this delta:** 740 reproduction; 731/#286 fresh-post proof; 069 portal; 2.2.4 assembly and owner-granted release. Phone checkpoint #1821 is unchanged.

Next: Android incorporates f6b4e0fb once and publishes the cumulative 2.2.4 client source after its guarded ordinary build and exact-head CI. Server/coordinator schedule the separate client review and assembly. No install or production action is authorized by this pass.

MAIN UI TOUCHED: none by this delta or reviewer. Skills used: none; GitHub connector read-only. No phone action, build, install, migration apply, production read/write, deploy, environment change or email. Five inherited untracked entries preserved.

CONTEXT FILE: `docs/reports/platform-sweep-2026-10/imac/context.md` at the accompanying documentation commit. Previous completed server pass #1824 is documented at `6c031e4c9b145ac898e476205b6d398cd9c6e87e`.

/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/server-review-f6b4e0fb.md

/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/evidence/server-review-f6b4e0fb/
