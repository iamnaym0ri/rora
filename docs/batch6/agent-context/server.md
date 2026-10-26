# Server agent context (VERSE-B6S2 revision 2: Command Panel completion)

Machine rora-Server (Ubuntu WSL2). Worktree `/home/iamnaym0ri/projects/rora-main-b4`, branch **`server/verse-b6-s2`** (from R `9a2ca7cc`, the live Stage 1 release). Never push `main`; never deploy. No production SQL and no `.env` reads through the relay, read-only included (#86/#107); `/health` is allowed. Brief r2: `/home/iamnaym0ri/.local/state/rora-relay/briefs/VERSE-B6S2-r2.md`.

## 1. RESUME HERE (rewritten every turn)

- **Last turn:** `server-continue-after-source`, revision 2 turn 10, 2026-10-26. Published `server-source` (report `stage2/server/cp-r2-turn10.md`, contracts S2-10). Earlier: turn 9 round-contract on android `4c74528c` (changes-required, RC-INC1-01..06); `ee289ddc` (#821).
- **Done this turn:**
  - **CP04-AUTH-ANALYTICS-01:** `moderationRoutes.canViewAnalytics` gates both analytics summaries on `verse.analytics.view` (403 `ANALYTICS_VIEW_REQUIRED`). No built-in role changes (the every-spelling equality test); custom roles follow their switches. The client half went to android (stats commands and `ChannelActivityPage` still check review).
  - **CP-09 inventory:** `stage2/server/cp09-write-proof-inventory.md`: 37 SW rows. New I-PG proofs M5–M7, F, C1–C7, P1–P3, S1–S3 (panel-writes 58/58) and P8–P10 (resources 53/53). `pgRestSubset` gained `upsert`.
  - Tests: whole 2743/2749 (same 6); freeze 9603/9603 on `4c74528c`.
- **Next steps:**
  1. The iMac's reviews of `fb33769f` / `ee289ddc` and of this commit; address only their findings.
  2. android's successor round: re-check RC-INC1-01..06 only.
  3. With android's CP-04 round: Showcase `moderation: true` (check the recipe-hash effect first) and its freeze delta.
  4. Named gaps: design-02 upload; design-05/06 route. CP-05 items; assembly.
- **Open:** E2; the W-2 release smoke; Phase 4 obsolete assertion; S2-SH-CFGCORE-01.
- **No production reads.** **Blockers:** none.

## 2. READ FIRST

1. `stage2/server/cp-r2-turn10.md` + `cp09-write-proof-inventory.md` (turn 10), `round-contract-inc1-4c74528c.md` (turn 9), `docs/reports/verse-batch6/stage2/server/cp-r2-turn8.md` (turn 8), `cp-r2-turn7.md`, `cp-r2-turn6.md`, `stage2/release-proposal-stage2.md` (draft), `cp-r2-turn5.md` (turn 5), `cp-live-facts.md` (O16), `cp-r2-turn4.md` (turn 4), `cp-r2-turn3.md` (turn 3), `cp-r2-turn2.md` (turn 2), `cp-r2-turn1.md` (turn 1: CP-03 guard, live reads §6), `migrations-stage2.md` (the release migrations).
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
- **Legal:** re-bind only the changed bound files (the sha256 of the file in `shared/legal/release.json` `sourceBindings`), then `node scripts/checkLegalRelease.mjs`: 4 inherited issues, `activationAllowed=false`. Bound in Stage 2 so far: `verseController.js`, `verseService.js`, `verseModel.js`, `shared/logPrivacy.js`, the three `resources/verseResource{Controller,Model,Service}.js`.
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
- **Fixture states:** classify every fixture with the `classify()` of `verseB6S2ContractFixtures.test.mjs` (429 = unavailable). Three inherited fixtures name field-level states (known).
- **Round-contract reviews:** check the client-only delta (`git diff <prev> <round> -- rora-frontend`), the fixture bytes against `shared/contracts/…/fixtures`, and android's own captures (`cp-*-round-evidence/*.png`) for the state you suspect.
- **`pgRestSubset` upsert** needs `onConflict` (refuses otherwise). Embedded proofs: `LD_LIBRARY_PATH=/tmp/b6-pglib`; check a proof has no DATABASE_URL/dotenv before running it.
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
- 10-22 to 10-26 r2 t1–t3: set 1 (pushed), CP-01 facts, CP-03 guard, bundle cp-v1; CP-04/06 server halves; CP-05/06 and W-2. `a18d52ad`, `d55c902b`, `c00ed655`.
- 10-26 r2 t4–t6: SR-D55-01..04 (migration #2), CP-09 panel-writes I-PG; SR-C00-01..04, W-2 47/47, O16 read (S3 env E1, W-1 holds); work-held, custom roles in Resource Core and packs, S2-DEL-01/02, draft proposal. `eeab1752`, `36899ac8`, `ce9961cd`.
- 10-26 r2 t7–t9: SR-D55-01 fallback + CP03-FREEZE-01 (`fb33769f`); SR-CE9-01 + android #812 R1–R4, S2-9 (`ee289ddc`, #821); round-contract on `4c74528c`: changes-required (#824).
- 10-26 r2 turn 10 (`server-continue-after-source`): CP04-AUTH-ANALYTICS-01 (analytics on analytics.view, no built-in change); CP-09 write inventory (37 SW rows; +26 I-PG checks). Published `server-source`.
