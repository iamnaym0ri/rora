# Server review: fb33769f

26 Oct 2026 UTC. VERSE-B6S2 r2 / `imac-review-server`, execution `imac-mvoigbq4-mjjsg`, input #814 `adb79baa-6804-4e53-9e6b-4dc10d6c3f07`.

**Verdict: changes required solely for carried SR-CE9-01. The turn-7 delta passes its scoped review.** Exact source `fb33769f644258913637b24703deca2ccea73210`, fetched from `origin/server/verse-b6-s2`, base `ce9961cdcfc1e4e55339491ed49ff795db66fdcc`. Client inspected for freeze/assertions: `86a9781b093edfebb9a758d49e1b199518bbae94`; comparison client `0e53d65d83bde9281eab6becbf0eabe49c069255`. Report branch `ios/verse-b6-s2`, parent `9d04db6f71fb64767d866d47b3426b1825d99971`; pushed report commit is in the handoff.

## Reviewed delta

### SR-D55-01 — CP-04, LG-ALL-members-05 / proposed members-14

**C/I: promote the scoped repair to reviewed.** Without `apply_verse_custom_roles_v1`, confirmed removals that need any holder cleared return `503 ROLE_REMOVAL_UNAVAILABLE`, reason `holder_clear_requires_upgrade`, before governance or membership writes. This includes inactive holders. A mixed removal and relabel is wholly refused. The route no longer calls the unsafe clear and `clearCustomRoleFromMembership` is removed from the model. Read-only refusals remain; changes clearing nobody still save.

Independent proof retained the original late-mutation fault injection: a timeout or reassignment commits immediately before the old mutation RPC. The same two tests **fail on ce9961cd** (the concurrent value is lost) and **pass on fb33769f** because its typed refusal precedes that RPC entirely. Five additional tests inject each change after the actual holder query resolves, check left/banned holders, and check mixed removal/relabel. All five confirm the expected state is preserved and no non-RPC write is attempted; membership mutation is never called. These are isolated HTTP/model fixtures, not PostgreSQL concurrency tests.

The server's updated governance suite passes **65/65**. Its migrated-path fixture now checks the route's mapping of the database answer; actual migrated writes retain the prior SQL proofs, not a new in-memory persistence claim. Migration #2 itself is byte-unchanged and remains unapplied.

The contract, migration ledger, historical turn-4 note and release proposal now require **#2 before the API**. This means before the API, not necessarily first among the three independent migrations. Without it, held-role removal is unavailable. The named residual race—removing an unheld role while a new assignment arrives—can leave an undefined custom-role id with no capability; #2's assignment guard prevents that in the release composition. No authority widening or silent holder overwrite remains in the reviewed fallback.

### CP03-FREEZE-01 — foundation for CP-02

**C/I: reconciliation reviewed for client 86a9781b.** Structural JSON comparison confirms exactly:

- `sheets.commandPanel.http.viaImportedHelper`;
- `embedded.controlSurface.http.viaImportedHelper`;
- `embedded.resources.http.viaImportedHelper`.

Each complete old/new HTTP object equals the request's `before`/`proposed` values. `direct`, `viaClient` and every other field remain equal. No other frozen file changed; source line-number regeneration was not applied. Independently ran the exact freeze against the exact client: **9603/9603**. No regeneration was performed by this review.

The removed names are inventory changes, not removed exports. `commandResult.js` is byte-equal across 86a9781b, 0e53d65d, installed parity client 01b9bddb and live R9a2ca7cc, retaining `completed` and `failed`. The new `commandOutcome.js` uses these exports. Tracked-source scans of admin portal and iOS native at server fb33769f, client 86a9781b and iOS 9d04db6f find no `commandResult`/`commandOutcome` importer. Older embedded clients keep their bundled helpers; this change creates no native or admin import dependency. This is source compatibility, not a new phone observation.

### Execution assertion 224 and Phase 8 receipt

**C/I: obsolete implementation assertions, restated with scoped evidence.**

| Combination | Execution | Phase 8 |
|---|---:|---:|
| Original ce9961 assertions + client86a9781b | **144/149** | **407/408** |
| fb33769f assertions + client86a9781b | **145/149** | **408/408** |
| fb33769f assertions + client0e53d65d | **145/149** | **408/408** |

The execution regex now accepts exactly `normalizeCommandResult(raw, identity)` or `normalizeCommandResult(intentOutcome(raw), identity)`. Runtime probes exercise the wrapper with role-removal unavailable, multi-attachment unavailable, uncoded 503/500 uncertainty, pending review and removed-role refusal. Identity, message and result state remain normalized. Undefined results never become confirmed success.

The receipt renders `result.message` instead of raw applied/notApplied keys. The revised assertion retains persistence/accessibility/clear checks and checks each current literal `partiallyApplied({...})` call for a message plus both outcome-list uses. Independent in-memory mutation checks execute that exact assertion: removing a message, removing the applied-list use, or removing the notApplied-list use is rejected. Actual partial output describes both the saved resource and unfinished placement. **12/12 receipt/outcome checks.** No source file was mutated for these checks.

This is a static check of current literal call sites plus the listed runtime cases, not a general proof of all future syntax or phone rendering. The four inherited execution failures stay **FAIL** on both clients: APPROVE/DENY arm, attention auto-dismiss and H09 twice. No baseline failure was renamed PASS.

### O16 provenance correction

**C:** the three documentation edits explicitly correct five sessions to four: schema probe, bundle, S3 catalog and one follow-up. This agrees with the four `readOnly:on` JSON receipts inspected in #805. Close the receipt-count clarification only. No live access or receipt rerun; S3's separate read-path diagnosis and operator E1/E2 remain open.

## Carried finding and limits

**SR-CE9-01 P1 remains reproduced/open** (CP-04 / CP-09; `LG-ALL-members-11`, `LG-C-recipe-04`). On an invite lookup failure, `verseService.logError` places the credential-bearing relative URL in `route`, and the shared logger retains it. Source-equal `verseService.js`, `logPrivacy.js` and `verseController.js` carry the exact #813 negative and evidence; no pointless rerun. The turn-7 source was prepared before that review and does not claim to fix it. Repair the safe route template/omitted path and cover preview, accept and token-keyed revoke error siblings, preserving response and authority contracts. No owner action is required.

The remainder of #813's author-safe media, custom-role resource writes/packs, deletion-manifest and migration #3 reviews carries unchanged. No production migration has been applied; #3's note-text policy and S2-DEL-02 pending-purge release decision remain owner/operator matters. `maxFiles=1` until the required live receipt. Full account purge and final client/device paths remain unverified. CP-02's design gate still precedes page families; android #812 is contract preparation, not an installed client-round.

## Evidence and disposition

- Seven supplied artifact hashes match; changed `verseModel.js` legal binding matches; `activationAllowed=false`. Existing dependency manifests match the prior extraction, and dependencies were reused without installation.
- New independent tests: governance65/65; original-race2/2 on successor versus0/2 on base; extra refusal5/5; receipt/outcome12/12; freeze9603/9603. Assertion comparison results above are retained in full.
- Supplied whole-backend result **2687/2693**, same six inherited failures, is not a new iMac full-suite run. Prior and supplied SQL31/31, Phase6/confirmation/authority, four inherited legal issues and unchanged managed-image/byte-access proofs carry with their prior scope.
- **Implemented:** server's turn-7 delta. **Independently reviewed:** the scoped delta above. **Installed and observed:** none this turn. **Owner accepted:** not claimed. **Unverified/open:** SR-CE9-01 and the named delivery/live/device prerequisites.
- Register proposals: SR-D55-01 → reviewed (server scope); CP03-FREEZE-01 → reviewed for86a9781b; O16 count clarification resolved; SR-CE9-01 remains reproduced. CP-02/04/09/10 stay in_progress; no whole-row, live or acceptance promotion.

**Skills-used:** Impeccable `08d5b470`, operate/harden concurrency and permission/error states, read as text earlier this session; verified kit123/123 provenance carries. The decision was to prove the original late-write failure and the no-write refusal separately, and to retain the four execution failures while testing the new outcome wrapper. Artifacts: race probes and receipt/outcome probe; validation above. No launcher/hooks/UI edits.

**MAIN UI TOUCHED: none. VERSE DIRECTION: none this turn.** P2: no new physical proof. I: isolated checks as labeled. C: source/provenance. D/O: no deploy or owner acceptance. No phone/build/install, production read/write, environment or native/shared-client changes. Five inherited untracked groups preserved.

Fresh session: `docs/batch6/agent-context/imac.md` and the iMac section of `docs/reports/verse-batch6/index.md`. Next server action is SR-CE9-01 in its next meaningful source; re-review only that delta and any named new changes. Keep these passes.

/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/stage2/imac/server-review-fb33769f.md
/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/stage2/imac/server-review-fb33769f-evidence/
/Users/josh/Projects/rora-main-b4/docs/batch6/agent-context/imac.md
