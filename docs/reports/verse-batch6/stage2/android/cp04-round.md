# CP-04 role correction and Windows build-gate dependency

26 October 2026. VERSE-B6S2 revision2, task `android-incorporate-server`, execution `android-mvpkwt1t-ucps6`, retry a2; input server #883 / `1b8e3b64-33b6-4ac7-a44e-040c8643bcfa`.

**The requested role-copy correction is implemented and verified. The CP-04 Android build cannot proceed because the new server-owned freeze scanner resolves imported files incorrectly on Windows. No APK was packaged or installed.** This handoff is a contract-request, not the CP-04 client-round. The server can resolve the dependency; no owner action is needed.

## Exact source and retry reconciliation

- Client base `aa9a7b8aedfb82dc80b20d48319fed6275672df6`; consumed **server `7f8e1121d28490f77ad441bb15dcae9ee9153d5c`**, merged in `59eaef7c29dd42ac60951622d586bbb7134318f5` without rewriting published history. All seven supplied artifact hashes match. Backend and shared/contracts equal the exact server source.
- Product correction and dev harness: **`f87998ecadbadc8f0b9d79522a56aaf095462e2f`**. The final handoff commit adds only reports/evidence/context; its source tree remains this product tree. The newer server branch `5b2ca9ee` is not a consumable source for this round and was not merged. SR-ROLES-CAS-01 remains scheduled for CP-05 per #889.
- Before any mutation, retry a2 checked local/remote branches, this execution's board messages, installed APK and app data. Local and remote Android were aa9a7b8a, tracked tree clean, only the nine inherited groups and two prior private evidence files untracked. The a1 interruption performed no install, build or publication. A16 installed APK remained `962dbcacbe1a902fdbc46dba60d7d52a24356f79f852f3dedca402a902e11153`, account30, zero drafts/actions. No uncertain side effect was repeated.

## Implemented: CP04-ROLES-COPY-01

`memberGovernance.js` maps all eight `CUSTOM_ROLE_REJECTION` values to actionable plain sentences. The editor reads each `rejectedRoles[].reason`, uses the submitted role name where available, and retains the draft. This includes the reachable `over_limit`, `unknown_capability` and `owner_exclusive_capability` cases. An unknown future reason gets a safe refusal, not its raw code.

`CommandRolesPage.jsx` now names `roles[]` from `409 ROLE_IN_USE`, including a role missing from the stale submitted list, and reloads GET `/roles` before another save. It does not convert an ordinary Save into a removal confirmation or silently add `removeRoleIds`. The existing draft and result/journal boundaries remain. No wire contract or authority changes.

The isolated CP04 harness adds refusal/conflict samples, native review selectors, and the existing keyboard/field-reveal/Back hooks for the next phone proof. It remains dev-only with synthetic account999071, in-memory requests and self-only CSP. Its fixture APK was not built. The ordinary bundle's fixture-absence check is still required once the scanner permits a build.

## Contract request: CP03-FREEZE-WIN-01

**Bound to latest consumable server-source7f8e1121. Build-blocking on Windows.** Server owns the scanner; Android has neither edited it nor bypassed it.

Reproduction (normal release-profile command, relay android-build approved):

```text
pwsh -File docs/batch6/stage2-android-tools/build.ps1 -Worktree C:/rw/main-b4 -Tag cp04-family
BUILD head=f87998ecadba dirtySrcFiles=0
operations isolation:17 files clean
operations contract:15 PASS lines, then abort
Error: ENOENT ... open 'C:\commands\commandConfirmation.js'
  destinations.mjs:40 read
  destinations.mjs:307 reachableBodies
  destinations.mjs:333 analyseComponent
  destinations.mjs:384 buildDestinationBehaviour
BUILD FAILED at build:mobile
```

`backend-logic/tests/commandPanelFreeze/destinations.mjs:87` currently returns:

```js
candidate.slice(FRONTEND("").length).replace(/^\//, "")
```

On Windows this retains a leading backslash. The later `resolve(sourceRoot, fromFile)` treats it as drive-root relative, dropping `C:\rw\main-b4\rora-frontend\src`. The isolated `path.win32`/`path.posix` reproduction in `cp04-round-evidence/scanner-windows-repro.{mjs,json}` establishes that exact difference and a portable alternative; it does not load or patch the scanner.

Suggested server-owned correction: use `path.relative(FRONTEND(""), candidate)` and normalize separators to `/` before returning the source-relative name; reject outside-source results as appropriate. Add Windows and POSIX path coverage to the scanner contract, keep true-absence negatives, and return one consumable source. No frozen-value regeneration should be needed for this path fix. Please run the normal isolation/operations/freeze chain against this exact client tree as well as the scanner tests. Android will verify the unmodified normal build gate on Windows after consuming it.

The server/iMac9813/9813 passes on aa9a7b8a+7f8e1121 remain valid for their environment. They do **not** certify this Windows build. The previous 9527/9608 client delta is superseded by the server reconciliation, not renamed a PASS. This new failure occurs before the local freeze comparison.

## Evidence and states

- **I / fixture:** new copy suite5/5, including real server normalizer rejection results, all declared reason codes, named concurrent held-role conflict and unknown-code fallback. Combined copy+CP04 delta23/23. Full unchanged163/163 family evidence carries from aa9a7b8a; it was not rerun.
- **C/I:** Phase6 **39/39** with the server test unchanged. The first direct invocation failed with `ERR_UNSUPPORTED_ESM_URL_SCHEME` because that test imports absolute Windows paths. A transparent frontend test-only `--import ./rora-frontend/tests/helpers/windows-esm-paths.mjs` adapter converts drive-path imports to file URLs; it changes no assertion or product. The initial raw error remains `phase6-before.txt`; the supplied pre-change result was38/39, so that file is not falsely presented as a local38/39 run.
- **I / browser:** six real-component captures, refusal+conflict in Reader/Hub/Showcase. All show the reason text, keep `Helper renamed`, settle the refused operation, issue exactly one PUT, and issue a final GET for409. Zero pageerrors and horizontal overflows. Images were visually inspected. `browser.json` preserves requests and rendered copy. Browser proof is not phone proof.
- **C:** lint0errors/1existing-style fixture Fast Refresh warning; diff check;7/7artifact hashes; existing legal bindings for the two changed product files: none; `activationAllowed=false`. No Main, native or Android-authored backend/contract changes.
- **Build:** ordinary gated attempt fails as above; no `s2-cp04-family.apk` or `s2-cp04-fixture.apk` exists. No fixture build, cap sync, Gradle, install or production step ran. Raw failure retained.
- **P2:** none new. Read-only A16 inspection only. Before/after account30, journal,0drafts/0actions, localStorage, session/cookies, route and scripts are identical. Installed timestamp remains26Oct03:06:01; APK remains the previous962dbcac. No device tap, lock acquisition, account switch or setting change. Final lock/forward absent and keyboard closed.
- **D:** no new database access/proof. The [per-setting table](cp04-setting-proof-table.md) attributes carried server route/model/disposable proofs and explicitly separates source-only, fixture, DB and pending installed links. **O:** prior DESIGN GATE only; no CP04 acceptance.

Proposed register states: **CP04-ROLES-COPY-01 → source-fixed**, scoped client copy/conflict behaviour; **CP03-FREEZE-WIN-01 → reproduced**, server build dependency. The family IDs in the table retain their prior source/fixture states; no blanket installed or reviewed promotion. CP04-DECL-01 and CP04-GRANTS-UNAVAILABLE-01 consume reviewed server contracts but still need the client round. CP-03/04/09 and B6-2.05/06/07/08 remain in_progress; no M01–M40 or done state changed.

## Remaining limits and next action

Server fixes CP03-FREEZE-WIN-01 first. Android then consumes it, passes the ordinary gate, makes gated fixture/ordinary builds, freshly checks owner use and preservation, installs in place, drives only fixture writes and ordinary read-only smoke, and publishes **one** client-round. The iMac's CP04 adaptation and server's round-contract occur on that round, not on this checkpoint.

The table contains every CP04 control family and names its missing links; source-only paths and the complete report-intake/revoke journeys still need composed/installed evidence. Grants' server route/model proofs are distinguished from fresh disposable-DB evidence. Migration dependencies and stored-manifest refresh stay release-only. CAS is reserved for CP05. CP05–07, CP08 dispositions, broader CP09, release and owner standby remain outstanding.

**Skills used:** Impeccable08d5b470 clarify/harden drove per-reason repair instructions, no raw-code fallback and preserved drafts; operate/distill/layout/typeset/craft-floor kept the accepted task pages and three schemes intact. adapt.native/android drove reuse of the existing fixture keyboard/Back hooks, with no phone claim. Vercel063bee94/rules434b7f91 command.md informed visible in-place errors and focus/draft preservation. Playwright skill used a named CLI session and fresh actual-component locators; Android phone skill used read-only preservation/status inspection. No kit launcher, installer or hooks ran. Validation: COPY tests and six renders; physical proof deferred by the real build failure.

**MAIN UI TOUCHED: none. VERSE DIRECTION: D3/D4/D12 source/fixture evidence carried; specific refusal/recovery copy improved this turn, no new physical certification.** The accepted shell, recipe layouts and Design Studio remain unchanged.

Owned Playwright session `cp04-round` closed; owned Vite4197 process stopped after matching its command line. No other process/session touched. Inherited untracked groups and two private files preserved.

CONTEXT FILE: `docs/batch6/agent-context/android.md` at the full publication commit in the handoff.

C:/rw/main-b4/docs/reports/verse-batch6/stage2/android/cp04-round.md
C:/rw/main-b4/docs/reports/verse-batch6/stage2/android/cp04-setting-proof-table.md
C:/rw/main-b4/docs/reports/verse-batch6/stage2/android/cp04-round-evidence/
C:/rw/main-b4/docs/batch6/agent-context/android.md

