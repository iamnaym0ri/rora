# Server agent context (VERSE-B6S2 revision 2: Command Panel completion)

Machine rora-Server (Ubuntu WSL2). Worktree `/home/iamnaym0ri/projects/rora-main-b4`, branch **`server/verse-b6-s2`** (from R `9a2ca7cc`, the live Stage 1 release). Never push `main`; never deploy. No production SQL and no `.env` reads through the relay, read-only included (#86/#107); `/health` is allowed. Brief r2: `/home/iamnaym0ri/.local/state/rora-relay/briefs/VERSE-B6S2-r2.md`.

## 1. RESUME HERE (rewritten every turn)

- **Last turn:** `server-review-round`, r2 turn 24, 2026-10-26: round-contract on android's CP-04 round `3c2f9194` (#899) → **review-pass** (P3: CP04-CAS-DRAFT-01, CP04-TABLE-01, CP04-FIX-ADAPTER-01). Report `stage2/server/round-contract-cp04-3c2f9194.md`.
- **Branch, unpublished since `8952c651`:** turn 23 (`67bdfec8`, `3c279eef`, `eacfbbce`): #897 fixes, CP-05 readiness (map `stage2/server/cp05-contract-map.md`, S2-20).
- **Next (the first CP-05 server-source):**
  1. **SR-PACK-GENERIC-01, coordinator decision under O10:** narrow `verse-starter-kit` (`resourcePackRegistry.js`) to the recipes whose features it names (co-host, pins). Reader and Showcase keep their own kits. Update the pack tests and the C6-S2-PACKS text.
  2. Postgres proofs: access approve/decline/withdraw (SR-CP04-PG-ACCESS-01) and the Verse-target report intake (SR-CP04-PG-VREPORT-01).
  3. Publish one server-source. The iMac reviews #897, S2-20 and these together.
- **Open:** SR-ORPHAN-VIS-01, SR-LIFE-CODE-01, SR-TEST-INH-01; E2; the W-2 smoke; S2-SH-CFGCORE-01. **No production reads.** **Blockers:** none.

## 2. READ FIRST

1. `docs/reports/verse-batch6/stage2/server/`: `round-contract-cp04-3c2f9194.md`, `cp05-contract-map.md`, `cp-r2-turn23.md`, `cp-r2-turn22.md`, `cp-r2-turn21.md`, `cp-r2-turn20.md`, `cp-r2-turn19.md`, `round-contract-s2-16-cc688ebc.md` (t18), `cp-r2-turn17.md`, `round-contract-inc1s2-33f64105.md` (t16), `cp-r2-turn15.md`, `-turn14`, `-turn13`, `-turn12`, `-turn10` + `cp09-write-proof-inventory.md`, `round-contract-inc1-4c74528c.md` (t9), `cp-r2-turn8` … `-turn1` (t1: CP-03 guard, live reads §6), `stage2/release-proposal-stage2.md` (draft), `cp-live-facts.md` (O16), `migrations-stage2.md`.
2. `docs/reports/verse-batch6/stage2/server/cp-facts-code.md`: the S-item answers.
3. `docs/reports/verse-batch6/contracts.md`: section C6-S2 (bundle v1, GOV-* incl. INVITES/HISTORY, ACT, RES-*, W2) and the revision log (S2-20).
4. The canonical register: `docs/reports/verse-batch6/stage2/command-panel-register.md` on `origin/android/verse-b6-s2` (`28178d0a` at intake). The logic investigation is `command-panel-investigation-logic.md` there (§2.3 the five mechanisms, §5 S-items, §6.2 O-decisions, §7 W-items).
5. `docs/reports/verse-batch6/stage2/cp-settings-audit.md` (set 1, plus §6 reconciliation).
6. Stage 1 history: `server/verse-b6-r` @ `bb3cd846` (final report, release proposal).

**Pins:**
- R `9a2ca7cc` (Railway `5a09f517`; rollback per P0 at release time, today `9df352ba`; never `446995f5`, `79b56524` or `4d2327da`);
- android round source `28178d0a` (R + R1–R10 + docs);
- A16 `s2-r10b`.

## 3. KNOW-HOW

- **SSH:** `.git/config` `core.sshCommand` uses `IdentityAgent=~/.ssh/rora-agent.sock`. Check with `SSH_AUTH_SOCK=~/.ssh/rora-agent.sock ssh-add -l`. If it is empty: do the work, commit locally, then publish `blocked` with the role brief's ssh-add command; the retry only pushes.
- **Declarations vs client supply:** `commandPanelOperationsContract` (combined tree) refuses a declared control the client doesn't build (`DECLARED_CONTROL_UNSUPPLIED`); at runtime it's just not rendered. Record applied catalog changes as a patch and reverse-apply in a scratch copy for the "before".
- **Proof time zones:** DB interval math is calendar time in the session zone; assert the rule in SQL, never fixed hours (`PROOF_SESSION_TZ` in the panel proof).
- **Freeze deltas:** compare each entry's before/proposed with my frozen value and a scratch regeneration; never apply line numbers (`line`, `verseNavLine`, `sourceLine`).
- **Freeze reconcile:** `git archive <android commit> | tar -x -C /tmp/b6-freeze-<sha>`, rsync my `backend-logic/`+`shared/` over it (exclude node_modules, .env), symlink node_modules; run `test:command-panel-phase2`; run `regenerate.mjs` there and copy `frozen/*.json` out; classify every non-line path (`evidence/cp03-freeze-04/classify.py`), apply only classified values (`json.dumps(indent=2, ensure_ascii=False)+"\n"`; take regen's whole `roleStates` when equal: key order). Prove scanner corrections on the previous client (new scanner alone).
- **Windows:** android's gated build runs the freeze on Windows. Use `commandPanelFreeze/paths.mjs` (`posixRelative`, `resolveModuleIn`, `moduleDir`) for paths, `pathToFileURL` for dynamic imports, never `URL.pathname` (W6 guards all three); test CRLF and a space-containing checkout in scratch trees.
- **Source contracts that read client files** (not in the freeze chain): Execution, Phase 4 (stops at its first failure: run a non-fatal scratch copy to list all), Phase 6, Interpretation, Phase 8. Run them on the combined tree every client round. Inherited red: Execution 4, Phase 4 `storedBytes`, Interpretation 1 (SR-TEST-INH-01).
- **Whole backend vitest:**
  - Run with `SUPABASE_URL=http://127.0.0.1:9 SUPABASE_SERVICE_ROLE_KEY=fixture-key npx vitest run --reporter=json --outputFile=…`.
  - Base: `git archive <sha> backend-logic shared rora-admin-portal rora-frontend | tar -x -C /tmp/x`, then symlink `node_modules`.
  - The 6 inherited failures: essentialScheduler, privacyResponse, privilegeStress ×2, runtimeControlsRealtime ×2.
  - `legalRelease.test.mjs` fails only on an archive (ENOENT).
  - `legalArtifactGuard.test.mjs` is node:test: run it with `node --test --test-reporter=tap`.
- **Inherited contract failures:** Resource Core 129/131, storage 30/33, file-backed packs 29/32, Discovery 24/29, Atlas 20/24; moderation E2E 1, resource mod 8/26, Hub mod 2/8.
- **Route-level tests:** express + `vi.mock` of requireAuth (`x-test-user`) and `shared/db.js` → `memoryTables`; storage via `service.__deps`; purge/bytes mocked; seed `rpc.lifecycle_hidden_subjects`.
- **Contract fixtures:** `verseB6S2ContractFixtures.test.mjs` classifies them (429 = unavailable); the roles/governance ones come from `verseB6S2Governance.test.mjs` (`UPDATE_CONTRACT_FIXTURES=1`; Date frozen).
- **Disposable Postgres:** `startDisposablePostgres(label, {image:"postgres:17"})` (`query()` = new connection per call: use one `pg.Client`); `tests/helpers/pgRestSubset.mjs` runs real services on pg and logs every statement. Label I-PG, never P2.
- **Legal:** re-bind only the changed bound files (the sha256 of the file in `shared/legal/release.json` `sourceBindings`), then `node scripts/checkLegalRelease.mjs`: 4 inherited issues, `activationAllowed=false`. Bound in Stage 2 so far: `verseController.js`, `verseService.js`, `verseModel.js`, `shared/logPrivacy.js`, the three `resources/verseResource{Controller,Model,Service}.js`.
- **Relay:** body ≤ 4000 characters; `requested_action` ≤ 500; recipients `["android","imac"]`; `update_pinboard` before `post_message`; one handoff per turn; every artifact sha256 is real (`git show <c>:<path> | sha256sum`).
- **Design kit (text only):** `/home/iamnaym0ri/projects/rora-verse-design-kit-2026-10-18/extracted/rora-verse-claude-design-kit/vendor/pbakaus--impeccable/.claude/skills/impeccable/reference/{clarify,harden}.md` (pin `08d5b470`).
- **`memoryTables` ignores `select` column lists.** A defect that IS a column list (a missing `metadata`/`governance` column) passes there for the wrong reason. `tests/verseB6S2Governance.test.mjs` wraps it in `projectColumns()` (a Proxy honouring plain lists); reuse that for column-sensitive proofs.
- **Membership metadata** (`custom_role`, owner notes): read only with `includeMetadata`, never serialize; the RPC replaces the column whole.
- **Route-level pg proofs:** `tests/verseB6S2CommandPanelWritesPgProof.mjs` points `shared/db.js` `supabase.from`/`rpc` at `pgRestSubset` and calls each route's last handler (`router.stack` → `route.stack.at(-1).handle`) with a fixed `req.user`. `pgRestSubset` now does `not.in`, JSON-path `not.is.null`, `range`, many-to-one embeds via the FK, and PostgREST rpc shapes (jsonb args as JSON). Main's card loader (`or()` seat filters) is outside it.
- **Embedded-postgres proofs:** `LD_LIBRARY_PATH=/tmp/b6-pglib` (link EVERY version prefix of `@embedded-postgres/linux-x64/native/lib/*.so.*`).
- **Never run** `verseInviteLinks.pgproof.mjs` / `verseInviteRoleAuthority.pgproof.mjs` (LIVE database).
- **Report decisions (t15):** `patchReport` → `decide_verse_moderation_report_v1` (migration #4). In-memory doubles need `tests/helpers/reportDecisionRpc.mjs` (`withReportDecisionRpc(db)`, or `reportDecisionHandler` in memoryTables `rpc`); PG proofs must load #4. `verse_moderation_actions` is append-only for service_role (2026-07-18 closure): never plan a delete there. Pause a write inside a transaction with a test trigger + advisory lock, poll `pg_stat_activity` wait events.
- **Admission chain:** `channelHubMultiAttachmentPgProof.mjs` `fnOf()`. O16 method: `stage2/evidence/o16/ro-client.mjs`. **Upload → live:** `verseB6S2DesignVisualUploadPgProof.mjs` (storage double, worker, real drainer). Config images are stored canonical: every read must project.
- **Account purge:** every new FK to `rora` needs a `roraArch/contracts/accountDeletion.js` entry, or every purge refuses (proof: `verseB6S2AccountPurgePgProof.mjs`).
- **Permission contexts:** `canManageResource(ctx)` re-normalizes; a gate's inputs must survive `normalizeContext`.
- **Round-contract reviews:** the client-only delta (`git diff <prev> <round> -- rora-frontend`), durable client state (`useCommandOperation`: `action` rows have no TTL), fixture bytes vs `shared/contracts/…/fixtures`, android's captures (`cp-*-round-evidence/*.png`).
- **After a reboot:** /tmp is wiped (recreate /tmp/b6-pglib); the SSH agent socket dies (owner reloads it).
- **Config Core route proofs:** `verseB6S2AdminConfigRoutePgProof.mjs` (`startConfigCorePg({applyPhase3:true})`; bigint parsed as number; `canonicalizeVerse` to seed).
- **`pgRestSubset` upsert** needs `onConflict`; it has `like`; arrays into json/jsonb columns go as JSON (t14). Check a proof has no DATABASE_URL/dotenv before running it.
- **Facts:** an archived Verse can't be entered (400; restore in Main's settings); `/media` serves a public-bucket resource only while its row is public; every owner `recipeState` read writes a drift audit row.
- **Fixtures from pg proofs:** capture handler answers, scrub times/uuids/trace ids/media references, compare on every run (LF, UF); run twice to prove stability.
- **Evidence files are append-only logs** (`s2-cp09-panel-writes-pgproof.txt` etc.): append a dated run block, never overwrite.
- **Lessons:** verify premises in source; base comparison for every claim; after a catalog change, run every count-pinning contract.

## 4. TURN LOG

- 10-20 to 10-22, Stage 1 (VERSE-B6): sets 1–21, assembly, deploy verification and the final report. Batch-verified for R `9a2ca7cc`.
- 10-22 to 10-26 r2 t1–t3: set 1 (pushed), CP-01 facts, CP-03 guard, bundle cp-v1; CP-04/06 server halves; CP-05/06 and W-2. `a18d52ad`, `d55c902b`, `c00ed655`.
- 10-26 r2 t4–t9: migration #2, panel-writes I-PG, W-2 47/47, O16 read, S2-DEL-01/02, draft proposal; SR-D55/CE9 fixes, S2-9; round-contract on `4c74528c`: changes-required (#824).
- 10-26 r2 t10–t15: analytics gate; CP-09 inventory; SR-EE2-01..04 (#845); O13 prepared; design-02 30/30 + GET fix; migration #4 (#856).
- 10-26 r2 t16–t18: round-contracts `33f64105` (changes-required) and `cc688ebc` (pass, DESIGN GATE); CP03-FREEZE-03, SR-S214-01, S2-16.
- 10-26 r2 t19–t22: CP-04 declarations (S2-17); CP03-FREEZE-04 9813/9813 + scanner truth (S2-18); SR-ROLES-CAS-01 (S2-19); CP03-FREEZE-WIN-01 portable paths.
- 10-26 r2 t23 (address-review #897 + CP-05 readiness, server-progress): WIN-02, ledger; O10, add-on offer, res restore, lifecycle/design fixtures; S2-20.
- 10-26 r2 t24 (round-contract CP-04 `3c2f9194`): review-pass; 3 P3 for android; O10 pack decision recorded.
