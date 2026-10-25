# Server agent context (VERSE-B6S2 revision 2: Command Panel completion)

Machine rora-Server (Ubuntu WSL2). Worktree `/home/iamnaym0ri/projects/rora-main-b4`, branch **`server/verse-b6-s2`** (from R `9a2ca7cc`, the live Stage 1 release). Never push `main`; never deploy. No production SQL and no `.env` reads through the relay, read-only included (#86/#107); `/health` is allowed. Brief r2: `/home/iamnaym0ri/.local/state/rora-relay/briefs/VERSE-B6S2-r2.md`.

## 1. RESUME HERE (rewritten every turn)

- **Last turn:** `server-start`, revision 2 turn 1, 2026-10-25. Published `server-source` (CP-00/01/03).
- **Done:**
  - Pushed set 1 (`4cc22448` + `3dd4e7cb`).
  - S19: reconciled the audit with the register (`stage2/cp-settings-audit.md` §6). Corrected: S-05 custom roles (schema refuses), S-17 resources, S-22 "View Verse info" (BROKEN, S24).
  - CP-01 code facts: `stage2/server/cp-facts-code.md`. Answered S10, S11, S15, S18, S20, S21, S23, S24; code halves of S3, S4 (partly), S6, S7, S12, S16, S22, S25, S26, S27. **Not yet: S5, S8.**
  - CP-03 P0 (server half), in `backend-logic/verseArch/resources/{verseResourceService,verseResourceModel,verseResourceController}.js`:
    - managed images are unlisted and refused by the generic library: 409 `RESOURCE_MANAGED_ELSEWHERE {managedBy}`; detach stays open;
    - Showcase work images get 404 on the generic detail, access, content and rendition routes (proposed new register ID LG-S-res-14);
    - Public-file narrowing is refused: 409 `RESOURCE_VISIBILITY_NARROWING_REFUSED`;
    - reserved metadata is refused (422), and stored reserved keys are kept on a metadata replace (proposed LG-ALL-res-15).
  - Contract bundle `cp-v1`: `contracts.md` "C6-S2 bundle v1" plus `shared/contracts/verseCommandPanel/v1/` (`result-states.json` and 13 fixtures).
  - Tests: integrity I 63/63 (base 13/63); pgproof I-PG 44/44 (base 6/44); fixtures 12/12; whole vitest 2576/2582 (the same 6 inherited failures); freeze 9603/9603.
  - Legal: re-bound the three resource files.
- **Uncommitted:** none after this turn's commit.
- **Next steps (in order):**
  1. CP-04 server: widen `targetRole` in `verseArch/schemas/channelHubMemberModerationSchema.js:28` to a role id and let `resolveRoleAssignment` (`verseService.js:~7400`) decide. Route-level test through the real validation layer.
  2. CP-04 server: report `target_summary` (persona name, message excerpt, channel) on `GET …/moderation/reports`; operator-only `restriction.mutedUntil` on `GET …/members`; the O7 rank rule (a mod can't act on a mod or higher); governance contract = bundle part 2.
  3. CP-06 server: S26, record drift only when its fingerprint changes (`verseService.js:21323`), and move it to the technical view. L-11, recipe metrics `not_applicable`. S4, S5, S8.
  4. CP-05 server: O10 compatibility for "Verse Starter Kit" (`resourcePackRegistry.js`); a recipe-aware services offer (S11, with O1); W-2 five-image contract (bundle part 6; android's draft `stage2/contract-channel-hub-multi-attachment.md`).
  5. Contract requests and freeze deltas from android, batched; `round-contract` checks of client rounds.
- **Open findings and limits:**
  - The pgproof uses `tests/helpers/pgRestSubset.mjs` (a PostgREST-subset adapter), so PostgREST's own parsing of `not.cs` isn't proven. Release smoke: a library list read answers 200.
  - Orphaned creation visuals (a replaced hero's row) are now unmanageable from the library; a Design-side cleanup belongs in CP-05.
  - `commandPanelPhase4.contract.mjs` aborts on base too: an obsolete source-text assertion (`storedBytes: cleanupComplete …`). Classified, not fixed.
  - Latent S2-SH-CFGCORE-01; B6-2.11's S2-DEL-01/02 (W-5).
- **Owner and O16 live reads:** listed in `stage2/server/cp-r2-turn1.md` §6 (S3 env gate and heartbeat rows, S10 purge cron, W-1 admissions, S7 Config Core flag, S25 and S26 counts).
- **Blockers:** none.

## 2. READ FIRST

1. `docs/reports/verse-batch6/stage2/server/cp-r2-turn1.md`: this turn's report (findings for android §4, register proposals §5, live reads §6).
2. `docs/reports/verse-batch6/stage2/server/cp-facts-code.md`: the S-item answers.
3. `docs/reports/verse-batch6/contracts.md`: section C6-S2 (POS, RNOTES, RFAV, bundle v1) and the revision log (S2-2).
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
- **Facts worth remembering:**
  - An archived Verse can't be entered by anyone (404). Restore is in Main's Verse settings.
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
- 10-25 r2 turn 1 (`server-start`): pushed set 1; register reconciliation; CP-01 code facts; CP-03 P0 managed-image guard and narrowing refusal with I and I-PG proofs; bundle `cp-v1` with real-code fixtures. Published `server-source`.
