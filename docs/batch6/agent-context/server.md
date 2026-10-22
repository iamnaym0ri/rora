# Server agent context (VERSE-B6 Stage 1)

Machine rora-Server (Ubuntu WSL2). Worktree `/home/iamnaym0ri/projects/rora-main-b4`, branch `server/verse-b6` (from base `dec33f21`). Never push `main`; never deploy; production is read-only for me.

## 1. RESUME HERE (rewritten every turn)

- **Last turn:** `server-verify-deploy`, 2026-10-22: `deploy-verified` PASS for R `9a2ca7cc`.
  - Railway `5a09f517` SUCCESS on R; `/health` deployedSha = R, ok.
  - Receipt `docs/reports/verse-batch6/server/evidence/release-application-stage1.md` (commit `90bd67bd`): steps 1–3 applied and verified; rollback target `9df352ba`; fingerprint `a5fa9f67…` unchanged.
  - Probes: public wall `share.wallUrl` (HTTP); owner runtime `keyedCreateReplay` (receipt).
- **Branch:** `server/verse-b6-r` (fast-forwarded to `90bd67bd`, plus this turn's docs commit).
- **Uncommitted files:** none after the turn's commit.
- **Next:** `server-verify`.
  1. Bind the android and iOS install receipts to R; check preservation.
  2. Reconcile the ledger.
  3. Write `docs/reports/verse-batch6/final-report-stage1.md`: every B6-1 id, with source, isolated and physical evidence kept separate; the Main integration results; the limits; the carried store-stage inputs.
  4. Publish `batch-verified` (the owner's natural-recheck summary) or `release-findings` naming the responsible role.
- **Watch item:** the `drift` worker was not yet listed on `/health` at 17:24Z (it was listed at P0; the receipt says it appears later). Re-check at `server-verify`.
- **Owner follow-up (outside B6):** rotate credentials after Railway's security incident (receipt, Disclosures 1); then the rollback target must be re-read.
- **Blockers:** none.

## 2. READ FIRST

1. `docs/reports/verse-batch6/index.md`, server section (current state, release inputs, board).
2. `docs/reports/verse-batch6/contracts.md`, revision log at the end, then C6-CH-GRANT, C6-MAIN-UPLOAD, C6-DEL-TRACKA and C6-OP.1.
3. The latest set reports in `docs/reports/verse-batch6/server/` (`set21-2026-10-22` back to `set10`), then the index's "Release-proposal inputs, FINAL".
4. `backend-logic/tests/commandPanelFreeze/README.md` (reconciliations 1–5).
5. The brief: `/home/iamnaym0ri/.local/state/rora-relay/briefs/VERSE-B6-r1.md`.

**Release-proposal inputs** (index "Release-proposal inputs"):
- the grants migration `6f383961…` (SENSITIVE, BEFORE the API; rollback API first, then drop);
- the report index `d41a871b…` (AFTER the API);
- Q11 as a separate SENSITIVE item (no SQL; API bytes);
- Q10 with the API bytes;
- gate C6-NATIVE-01.

## 3. KNOW-HOW

- **Freeze reconcile:**
  1. `git archive <android publication> | tar -x -C /tmp/b6-freeze-<sha>`, then rsync my `backend-logic/` and `shared/` over it (`--exclude node_modules --exclude .env`), and symlink `node_modules`.
  2. Run `npm run -s test:command-panel-phase2` there.
  3. To read new values, run `regenerate.mjs` IN THAT TREE and COPY the regenerated `frozen/*.json` out to a separate `/tmp` directory BEFORE any rsync: rsync `--delete` overwrites the regenerated files (a mistake made in set 15).
  4. Apply only the named deltas structurally. Python `json.dumps(indent=2, ensure_ascii=False) + "\n"` round-trips the frozen files byte-exactly; inventory entries are keyed by `recipeKey` + `id`.
  5. Line numbers are informational; keep the old ones.
- **Whole backend vitest** needs `SUPABASE_URL=http://127.0.0.1:9 SUPABASE_SERVICE_ROLE_KEY=fixture-key`, or about 90 files fail at import. The base JSON is `/tmp/b6-sr6/base-vitest.json` (may vanish; rebuild with `git archive dec33f21`). node:test files (`msgMediaSafetyUnits`, `stagedMediaUpload`) are run with `node --test`.
- **Disposable Postgres:** `startDisposablePostgres(label, {image: "postgres:17"})`. Its `query()` opens a new connection per call, so use one `pg.Client` for BEGIN/ROLLBACK.
- **Production (directive #86, standing):** NO production read of any kind through the relay: no `.env` values, no psql or queries against production. Use a disposable Postgres, the repo's migrations/schema and contract evidence. A fact that needs the live catalog becomes an owner-run check in the release proposal. Allowed: the `/health` `deployedSha` HTTP check.
- **Legal:** re-bind only the changed bound files in `shared/legal/release.json` (sha256 of the file), then run `node scripts/checkLegalRelease.mjs`: four inherited issues; `activationAllowed=false`.
- **Relay:** `post_message` bodies must be at most 4000 characters (resend trimmed if rejected); call `update_pinboard` before `post_message`; one handoff per turn.
- **Real recipeState handler tests:** mock `shared/db.js` with memoryTables, and partially mock `verseModel` (`fetchVerseById`, `fetchActiveMembership`) and `recipeInstanceService` (`getActiveRecipeInstanceForVerse` → null). The response is `{ recipe_state, traceId }` (see `tests/verseB6ChannelAccessMembers.test.mjs`).
- **ShowcaseRuntimeError** carries `httpStatus` (not `status`) and `code`; match both in rejects assertions.
- **SSH agent empty** (`ssh-add -l` → no identities): fetch and push fail. Do the server work locally, commit, then publish `blocked` with the role brief's ssh-add command. The repo is private; there is no `gh` and no HTTPS credential.
- **Lessons:**
  - Label disposable-PostgreSQL proofs I, never P2.
  - Describe handlers exactly as they are (SR6-09): Look Into sends carry no `definite`/`operation`, and a group update saves its name before the avatar refusal.
  - Verify a coordinator's premise in source before building on it: "as access_requests already does" was false in set 16.
  - Source-level tests that count call sites (e.g. `verseB6CommandPanelOps` R1's count of `projectVerseReportForQueue`) must be updated when a route is added on purpose. Run the whole suite before publishing.

## 4. TURN LOG

- 10-20/21 sets 1–8: unit A, contracts revisions 1–8, SR6-01..05, Q4–Q6, the grants migration (`6f383961`), report uniqueness (`d41a871b`).
- 10-21 sets 10–11 (`d36df7d9`, `3ea20bb2`): SR6-06/07/08; iMac pass #640.
- 10-21 set 12 (`c9963f51`): Q10 stage typing, Q11 Track A manifest; SR6-09 docs `889bf5c2`; iMac pass #662.
- 10-21 set 13 (`ad661a16`): freeze reconciliation 3 (Reader Add Reference, android `106f865e`).
- 10-21 set 14 (`b1ad95e7`): freeze reconciliation 4 (Reader accent-only design, android `ac59d5dc`).
- 10-21 set 15 (`9cbeab7f`): freeze reconciliation 5 (Channel Hub unit D, android `c820d5ac`, 11 comparisons, 9561/9561); C6-CH-GRANT client review; S-GRANT-NAME opened; context file created.
- 10-21 set 16 (`2b0b72a7`): S-GRANT-NAME, `member` on the owner's channel_grants and access_requests; 7/7 tests; freeze 9561/9561.
- 10-21 set 17 (`7bd70271`): freeze reconciliation 6 (android `8e0cb7f4`, `authorizeRequiredRole`, 9561/9561); #86 applied (production-read recipe removed).
- 10-21 set 18 (`01fc78ab`): freeze reconciliation 7 (android `57418695`, 9 entries); D-RECOVERY-01 by-id report read and queue 503; tests 9/9.
- 10-21 set 19 (`432aa608`): freeze reconciliation 8 (android `583d8b02`, 9 entries); E-PUBLIC-SHARE-01 public wall `share.wallUrl`; tests 23/23.
- 10-21 set 20 (`ddb52f47` + `8a35c216`; a1 blocked #707 on the empty SSH agent): E-CREATE-RECOVERY-01 `runtime.operations.keyedCreateReplay`; freeze reconciliation 9 (android `dea5618a`, 6 comparisons, 9603/9603); pushed.
- 10-22 set 21 (this turn's commit, see the board): Q11 siblings (proof 7/7); release-proposal inputs FINAL; FINAL server-source before assembly.
- 10-22 server-assemble: R on `server/verse-b6-r` (client 1557ccdd + server 0381fde8 + iOS 79221d41); release proposal written; combined-source published.
- 10-22 server-verify-deploy: R live (Railway `5a09f517`), receipt `90bd67bd` checked; deploy-verified PASS.
