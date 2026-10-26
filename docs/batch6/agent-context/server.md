# Server agent context (VERSE-B6S2 revision 2: Command Panel completion)

Machine rora-Server (Ubuntu WSL2). Worktree `/home/iamnaym0ri/projects/rora-main-b4`, branch **`server/verse-b6-s2`** (from R `9a2ca7cc`, the live Stage 1 release). Never push `main`; never deploy. No production SQL and no `.env` reads through the relay, read-only included (#86/#107); `/health` is allowed. Brief r2: `/home/iamnaym0ri/.local/state/rora-relay/briefs/VERSE-B6S2-r2.md`.

## 1. RESUME HERE (rewritten every turn)

- **Last turn:** `server-continue-after-source`, revision 2 turn 6, 2026-10-26. Published `server-source`. Earlier: `a18d52ad`, `d55c902b`, `c00ed655`, `eeab1752`, `36899ac8` (#802).
- **Done this turn** (report `stage2/server/cp-r2-turn6.md`):
  - LG-S-work-held-01: `showcaseRuntimeService.loadWorkImages` gives the author `media_held` + `_moderation`.
  - `normalizeContext` is idempotent, so custom roles pass Resource Core writes; packs honour custom roles and refuse archived Verses.
  - **S2-DEL-02:** manifest entry `verse_engagement_settings.updated_by → anonymise` (the purge guard refused every purge since D8).
  - **S2-DEL-01:** migration #3 `B6S2_2026-10-26_account_purge_verse_member_records.sql`, sensitive, not applied.
  - Lifecycle archive/restore drops Overview snapshots.
  - I-PG: invites I1–I5 and member actions M1–M4 in the panel-writes proof (31/31); resource P7 (47/47); purge proof 10/10.
  - Draft `stage2/release-proposal-stage2.md`.
  - Tests: whole 2685/2691 (same 6); freeze 9603/9603.
- **Uncommitted:** none after this turn's commit.
- **Next steps:**
  1. The iMac's reviews of `eeab1752`, `36899ac8` and this commit; address only their findings.
  2. android's contract requests and client rounds (contract checks).
  3. Comments toggle at route level (Main card loader deps) if the coordinator still wants it.
  4. CP-05: orphaned creation visuals; O10 packs; services offer (S11 + O1).
  5. At assembly: finalize the release proposal (hashes re-read, owner decisions #2, #3, S2-DEL-02 pending purges).
- **Open:** E2 read path; the W-2 release smoke; Phase 4 obsolete assertion; S2-SH-CFGCORE-01.
- **No production reads** (O16 spent). **Blockers:** none.

## 2. READ FIRST

1. `docs/reports/verse-batch6/stage2/server/cp-r2-turn6.md` (turn 6), `stage2/release-proposal-stage2.md` (draft), `cp-r2-turn5.md` (turn 5), `cp-live-facts.md` (O16), `cp-r2-turn4.md` (turn 4), `cp-r2-turn3.md` (turn 3), `cp-r2-turn2.md` (turn 2), `cp-r2-turn1.md` (turn 1: CP-03 guard, live reads §6), `migrations-stage2.md` (the release migrations).
2. `docs/reports/verse-batch6/stage2/server/cp-facts-code.md`: the S-item answers.
3. `docs/reports/verse-batch6/contracts.md`: section C6-S2 (bundle v1, GOV-*, ACT, RES-*, W2) and the revision log (S2-7).
4. The canonical register: `docs/reports/verse-batch6/stage2/command-panel-register.md` on `origin/android/verse-b6-s2` (`28178d0a` at intake). The logic investigation is `command-panel-investigation-logic.md` there (§2.3 the five mechanisms, §5 S-items, §6.2 O-decisions, §7 W-items).
5. `docs/reports/verse-batch6/stage2/cp-settings-audit.md` (set 1, plus §6 reconciliation).
6. Stage 1 history: `server/verse-b6-r` @ `bb3cd846` (final report, release proposal).

**Pins:**
- R `9a2ca7cc` (Railway `5a09f517`; rollback per P0 at release time, today `9df352ba`; never `446995f5`, `79b56524` or `4d2327da`);
- android round source `28178d0a` (R + R1–R10 + docs);
- A16 `s2-r10b`.

## 3. KNOW-HOW

- **SSH:** `.git/config` `core.sshCommand` uses `IdentityAgent=~/.ssh/rora-agent.sock`. Check with `SSH_AUTH_SOCK=~/.ssh/rora-agent.sock ssh-add -l`. If it is empty: do the work, commit locally, then publish `blocked` with the role brief's ssh-add command; the retry only pushes.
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
- **Resource Core tests:**
  - The six node contract scripts each carry their own fake db. They now support `not(col,"cs",json)`; `memoryTables` too.
  - Baselines: R1 129/131, private storage 30/33, packs 56/56, file-backed 29/32, Discovery Loop 24/29, Collection Atlas 20/24.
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
- **Legal:** re-bind only the changed bound files (the sha256 of the file in `shared/legal/release.json` `sourceBindings`), then `node scripts/checkLegalRelease.mjs`: 4 inherited issues, `activationAllowed=false`. Bound in Stage 2 so far: `verseController.js`, `verseService.js`, the three `resources/verseResource{Controller,Model,Service}.js`.
- **Relay:** body ≤ 4000 characters; `requested_action` ≤ 500; recipients `["android","imac"]`; `update_pinboard` before `post_message`; one handoff per turn; every artifact sha256 is real (`git show <c>:<path> | sha256sum`).
- **Design kit (text only):** `/home/iamnaym0ri/projects/rora-verse-design-kit-2026-10-18/extracted/rora-verse-claude-design-kit/vendor/pbakaus--impeccable/.claude/skills/impeccable/reference/{clarify,harden}.md` (pin `08d5b470`).
- **`memoryTables` ignores `select` column lists.** A defect that IS a column list (a missing `metadata`/`governance` column) passes there for the wrong reason. `tests/verseB6S2Governance.test.mjs` wraps it in `projectColumns()` (a Proxy honouring plain lists); reuse that for column-sensitive proofs.
- **Membership metadata** holds `custom_role` and owner-facing notes. Read it only with `includeMetadata`, never serialize it; `mutate_self_verse_membership_v1` replaces the column whole.
- **Route-level pg proofs:** `tests/verseB6S2CommandPanelWritesPgProof.mjs` points `shared/db.js` `supabase.from`/`rpc` at `pgRestSubset` and calls each route's last handler (`router.stack` → `route.stack.at(-1).handle`) with a fixed `req.user`. `pgRestSubset` now does `not.in`, JSON-path `not.is.null`, `range`, many-to-one embeds via the FK, and PostgREST rpc shapes (jsonb args as JSON). Main's card loader (`or()` seat filters) is outside it.
- **Embedded-postgres proofs** need `LD_LIBRARY_PATH=/tmp/b6-pglib`: link EVERY version prefix (`libssl.so.1`, `libssl.so.1.1`, …) of `node_modules/@embedded-postgres/linux-x64/native/lib/*.so.*`.
- **Never run** `verseInviteLinks.pgproof.mjs` / `verseInviteRoleAuthority.pgproof.mjs`: they target the LIVE database.
- **Real admission chain in a proof:** `channelHubMultiAttachmentPgProof.mjs` `fnOf()` extracts functions by name from MEDIA_SAFETY 01/04/07, plus the 04 triggers for messages, attachments, admissions and subject state. Reuse it for any held-media proof.
- **Account purge:** `purge_account_database_v2` refuses (unclassified_account_reference) if ANY FK to `rora` lacks a manifest entry. Every new FK to `rora` needs one in `roraArch/contracts/accountDeletion.js`. Proof pattern: `tests/verseB6S2AccountPurgePgProof.mjs` (runs the live guard text verbatim).
- **Permission contexts:** `canManageResource(ctx)` re-normalizes. Anything a gate needs must survive `normalizeContext` (now `ownerUserId`, `customRoleId`, `customRoles`).
- **O16 method** (if ever re-granted): `stage2/evidence/o16/ro-client.mjs` (dotenv.parse into a local object; READ ONLY + check; savepoint per query). Railway: `railway logs <deployment> -d -n 200 --filter '"exact text"'`.
- **W-2 proof harness:** `tests/channelHubMultiAttachmentPgProof.mjs` loads BASE_SQL (from the reliable-send proof) + r4a + r4a2 + protected v1 + the access target (protected DROP/CREATE, then the MEDIA_SAFETY_04 body). Statements autocommit there: no SAVEPOINT outside a transaction.
- **Proof counts must survive additive reads:** state invariants ("every list statement carries X"), not exact statement counts.
- **Facts worth remembering:**
  - An archived Verse can't be entered by anyone: 400 "Invalid verse name" (the slug lookup excludes it). Restore is in Main's Verse settings; a repeated restore is a no-op 200.
  - The `/media` gateway serves a public-bucket resource only while its row is public.
  - A drift audit row is written on every owner `recipeState` read.
- **Lessons:**
  - Verify a premise in source before building on it.
  - Describe handlers exactly as they are.
  - Never assume a stale fixture. Base comparison for every claim.
  - Read the skill text before citing it.

## 4. TURN LOG

- 10-20 to 10-22, Stage 1 (VERSE-B6): sets 1–21, assembly, deploy verification and the final report. Batch-verified for R `9a2ca7cc`.
- 10-22 Stage 2 set 1 (`server-start`, r1): audit of Reader and the shared panel; S2-R-FAV, S2-R-NOTES and L13 fixed. `4cc22448`, local only (empty SSH agent) → `blocked`.
- 10-25 r2 t1: pushed set 1; CP-01 code facts; CP-03 P0 guard; bundle `cp-v1`. `a18d52ad` (#780).
- 10-26 r2 t2: CP-04/06 server halves (custom roles, O7, role identity, reports, drift, activity). `d55c902b` (#784).
- 10-26 r2 t3: CP-05 pendingMine/scopes; CP-06 metrics/Health summary; W-2 API + migration. `c00ed655` (#788).
- 10-26 r2 turn 4 (`server-continue-after-source`): the iMac's SR-D55-01..04 (migration #2 proven 15/15, not applied; fallback; system kind; reasons); CP-09 route-level panel-writes proof 22/22 + eight disposable proofs; S23 corrected. Published `server-source`.
- 10-26 r2 turn 5 (`server-continue-after-source`): the iMac's SR-C00-01..04; W-2 proof 47/47 on the real admission chain; O16 live read: S3 = writers disabled by env (E1), W-1 = human-review holds. Published `server-source`.
- 10-26 r2 turn 6 (`server-continue-after-source`): LG-S-work-held-01; custom roles in Resource Core writes (turn-2 correction) and packs; S2-DEL-02 (purge guard) + S2-DEL-01 (migration #3); Overview invalidation; invites/member actions/resource create I-PG; draft release proposal. Published `server-source`.
