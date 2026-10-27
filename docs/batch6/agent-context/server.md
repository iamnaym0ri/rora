# Server agent context (VERSE-B6S2 revision 2: Command Panel completion)

Machine rora-Server (Ubuntu WSL2). Worktree `/home/iamnaym0ri/projects/rora-main-b4`, branch **`server/verse-b6-s2`** (from R `9a2ca7cc`, the live Stage 1 release). Never push `main`; never deploy. No production SQL and no `.env` reads through the relay, read-only included (#86/#107); `/health` is allowed. Brief r2: `/home/iamnaym0ri/.local/state/rora-relay/briefs/VERSE-B6S2-r2.md`.

## 1. RESUME HERE (rewritten every turn)

- **Worktree on `server/verse-b6-s2-r`** (R2 `f02d252d`; owner receipt `359d85bd`; my t44 docs after it). `server/verse-b6-s2` stays at `5f452a8b`.
- **Last turn:** t44 `server-verify-deploy`: **deploy-verified for R2** (`b2e87990`, `/health` = R2, migrations #1–#5 receipted, item 14 44/44, E1 done, E2 clear in logs). Report `stage2/server/deploy-verified-stage2.md`.
  - Named notes: the `b4642c05` window; `service_role` DELETE on the moderation history (SR-MODHIST-GRANT-01, owner); purges held at the copy-review gate (SR-PURGE-COPYREVIEW-01; `account_deletion` reads failed after each gated run); drift transient (2nd tick clean).
- **Next:** both phones install R2 in place → install receipts → `server-verify` = the outcome report WITHOUT batch-verified (STANDBY #135).
- **Open:** SR-TEST-WALLCOUNT-01 (P3 test pin), SR-ADMINCONFIG-FROZEN-ECHO-01 (P3), the 18 P½ rows UNVERIFIED. **Blockers:** none.

## 2. READ FIRST

1. `docs/reports/verse-batch6/stage2/`: `release-proposal-stage2.md` (R2-bound runbook), `evidence/s2-r2-turn43-assembly.txt`; `server/`: `ios-review-95ae9d77.md`, `cp-r2-turn40.md` … `cp-r2-turn1.md` (newest first), `server-complete-statement.md`, round-contracts, `cp09-proof-table.md`, `cp09-population-inventory.md`, `cp-live-facts.md` (O16), `migrations-stage2.md`.
2. `docs/reports/verse-batch6/stage2/server/cp-facts-code.md`: the S-item answers.
3. `docs/reports/verse-batch6/contracts.md`: section C6-S2 (bundle v1, GOV-* incl. INVITES/HISTORY, ACT, RES-*, W2) and the revision log (S2-29).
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
- **Membership metadata** (custom_role, owner notes): read only with `includeMetadata`; never serialize.
- **Route-level pg proofs:** `tests/verseB6S2CommandPanelWritesPgProof.mjs` points `shared/db.js` `supabase.from`/`rpc` at `pgRestSubset` and calls each route's last handler (`router.stack` → `route.stack.at(-1).handle`) with a fixed `req.user`. `pgRestSubset` now does `not.in`, JSON-path `not.is.null`, `range`, many-to-one embeds via the FK, and PostgREST rpc shapes (jsonb args as JSON). Main's card loader (`or()` seat filters) is outside it.
- **Never run** `verseInviteLinks.pgproof.mjs` / `verseInviteRoleAuthority.pgproof.mjs` (LIVE DB).
- **Report decisions (t15):** `patchReport` → `decide_verse_moderation_report_v1` (migration #4). In-memory doubles need `tests/helpers/reportDecisionRpc.mjs`; PG proofs load #4. Production `service_role` HAS DELETE/TRUNCATE on `verse_moderation_actions`/`reports` (pre-existing; SR-MODHIST-GRANT-01): never assume append-only.
- **Admission chain:** `channelHubMultiAttachmentPgProof.mjs` `fnOf()`. O16 method: `stage2/evidence/o16/ro-client.mjs`. **Upload → live:** `verseB6S2DesignVisualUploadPgProof.mjs` (storage double, worker, real drainer). Config images are stored canonical: every read must project.
- **Account purge:** every new FK to `rora` needs an `accountDeletion.js` entry (proof `verseB6S2AccountPurgePgProof`).
- **Round-contract reviews:** the client-only delta, durable client state (`useCommandOperation` rows have no TTL), fixture bytes, android's captures. Desk-check client code by running its pure modules (`resourceRecovery.js`, `commandOutcome.js`) against my fixtures (`evidence/s2-r2-turn28-probe.mjs`).
- **After a reboot:** /tmp is wiped; the SSH agent socket dies (owner reloads it).
- **Config Core route proofs:** `verseB6S2AdminConfigRoutePgProof.mjs` (`startConfigCorePg({applyPhase3:true})`). The real admission ledger table: slice MS01's CREATE TABLE (P12).
- **`pgRestSubset`:** upsert needs `onConflict`; arrays into json columns go as JSON. Check a proof has no DATABASE_URL/dotenv before running it.
- **Fixtures from pg proofs:** capture handler answers, scrub times/uuids/trace ids/media references, compare on every run (LF, UF); run twice to prove stability.
- **Evidence files are append-only logs** (`s2-cp09-panel-writes-pgproof.txt` etc.): append a dated run block, never overwrite.
- **Recovery (C6-S2-RES-OPS):** a replay or read describes the whole command; authority re-checked at read time; held bytes re-checked from storage. C6-S2-RS reads 410 as uncertain, so a definite refusal is 409. The client's axios keys every FormData request (`client-…`), so keyed routes ignore non-UUID keys and the migration precedes the API.
- **Catalog change:** sweep every node contract that reads the catalog vs the base (`evidence/s2-r2-turn29-tests.txt` §5); a first-failure stop can hide a count pin (Phase 4).
- **Item 14 proof:** `verseB6S2Item14RefreshPgProof.mjs` runs the real script as a child (`DATABASE_URL` = embedded PG `?sslmode=disable`, `DOTENV_CONFIG_PATH=/nonexistent`). R's projection comes from `git archive 9a2ca7cc backend-logic/package.json backend-logic/verseArch`. Compare jsonb with `semanticDiffPaths` (key order). Stored drift is carried, not caught; the stamp check is the live abort.
- **Freeze vs a client that reads `setup_summary`:** the generator context must mirror the server's wire (`setupState()` in `contexts.mjs`, owner only). `pgRestSubset` has no `or()` (search and keyset paging): paging proofs need a harness extension first.
- **Canonical Verses:** the owner surface is `compiled_payload.manifest.builderSurface`; `verses.builder_config` is frozen, and entry `verse` has no `builder_config` (t42).
- **Legal bindings hash LF bytes** (`git show <c>:<path> | sha256sum`); a CRLF working copy gives a false pass (t35).
- **The logger's privacy serializer drops `err.message`** (frames only): a CLI must print its own reason (`RefreshAbort`).
- **Assembly (t43):** android's proof tables were add/add with the iMac copies; resolve by rows (`/tmp/b6-cmp/rowcmp.py` idea): keep the candidate's cells and add any iMac column. Run the WHOLE vitest on the combined tree; tests reading client files may only fail there.
- **Deploy verify (t44):** `railway logs <deploymentId> -p 694d97d3-76cc-4fac-a1e0-1c376221b722 -s 6c69ae7e-7a42-40a1-9cf7-45936d7e298c -e 85b92c97-449a-42ec-9919-0be2d81e43b8 -d -n 3000` (whole life); lines are `[INFO] msg key=…`. Purges stop at `copy_review_required` (`account_copy_reviews`, operator) BEFORE the manifest guard. Anonymous GET of a new route: 401 = routed, 404 = absent.
- **Lessons:** verify premises in source; base comparison for every claim; after a catalog change, run every count-pinning contract.

## 4. TURN LOG

- 10-20 to 10-22 Stage 1: batch-verified for R `9a2ca7cc`.
- 10-22 to 10-26 r2 t1–t31: facts, CP-03, contracts, CP-04/05/06 server halves, migrations #2/#4/#5, PW/RI proofs, sources to `511c70a0`, round-contracts to `755fc050`.
- 10-27 r2 t32–t42: runbook, item 14 D, CP-09 table, round-contracts, final source `5f938b1e` + server-complete, ios-review `95ae9d77`.
- 10-27 r2 t43: R2 assembled on `server/verse-b6-s2-r`; combined-source + release proposal; SR-TEST-WALLCOUNT-01.
- 10-27 r2 t44: deploy-verified R2 (`b2e87990`); release notes; copy-review gate found.
