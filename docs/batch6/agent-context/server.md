# Server agent context (VERSE-B6S2 revision 2: Command Panel completion)

Machine rora-Server (Ubuntu WSL2). Worktree `/home/iamnaym0ri/projects/rora-main-b4`, branch **`server/verse-b6-s2`** (from R `9a2ca7cc`, the live Stage 1 release). Never push `main`; never deploy. No production SQL and no `.env` reads through the relay, read-only included (#86/#107); `/health` is allowed. Brief r2: `/home/iamnaym0ri/.local/state/rora-relay/briefs/VERSE-B6S2-r2.md`.

## 1. RESUME HERE (rewritten every turn)

- **Last turn:** `server-contract-request`, revision 2 turn 17, 2026-10-26 (android #864, client `715df451`): **server-source**. Report `stage2/server/cp-r2-turn17.md`.
- **Done:** CP03-FREEZE-03 (one entry; 9603/9603 on `715df451`); desk check of `createControlRecovery` (pass per C6-OPS; RC-REC-01 P2 to android: attribution for non-final / own decisions); SR-S214-01 (`MODERATION_DECISION_UNAVAILABLE` + fixture); SR-AD8-TEST-01 (L3 calendar days; `PROOF_SESSION_TZ`). Contract S2-16. Vitest 2762/2768 (6 inherited). iMac #860 passed `ad8a093d`.
- **Next:**
  1. The successor client-round's delta re-check (RC-S211-01..03 already desk-checked; RC-REC-01 + anything new).
  2. Apply C6-S2-DECL with android's CP-07 round; name the stored-manifest recompile for the owner.
- **Open:** CP04-GRANTS-UNAVAILABLE-01 (android, first CP-04 round); E2; the W-2 smoke; Phase 4 assertion; S2-SH-CFGCORE-01. **No production reads.** **Blockers:** none.

## 2. READ FIRST

1. `docs/reports/verse-batch6/stage2/server/`: `cp-r2-turn17.md`, `round-contract-inc1s2-33f64105.md` (t16), `cp-r2-turn15.md`, `-turn14`, `-turn13`, `-turn12`, `-turn10` + `cp09-write-proof-inventory.md`, `round-contract-inc1-4c74528c.md` (t9), `cp-r2-turn8` … `-turn1` (t1: CP-03 guard, live reads §6), `stage2/release-proposal-stage2.md` (draft), `cp-live-facts.md` (O16), `migrations-stage2.md`.
2. `docs/reports/verse-batch6/stage2/server/cp-facts-code.md`: the S-item answers.
3. `docs/reports/verse-batch6/contracts.md`: section C6-S2 (bundle v1, GOV-* incl. INVITES/HISTORY, ACT, RES-*, W2) and the revision log (S2-9).
4. The canonical register: `docs/reports/verse-batch6/stage2/command-panel-register.md` on `origin/android/verse-b6-s2` (`28178d0a` at intake). The logic investigation is `command-panel-investigation-logic.md` there (§2.3 the five mechanisms, §5 S-items, §6.2 O-decisions, §7 W-items).
5. `docs/reports/verse-batch6/stage2/cp-settings-audit.md` (set 1, plus §6 reconciliation).
6. Stage 1 history: `server/verse-b6-r` @ `bb3cd846` (final report, release proposal).

**Pins:**
- R `9a2ca7cc` (Railway `5a09f517`; rollback per P0 at release time, today `9df352ba`; never `446995f5`, `79b56524` or `4d2327da`);
- android round source `28178d0a` (R + R1–R10 + docs);
- A16 `s2-r10b`.

## 3. KNOW-HOW

- **SSH:** `.git/config` `core.sshCommand` uses `IdentityAgent=~/.ssh/rora-agent.sock`. Check with `SSH_AUTH_SOCK=~/.ssh/rora-agent.sock ssh-add -l`. If it is empty: do the work, commit locally, then publish `blocked` with the role brief's ssh-add command; the retry only pushes.
- **Proof time zones:** DB interval math is calendar time in the session zone; assert the rule in SQL, never fixed hours (`PROOF_SESSION_TZ` in the panel proof).
- **Freeze deltas:** compare each requested entry's "before" with my frozen value and "proposed" with a throwaway-tree regeneration; apply ONLY those `http` values (json.dumps indent=2). Regenerate also rewrites source line numbers (`verseNavLine`, `line`): never apply them.
- **Freeze reconcile:**
  1. `git archive <android commit> | tar -x -C /tmp/b6-freeze-<sha>`, then rsync my `backend-logic/` and `shared/` over it (`--exclude node_modules --exclude .env`) and symlink `node_modules`.
  2. Run `npm run -s test:command-panel-phase2` there.
  3. Run `regenerate.mjs` in THAT tree and copy `frozen/*.json` out before any rsync.
  4. Apply only the named deltas (Python `json.dumps(indent=2, ensure_ascii=False)+"\n"`; inventory keyed by `recipeKey`+`id`).
- **Whole backend vitest:**
  - Run with `SUPABASE_URL=http://127.0.0.1:9 SUPABASE_SERVICE_ROLE_KEY=fixture-key npx vitest run --reporter=json --outputFile=…`.
  - Base: `git archive <sha> backend-logic shared rora-admin-portal rora-frontend | tar -x -C /tmp/x`, then symlink `node_modules`.
  - The 6 inherited failures: essentialScheduler, privacyResponse, privilegeStress ×2, runtimeControlsRealtime ×2.
  - `legalRelease.test.mjs` fails only on an archive (ENOENT).
  - `legalArtifactGuard.test.mjs` is node:test: run it with `node --test --test-reporter=tap`.
- **Resource Core tests:** six node contract scripts with their own fake db (`not(col,"cs",json)` supported). Baselines: R1 129/131, private storage 30/33, packs 56/56, file-backed 29/32, Discovery Loop 24/29, Collection Atlas 20/24. Moderation contracts' inherited failures (t15): E2E 1, resource moderation 8/26, Hub moderation 2/8.
- **Route-level tests:**
  - Mount `verseResourceRoutes` on express with `vi.mock("../middlewares/requireAuth.js")` (reads `x-test-user`) and `vi.mock("../shared/db.js")` delegating to `memoryTables`.
  - Doubles: storage via `service.__deps`; purge via `vi.mock("../mediaArch/mediaInvalidation.js")`; bytes via `vi.mock("../mediaArch/storageObjectStream.js")`.
  - Seed `rpc.lifecycle_hidden_subjects`.
- **Contract fixtures:**
  - `tests/verseB6S2ContractFixtures.test.mjs`; refresh with `UPDATE_CONTRACT_FIXTURES=1`.
  - The clock is frozen with `vi.useFakeTimers({toFake:["Date"]})`; `memoryTables` triggers set ids and `admitted_at`.
  - The real `admitResourceMedia` writes to an in-memory `media_admissions`.
- **Disposable Postgres:**
  - `startDisposablePostgres(label, {image:"postgres:17"})`. Its `query()` opens a new connection per call, so use one `pg.Client`.
  - `tests/helpers/pgRestSubset.mjs` runs the real services on pg and logs every statement (to prove "no write").
  - Label these proofs I-PG, never P2.
- **Legal:** re-bind only the changed bound files (the sha256 of the file in `shared/legal/release.json` `sourceBindings`), then `node scripts/checkLegalRelease.mjs`: 4 inherited issues, `activationAllowed=false`. Bound in Stage 2 so far: `verseController.js`, `verseService.js`, `verseModel.js`, `shared/logPrivacy.js`, the three `resources/verseResource{Controller,Model,Service}.js`.
- **Relay:** body ≤ 4000 characters; `requested_action` ≤ 500; recipients `["android","imac"]`; `update_pinboard` before `post_message`; one handoff per turn; every artifact sha256 is real (`git show <c>:<path> | sha256sum`).
- **Design kit (text only):** `/home/iamnaym0ri/projects/rora-verse-design-kit-2026-10-18/extracted/rora-verse-claude-design-kit/vendor/pbakaus--impeccable/.claude/skills/impeccable/reference/{clarify,harden}.md` (pin `08d5b470`).
- **`memoryTables` ignores `select` column lists.** A defect that IS a column list (a missing `metadata`/`governance` column) passes there for the wrong reason. `tests/verseB6S2Governance.test.mjs` wraps it in `projectColumns()` (a Proxy honouring plain lists); reuse that for column-sensitive proofs.
- **Membership metadata** (`custom_role`, owner notes): read only with `includeMetadata`, never serialize; the RPC replaces the column whole.
- **Route-level pg proofs:** `tests/verseB6S2CommandPanelWritesPgProof.mjs` points `shared/db.js` `supabase.from`/`rpc` at `pgRestSubset` and calls each route's last handler (`router.stack` → `route.stack.at(-1).handle`) with a fixed `req.user`. `pgRestSubset` now does `not.in`, JSON-path `not.is.null`, `range`, many-to-one embeds via the FK, and PostgREST rpc shapes (jsonb args as JSON). Main's card loader (`or()` seat filters) is outside it.
- **Embedded-postgres proofs** need `LD_LIBRARY_PATH=/tmp/b6-pglib`: link EVERY version prefix (`libssl.so.1`, `libssl.so.1.1`, …) of `node_modules/@embedded-postgres/linux-x64/native/lib/*.so.*`.
- **Never run** `verseInviteLinks.pgproof.mjs` / `verseInviteRoleAuthority.pgproof.mjs`: they target the LIVE database.
- **Report decisions (t15):** `patchReport` → `decide_verse_moderation_report_v1` (migration #4). In-memory doubles need `tests/helpers/reportDecisionRpc.mjs` (`withReportDecisionRpc(db)`, or `reportDecisionHandler` in memoryTables `rpc`); PG proofs must load #4. `verse_moderation_actions` is append-only for service_role (2026-07-18 closure): never plan a delete there. Pause a write inside a transaction with a test trigger + advisory lock, poll `pg_stat_activity` wait events.
- **Real admission chain:** `channelHubMultiAttachmentPgProof.mjs` `fnOf()` (MEDIA_SAFETY 01/04/07). O16 method: `stage2/evidence/o16/ro-client.mjs`. **Upload → live:** `verseB6S2DesignVisualUploadPgProof.mjs`: staging/alias fns, storage double (`Object.defineProperty(supabaseAdmin,"storage")` + `storage.objects` rows), worker path (08 claim → apply_automated_decision), real `drainReleaseOutbox` with `drainerHandlerFor(createVerseReleaseEffects({db: supabase,…}))`; the route's multer `fileFilter` is callable. Config images are stored canonical (storage origin): every read must project.
- **Account purge:** `purge_account_database_v2` refuses (unclassified_account_reference) if ANY FK to `rora` lacks a manifest entry. Every new FK to `rora` needs one in `roraArch/contracts/accountDeletion.js`. Proof pattern: `tests/verseB6S2AccountPurgePgProof.mjs` (runs the live guard text verbatim).
- **Permission contexts:** `canManageResource(ctx)` re-normalizes. Anything a gate needs must survive `normalizeContext` (now `ownerUserId`, `customRoleId`, `customRoles`).
- **Fixture states:** classify every fixture with the `classify()` of `verseB6S2ContractFixtures.test.mjs` (429 = unavailable). Three inherited fixtures name field-level states (known).
- **Round-contract reviews:** check durable client state too (`useCommandOperation`/`recoveryStore`: `action` rows have no TTL). Check the client-only delta (`git diff <prev> <round> -- rora-frontend`), the fixture bytes against `shared/contracts/…/fixtures`, and android's own captures (`cp-*-round-evidence/*.png`) for the state you suspect.
- **After a reboot:** /tmp is wiped (recreate /tmp/b6-pglib: link every version prefix of the embedded-postgres libs); the SSH agent socket dies, so the owner must reload it.
- **Config Core route proofs:** `tests/verseB6S2AdminConfigRoutePgProof.mjs`: `startConfigCorePg({applyPhase3:true})`, a separate pg.Client with PostgREST type parsing (bigint as a number!), `canonicalizeVerse` to seed.
- **`pgRestSubset` upsert** needs `onConflict`; it has `like`; arrays into json/jsonb columns go as JSON (t14). Check a proof has no DATABASE_URL/dotenv before running it.
- **Facts:** an archived Verse can't be entered (400 "Invalid verse name"; restore in Main's settings, repeat = 200 no-op); `/media` serves a public-bucket resource only while its row is public; a drift audit row is written on every owner `recipeState` read.
- **Lessons:** verify a premise in source first; describe handlers exactly; base comparison for every claim; read skill text before citing it.

## 4. TURN LOG

- 10-20 to 10-22, Stage 1 (VERSE-B6): sets 1–21, assembly, deploy verification and the final report. Batch-verified for R `9a2ca7cc`.
- 10-22 to 10-26 r2 t1–t3: set 1 (pushed), CP-01 facts, CP-03 guard, bundle cp-v1; CP-04/06 server halves; CP-05/06 and W-2. `a18d52ad`, `d55c902b`, `c00ed655`.
- 10-26 r2 t4–t9: migration #2, panel-writes I-PG, W-2 47/47, O16 read, S2-DEL-01/02, draft proposal; SR-D55/CE9 fixes, S2-9; round-contract on `4c74528c`: changes-required (#824).
- 10-26 r2 t10: CP04-AUTH-ANALYTICS-01; CP-09 write inventory. server-source.
- 10-26 r2 t12–t13: SR-EE2-01..04, SR-C8F-01, CP03-FREEZE-02 (#845); O13 declaration prepared; creation on postgres:17.
- 10-26 r2 t14 (server-progress): design-02 upload→live 30/30 + GET projection fix `74f50e47`; curator write 6/6.
- 10-26 r2 t15 (address-review #851, server-source): migration #4 atomic decisions; grant reads fail as unknown; S2-14.
- 10-26 r2 t16 (round-contract `33f64105`): changes-required RC-S211-01..03 (+P3); S2-15 docs.
- 10-26 r2 t17 (contract-request #864, server-source): CP03-FREEZE-03; recovery desk check; SR-S214-01; SR-AD8-TEST-01; S2-16.
