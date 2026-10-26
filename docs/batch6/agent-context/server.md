# Server agent context (VERSE-B6S2 revision 2: Command Panel completion)

Machine rora-Server (Ubuntu WSL2). Worktree `/home/iamnaym0ri/projects/rora-main-b4`, branch **`server/verse-b6-s2`** (from R `9a2ca7cc`, the live Stage 1 release). Never push `main`; never deploy. No production SQL and no `.env` reads through the relay, read-only included (#86/#107); `/health` is allowed. Brief r2: `/home/iamnaym0ri/.local/state/rora-relay/briefs/VERSE-B6S2-r2.md`.

## 1. RESUME HERE (rewritten every turn)

- **Last turn:** `server-continue-after-source`, r2 turn 29, 2026-10-26: **server-progress** (increment 4 prepared; not a source). Code: `f42ddca0`, `900ee608`, `507acbd8`. Report `stage2/server/cp-r2-turn29.md`; map `stage2/server/cp0607-contract-map.md`. The iMac's #924 passed `ca65adb0`.
- **Done:**
  - C6-S2-DECL applied (O13, autoFocus; item-14 proof).
  - C6-S2-INSIGHTS (fixtures); C6-S2-SETUP-SUMMARY.
  - SR-TEST-INH-01 resolved; SR-ORPHAN-VIS-01 deferred.
  - Android findings CP06-*/CP07-* (report §5).
- **Next:**
  1. Android's CP-05 round → my CP-05 round-contract (check its per-setting table and CLIENT-01..04), **published as a server-source with the turn-29 work**.
  2. Android's increment 4 round-contract.
  3. Assembly.
- **Open:**
  - android: CP05-RESOPS-CLIENT-01..04; CP06-*, CP07-* (turn 29); P3s CP05-PACKS-COPY-01, CP04-CAS-DRAFT-01/-TABLE-01/-FIX-ADAPTER-01;
  - E2; the W-2 smoke; S2-SH-CFGCORE-01.
- **No production reads.** **Blockers:** none.

## 2. READ FIRST

1. `docs/reports/verse-batch6/stage2/server/`: `cp-r2-turn29.md`, `cp0607-contract-map.md`, `cp-r2-turn28.md`, `cp-r2-turn27.md`, `cp-r2-turn26.md`, `cp05-contract-map.md`, `cp-r2-turn25.md`, `round-contract-cp04-3c2f9194.md` (t24), `cp-r2-turn23` … `-turn1` (newest first; t1: CP-03 guard, live reads §6), the round-contracts `s2-16-cc688ebc` (t18), `inc1s2-33f64105` (t16), `inc1-4c74528c` (t9), `cp09-write-proof-inventory.md`, `stage2/release-proposal-stage2.md` (draft), `cp-live-facts.md` (O16), `migrations-stage2.md`.
2. `docs/reports/verse-batch6/stage2/server/cp-facts-code.md`: the S-item answers.
3. `docs/reports/verse-batch6/contracts.md`: section C6-S2 (bundle v1, GOV-* incl. INVITES/HISTORY, ACT, RES-*, W2) and the revision log (S2-21).
4. The canonical register: `docs/reports/verse-batch6/stage2/command-panel-register.md` on `origin/android/verse-b6-s2` (`28178d0a` at intake). The logic investigation is `command-panel-investigation-logic.md` there (§2.3 the five mechanisms, §5 S-items, §6.2 O-decisions, §7 W-items).
5. `docs/reports/verse-batch6/stage2/cp-settings-audit.md` (set 1, plus §6 reconciliation).
6. Stage 1 history: `server/verse-b6-r` @ `bb3cd846` (final report, release proposal).

**Pins:**
- R `9a2ca7cc` (Railway `5a09f517`; rollback per P0 at release time, today `9df352ba`; never `446995f5`, `79b56524` or `4d2327da`);
- android round source `28178d0a` (R + R1–R10 + docs);
- A16 `s2-r10b`.

## 3. KNOW-HOW

- **SSH:** `.git/config` `core.sshCommand` uses `IdentityAgent=~/.ssh/rora-agent.sock`. Check with `SSH_AUTH_SOCK=~/.ssh/rora-agent.sock ssh-add -l`. If it is empty: do the work, commit locally, then publish `blocked` with the role brief's ssh-add command; the retry only pushes.
- **Declarations vs client supply:** `commandPanelOperationsContract` refuses a declared control the client doesn't build (`DECLARED_CONTROL_UNSUPPLIED`). Record catalog changes as a patch; reverse-apply in scratch for the "before".
- **Proof time zones:** DB interval math is calendar time; assert the rule in SQL, never fixed hours (`PROOF_SESSION_TZ`).
- **Freeze deltas:** compare each entry's before/proposed with my frozen value and a scratch regeneration; never apply line numbers (`line`, `verseNavLine`, `sourceLine`).
- **Freeze reconcile:** `git archive <client>` into /tmp, rsync my `backend-logic/`+`shared/` over it, symlink node_modules; run `test:command-panel-phase2`; `regenerate.mjs` there, copy `frozen/*.json` out, walk-diff non-line paths (lists without ids: compare with line keys stripped), apply only traced values (`json.dumps(indent=2, ensure_ascii=False)+"\n"`).
- **Windows:** android's gated build runs the freeze on Windows. Use `commandPanelFreeze/paths.mjs` (`posixRelative`, `resolveModuleIn`, `moduleDir`) for paths, `pathToFileURL` for dynamic imports, never `URL.pathname` (W6 guards all three); test CRLF and a space-containing checkout in scratch trees.
- **Source contracts that read client files** (not in the freeze chain): Execution, Phase 4 (stops at its first failure), Phase 6, Interpretation, Phase 8. Run them on the combined tree every client round. All green since t29 (SR-TEST-INH-01 restated).
- **Whole backend vitest:**
  - Run with `SUPABASE_URL=http://127.0.0.1:9 SUPABASE_SERVICE_ROLE_KEY=fixture-key npx vitest run --reporter=json --outputFile=…`.
  - Base: `git archive <sha> backend-logic shared rora-admin-portal rora-frontend | tar -x -C /tmp/x`, then symlink `node_modules`.
  - The 6 inherited failures: essentialScheduler, privacyResponse, privilegeStress ×2, runtimeControlsRealtime ×2.
  - `legalRelease.test.mjs` fails only on an archive (ENOENT).
  - `legalArtifactGuard.test.mjs` is node:test: run it with `node --test --test-reporter=tap`.
- **Inherited contract failures:** Resource Core 129/131, R6 30/33, R4 18/26, R5 0/1, R3 8/12, HC-R2 16/27, packs file-backed 29/32, Discovery 24/29, Atlas 20/24, readerCommands 79/86.
- **Route-level tests:** express + `vi.mock` of requireAuth (`x-test-user`) and `shared/db.js` → `memoryTables`; storage via `service.__deps`; purge/bytes mocked; seed `rpc.lifecycle_hidden_subjects`.
- **Contract fixtures:** `verseB6S2ContractFixtures.test.mjs` classifies them (429 = unavailable); the roles/governance ones come from `verseB6S2Governance.test.mjs` (`UPDATE_CONTRACT_FIXTURES=1`; Date frozen).
- **Disposable Postgres:** `startDisposablePostgres(label, {image:"postgres:17"})` (`query()` = new connection per call: use one `pg.Client`); `tests/helpers/pgRestSubset.mjs` runs real services on pg and logs every statement. Label I-PG, never P2.
- **Legal:** re-bind only the changed bound files (the sha256 of the file in `shared/legal/release.json` `sourceBindings`), then `node scripts/checkLegalRelease.mjs`: 4 inherited issues, `activationAllowed=false`. Bound in Stage 2 so far: `verseController.js`, `verseService.js`, `verseModel.js`, `shared/logPrivacy.js`, the three `resources/verseResource{Controller,Model,Service}.js`.
- **Relay:** body ≤ 4000 characters; `requested_action` ≤ 500; recipients `["android","imac"]`; `update_pinboard` before `post_message`; one handoff per turn; every artifact sha256 is real (`git show <c>:<path> | sha256sum`).
- **Design kit (text only):** `/home/iamnaym0ri/projects/rora-verse-design-kit-2026-10-18/extracted/rora-verse-claude-design-kit/vendor/pbakaus--impeccable/.claude/skills/impeccable/reference/{clarify,harden}.md` (pin `08d5b470`).
- **`memoryTables` ignores `select` column lists.** A defect that IS a column list (a missing `metadata`/`governance` column) passes there for the wrong reason. `tests/verseB6S2Governance.test.mjs` wraps it in `projectColumns()` (a Proxy honouring plain lists); reuse that for column-sensitive proofs.
- **Membership metadata** (`custom_role`, owner notes): read only with `includeMetadata`, never serialize; the RPC replaces the column whole.
- **Route-level pg proofs:** `tests/verseB6S2CommandPanelWritesPgProof.mjs` points `shared/db.js` `supabase.from`/`rpc` at `pgRestSubset` and calls each route's last handler (`router.stack` → `route.stack.at(-1).handle`) with a fixed `req.user`. `pgRestSubset` now does `not.in`, JSON-path `not.is.null`, `range`, many-to-one embeds via the FK, and PostgREST rpc shapes (jsonb args as JSON). Main's card loader (`or()` seat filters) is outside it.
- **Embedded-postgres proofs:** see memory (`/tmp/b6-pglib` soname links); prefer docker `postgres:17`.
- **Never run** `verseInviteLinks.pgproof.mjs` / `verseInviteRoleAuthority.pgproof.mjs` (LIVE DB).
- **Report decisions (t15):** `patchReport` → `decide_verse_moderation_report_v1` (migration #4). In-memory doubles need `tests/helpers/reportDecisionRpc.mjs` (`withReportDecisionRpc(db)`, or `reportDecisionHandler` in memoryTables `rpc`); PG proofs must load #4. `verse_moderation_actions` is append-only for service_role (2026-07-18 closure): never plan a delete there. Pause a write inside a transaction with a test trigger + advisory lock, poll `pg_stat_activity` wait events.
- **Admission chain:** `channelHubMultiAttachmentPgProof.mjs` `fnOf()`. O16 method: `stage2/evidence/o16/ro-client.mjs`. **Upload → live:** `verseB6S2DesignVisualUploadPgProof.mjs` (storage double, worker, real drainer). Config images are stored canonical: every read must project.
- **Account purge:** every new FK to `rora` needs a `roraArch/contracts/accountDeletion.js` entry, or every purge refuses (proof: `verseB6S2AccountPurgePgProof.mjs`).
- **Permission contexts:** `canManageResource(ctx)` re-normalizes; a gate's inputs must survive `normalizeContext`.
- **Round-contract reviews:** the client-only delta, durable client state (`useCommandOperation` rows have no TTL), fixture bytes, android's captures. Desk-check client code by running its pure modules (`resourceRecovery.js`, `commandOutcome.js`) against my fixtures (`evidence/s2-r2-turn28-probe.mjs`).
- **After a reboot:** /tmp is wiped; the SSH agent socket dies (owner reloads it).
- **Config Core route proofs:** `verseB6S2AdminConfigRoutePgProof.mjs` (`startConfigCorePg({applyPhase3:true})`). The real admission ledger table: slice MS01's CREATE TABLE (P12).
- **`pgRestSubset`:** upsert needs `onConflict`; arrays into json columns go as JSON. Check a proof has no DATABASE_URL/dotenv before running it.
- **Facts:** an archived Verse can't be entered; `/media` serves a public-bucket resource only while its row is public; an owner `recipeState` read writes a drift audit row.
- **Fixtures from pg proofs:** capture handler answers, scrub times/uuids/trace ids/media references, compare on every run (LF, UF); run twice to prove stability.
- **Evidence files are append-only logs** (`s2-cp09-panel-writes-pgproof.txt` etc.): append a dated run block, never overwrite.
- **Recovery (C6-S2-RES-OPS):** a replay or read describes the whole command; current authority is checked at read time; held bytes are re-checked from storage (`readResourceObject`), never from the resend. C6-S2-RS reads 410 as uncertain, so a definite refusal is 409. The verifier env in tests is `RORA_VERIFIER_KEY_ACTIVE=<kid>` with `RORA_VERIFIER_KEY_<KID>`=base64(32 bytes). Since `6beda348`, the client's axios adds `Idempotency-Key` to every FormData request (`client-…` without randomUUID), so a new keyed route must ignore non-UUID keys, and the migration must precede the API.
- **Catalog change:** sweep every node contract that reads the catalog vs the base (`evidence/s2-r2-turn29-tests.txt` §5); a first-failure stop can hide a count pin (Phase 4).
- **Lessons:** verify premises in source; base comparison for every claim; after a catalog change, run every count-pinning contract.

## 4. TURN LOG

- 10-20 to 10-22, Stage 1 (VERSE-B6): sets 1–21, assembly, deploy verification and the final report. Batch-verified for R `9a2ca7cc`.
- 10-22 to 10-26 r2 t1–t3: set 1 (pushed), CP-01 facts, CP-03 guard, bundle cp-v1; CP-04/06 server halves; CP-05/06 and W-2. `a18d52ad`, `d55c902b`, `c00ed655`.
- 10-26 r2 t4–t9: migration #2, panel-writes I-PG, W-2 47/47, O16 read, S2-DEL-01/02, draft proposal; SR-D55/CE9 fixes, S2-9; round-contract on `4c74528c`: changes-required (#824).
- 10-26 r2 t10–t15: analytics gate; CP-09 inventory; SR-EE2-01..04 (#845); O13 prepared; design-02 30/30 + GET fix; migration #4 (#856).
- 10-26 r2 t16–t18: round-contracts `33f64105` (changes-required) and `cc688ebc` (pass, DESIGN GATE); CP03-FREEZE-03, SR-S214-01, S2-16.
- 10-26 r2 t19–t26: S2-17..S2-21; t26 source `e0854ff5`: FREEZE-05, Phase 6 gate, RES-OPS + #5 (S2-22).
- 10-26 r2 t27–t29: S2-23 RES-OPS fixes + #5 amended (progress); t28 source `ca65adb0` (FREEZE-06, S2-23, CLIENT-01..04); t29 progress: DECL applied, INSIGHTS, SETUP-SUMMARY, TEST-INH-01 resolved.
