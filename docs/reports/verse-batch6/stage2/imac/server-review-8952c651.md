# Server delta review: 8952c651

**Verdict: CHANGES-REQUIRED on `8952c651ebfa1cb74326304c8f929cf4f1ac2646`.** The role compare-and-set implementation passes independent source, HTTP-fixture and disposable-database review. One new portability test fails because W6 treats a file URL pathname as a filesystem path. Correct that test and the migration ledger's stale “No DROP” sentence; carry the successful checks below.

This is the authorized desk-only delta from `7f8e1121d28490f77ad441bb15dcae9ee9153d5c`, composed with android `b396a8ab60fe6fcd03a7ec69ff8b847114a2ba01`. Task `imac-review-server`, execution `imac-mvpmj5na-3j71s`, input #894 / `9a2e7e21-4283-4773-bf6f-2d865a8228b2`. iOS report parent: `d042aeefc1d4c74ecb2073d4eb0d4fc08b4a5693`. The publication commit is named in the relay handoff.

Evidence codes: **C** source/contract inspection; **I** isolated fixture execution; **I / disposable DB** actual local PostgreSQL execution. No new **P2**, **D** or **O** phone, deployment or owner-acceptance evidence. P1–P5 and W1–W6 below are test names, not phone evidence.

## Findings requiring follow-up

### CP03-FREEZE-WIN-02 — W6 cannot read its source files through a file URL pathname

**P2 verification defect; reproduced; server-owned.** Parent item: CP03-FREEZE-WIN-01. At `backend-logic/tests/commandPanelFreezeScanner.contract.mjs:133`, the new W6 guard uses:

```js
const here = nodePath.dirname(new URL(import.meta.url).pathname);
```

Its next read, at line 138, passes this directory to `fs.readFileSync`. A URL pathname retains percent escapes, and a Windows drive URL has a leading slash. These are not native filesystem paths.

- **Actual execution:** the exact scanner in an isolated checkout named `space checkout` aborts with ENOENT for `space%20checkout/backend-logic/tests/commandPanelFreeze/destinations.mjs`. Raw failure: `scanner-space-path.txt`.
- **Pure cross-platform reproduction:** executing the exact expression with `path.win32` for `file:///C:/rw/main-b4/...` produces `\C:\rw\main-b4\...`, rather than `C:\rw\main-b4\...`. Windows and POSIX space cases also fail. All three results are retained in `portability-probe.json`; this is not an actual Windows-host run.
- **Proposed correction, scratch only:** import `fileURLToPath` from `node:url`, then use `nodePath.dirname(fileURLToPath(import.meta.url))`. The otherwise identical scanner passes **21/21** in the same space-containing checkout (`scanner-space-proposed-fix.txt`). No backend edit is committed by the iMac.

Server should apply that correction and retain a regression for encoded directory names and Windows drive URLs. The normal freeze gate itself passes below; this finding concerns the newly supplied standalone scanner contract. It is not evidence that the Android build gate still fails, nor a runtime privacy or authority defect.

### SR-MIG2-LEDGER-01 — migration #2 sensitivity summary contradicts its SQL

**P3 documentation mismatch; reproduced; nonblocking to the implementation review.** In `docs/reports/verse-batch6/stage2/server/migrations-stage2.md:9`, row #2 still says “No DROP”. The re-hashed migration drops its draft four-argument `apply_verse_custom_roles_v1` overload at SQL line 117. The release proposal and SQL comments correctly explain this change: it replaces an unpublished draft signature before any production application, not a table or data drop.

Update the ledger to name that draft-overload DROP explicitly, preserving the existing no-backfill/no-row-rewrite and auth-sensitivity statements. Preparation was pre-approved; production application still requires the owner's written grant in the direct server session. No production catalog was accessed to infer application state; the unapplied status is the supplied release record.

## SR-ROLES-CAS-01: reviewed server implementation

**C / I / disposable DB.** The S2-19 contract is additive. GET and successful PUT expose `rolesRevision`. PUT accepts optional `expectedRolesRevision`; malformed values return **400 ROLES_REVISION_INVALID**, stale values return **409 REVISION_CONFLICT** with current roles and revision. Omission preserves the prior last-write-wins contract for old clients.

The revision derives from the raw stored role definitions. The route validates its format, compares the read revision, and passes those exact definitions as `expectedRoles` into the model. The model's only behavioral delta is forwarding the optional `p_expected_roles` RPC parameter. After existing holder locks, the SQL locks the Verse row and compares the stored roles to this expected JSON before any update. A concurrent winner therefore causes a no-write conflict even when both routes initially read the same revision. Existing owner checks, role-holder protections, service-role-only function access and member-assignment validation are retained.

| Independent check | Result | What it establishes |
|---|---|---|
| `verseCustomRoleIdentityPgProof.mjs` | **22/22** | Migration applied twice; the intended five-argument function replaces the draft overload; four-argument callers use the default; grants, non-owner refusal, existing holder/assignment protections and rollback pass. |
| Same proof, R10 | **positive and negative controls pass** | Two connections: the second save waits, then conflicts and preserves the first save with CAS; omitting the expected roles reproduces the lost update. |
| `verseB6S2CommandPanelWritesPgProof.mjs` | **64/64** | Actual route handlers and model through a REST-shaped adapter to PostgreSQL: stale 409 causes no write statement; current revision persists and matches a fresh GET. |
| Current panel proof against prior 7f8e1121 implementation | **62/64; R7 and R8 fail** | Reproduces the missing revision protection/round-trip before this change; raw failures retained. |
| Governance HTTP fixtures | **129/129** | Real Express validation path: malformed revision 400, stale read 409, simulated under-lock conflict 409, omitted revision compatibility, and existing authority cases. |

The disposable route proof installs fixture identity and skips authentication/rate middleware; it does not establish deployed authentication. The separate HTTP fixtures and unchanged authority source carry their own scope. PostgreSQL here is embedded **18.4** bound to loopback, replacing only the Docker launcher; the server's PostgreSQL 17 receipt is supplied evidence, not rerun on 17 here.

Migration #2 SHA256: `f0b74f2b882cdaa1be906809c990f0021630a457d856c9d1b9dc53f2d3c82fc1`.
Rollback SHA256: `efa74cbafbca9c59178f544b5923bc28ae16a98eba00bc31fa63a0c399df0306`.
Both match the release record. The rollback drops either draft signature, restores the original membership RPC, and does not restore already-cleared holder data. No table is created by this delta. Migration #2 must precede the new API: the documented pre-migration fallback has only the route's read-time comparison, not the atomic SQL guarantee. Old clients that omit the revision remain intentionally unprotected against this lost update. Android must adopt the revision and retain the draft on conflict before the new client behavior can be called complete.

The admin/config governance write remains outside this role-page CAS contract; it changes the subsequent role revision. This source review does not claim CAS on every historical governance writer.

## Portable scanner implementation and frozen values

**C / I:** `paths.mjs` uses platform-relative paths and normalizes separators for emitted source identities. Relative imports stay inside the client source root; missing modules and paths outside that root are refused. `destinations` and `intentSurface` consume this helper instead of slicing a root string. Dynamic module imports use `pathToFileURL(...).href`.

- Exact scanner in a space-free POSIX checkout: **21/21**. P1–P5 still find real confirmation/inline errors; N1–N5 still reject true absences. W1–W5 cover win32/posix path shapes and the old drive-rooting negative control. W6's own host-path defect is reported above.
- On client b396a8ab: operations isolation **17 clean**, operations **18/18**, freeze **9813/9813**.
- After converting **1,372 client text files** to CRLF in a separate snapshot: freeze **9813/9813**.
- All frozen files are byte-identical to 7f8e1121. No frozen value or baseline was regenerated or edited.
- Execution, Phase 4 and Phase 6 contract files are byte-identical to their predecessors after undoing only the new `pathToFileURL` import/wrapping. No assertion was loosened. Recorded in `source-contract-imports.json`.
- Phase 6 on b396a8ab is **39/39**. This supports CP04-ROLES-COPY-01's source correction; the client-round review still owns the user-visible result and phone proof.

The scanner is a bounded source heuristic. Passing it is not proof of physical confirmation, keyboard behavior, runtime authority, or every request outcome. There was no build, install or Windows-host execution in this review.

## Legal, release and prior evidence

**C:** recursive comparison of `shared/legal/release.json` finds exactly one changed value: `/sourceBindings/backend-logic/verseArch/verseModel.js`. It equals the actual file hash `ad4b8a5fa7e73d277555f656681f36a550876c8d06c1e596a49d45c2c821323c`. The model diff only adds and forwards the optional CAS parameter; no legal semantics changed. `activationAllowed=false` remains.

**SR-FREEZE04-MIX-01 reviewed:** the new annotation correctly distinguishes **93 intended + 70 scanner-only + 1 mixed = 164**, zero unclassified. It identifies the mixed `sheets.commandPanel.http.direct` array and the two additional recovery-helper routes. The original strict-value failure remains historical evidence; the annotation does not rename it a pass. No frozen-value correction is needed.

Prior managed-asset guards, byte-access protections, resource operations and unrelated migration proofs carry by source equality. This delta adds no storage/purge paths and relaxes no inspected authorization. Release §0 owner #134 D1–D6 remains the previously reviewed release ordering; the migration #2 hash/signature updates do not authorize production work. The small ledger mismatch above remains explicit.

Supplied, not rerun here: Execution **146/150** (four inherited failures), Phase 4 **17/18** (`storedBytes` inherited), Interpretation **35/36** (inherited), Phase 8 **408/408**, authority parity **7/7**, matrix **6/6**, whole backend **2773/2779** (same six inherited failures). Earlier independent passes on unchanged code carry. **SR-TEST-INH-01 stays open**; no baseline failure has been renamed PASS.

## Evidence provenance and limits

Both remote branches were fetched. All nine input artifact hashes match (`input-hashes.json`). The change list and legal/frozen/migration hashes are retained. Tests use archived exact sources inside the managed worktree's untracked `.b6-builds/server-review-8952c651/`; no backend/client changes enter the iOS commit.

The first three PostgreSQL launches failed during local engine initialization because one existing dependency tree expected missing `libicudata.77.dylib`. Those failures are retained as `*-initial-environment.txt` and `pg-test-runs.json`. Pointing only the new isolated snapshots at an existing working dependency tree allowed the unchanged proofs to run. No package installation, shared-tree mutation or assertion change was required. Completed engines were stopped. See the evidence README for commands and launcher scope.

Only reports, evidence, context and the iMac index are authored this turn. Five inherited untracked groups are preserved. No phone interaction, native/UI edit, build, install, real-account action, production database access, deployment or environment change occurred.

## Register proposals and next action

| ID | Scoped proposed state |
|---|---|
| SR-ROLES-CAS-01 | **reviewed, server half**, with source/HTTP-fixture/disposable-DB proofs; client adoption and installed behavior pending |
| CP03-FREEZE-WIN-01 | implementation source/fixture checks reviewed; successor standalone-contract gap CP03-FREEZE-WIN-02 prevents complete portability acceptance |
| CP03-FREEZE-WIN-02 | **reproduced**, new server finding; replace W6 URL conversion and retain a regression |
| SR-MIG2-LEDGER-01 | **reproduced**, new nonblocking documentation mismatch; batch the sensitivity wording correction |
| SR-FREEZE04-MIX-01 | **reviewed** annotation; original failing evidence retained |
| CP04-ROLES-COPY-01 | source correction independently confirmed by 39/39; no whole client/installed promotion |
| SR-TEST-INH-01 | remains open with its existing provenance/dispositions |

CP-04, CP-09 and CP-10 remain in progress. No coordinator milestone or canonical register row was edited. The per-setting proof table and independent iPhone adaptation remain obligations of the forthcoming validated CP-04 client-round.

**Skills used:** Impeccable `08d5b470`, text only; kit 123/123 SHA256 entries verified, manifest `d68a789dbf4e4d387b238ea3f902a6562c8c37740bb5097e1eb0c0702d44a3a6`. `harden` prompted concurrent-save negative controls and platform/path boundary checks; artifacts are the R10 proof and portability probe. `clarify` kept conflict outcomes, mixed provenance and migration sensitivity separate; validated against route/SQL source and the amended annotation. Required native/layout/audit references were read in this conversation; no native proof or UI decision is claimed. No launcher, installer or hooks ran.

**MAIN UI TOUCHED: none. VERSE DIRECTION: none this turn.**

Next: server corrects W6 and the ledger in its next meaningful source, reruns the targeted scanner regression, and carries the successful CAS/freeze evidence. Android adopts S2-19, preserves the draft on conflict, and publishes the CP-04 family round with its per-setting table. No owner action is needed for these findings.

CONTEXT FILE: `/Users/josh/Projects/rora-main-b4/docs/batch6/agent-context/imac.md` at the report publication commit named in the relay handoff.

/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/stage2/imac/server-review-8952c651.md
/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/stage2/imac/server-review-8952c651-evidence/
/Users/josh/Projects/rora-main-b4/docs/batch6/agent-context/imac.md
