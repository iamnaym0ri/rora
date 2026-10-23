# Server agent context (VERSE-B6S2, Stage 2: refinement)

Machine rora-Server (Ubuntu WSL2). Worktree `/home/iamnaym0ri/projects/rora-main-b4`, branch **`server/verse-b6-s2`** (from R `9a2ca7cc`, the live Stage 1 release). Never push `main`; never deploy. No production SQL or `.env` reads through the relay (the `/health` check is allowed).

## 1. RESUME HERE (rewritten every turn)

- **Last turn:** `server-start`, 2026-10-22 (Stage 2 set 1).
  - Created `server/verse-b6-s2` from R and audited the Command Panel: Reader (B6-2.05) and the shared panel (B6-2.08).
  - Report: `docs/reports/verse-batch6/stage2/cp-settings-audit.md`.
- **Done this turn (backend, with tests):**
  - S2-R-FAV: the runtime and the curator-save answer project only live favourites.
  - S2-R-NOTES: Reader notes are screened, `422 content_refused {details.noteId}`.
  - L13 closed: `PATCH /verses/:id/design/visuals/position` (`planVerseDesignVisualPosition` + `updateVerseDesignVisualPosition` in `verseService.js`, route in `verseController.js`).
  - Contracts C6-S2-POS, C6-S2-RNOTES and C6-S2-RFAV are in `contracts.md`.
  - Tests: `tests/verseB6S2CommandPanelSettings.test.mjs` 17/17 (R: 14/17 fail).
  - Legal: `verseController.js` and `verseService.js` re-bound.
- **Push state:** the work is commit `4cc22448` (plus this context-file commit), **LOCAL ONLY**. The SSH agent was empty all turn (`ssh-add -l`: no identities), and push failed with publickey. This turn published `blocked`, asking the owner to reload the agent. **Next turn:** `ssh-add -l`, then `git push -u origin server/verse-b6-s2`, then publish this work as `server-source`, citing the audit and C6-S2-*, without redoing it.
- **Next steps:**
  1. Channel Hub audit (B6-2.06): rooms, channels, pins, access requests and grants, invites, chat moderation, the Channel Hub moderation pages.
  2. Showcase audit (B6-2.07): statement, works, materials, wall share, setup.
  3. Main integration (B6-2.09 to 2.11).
  4. Freeze or contract asks from the laptop as they arrive.
- **Open findings:**
  - client S2-CF-01 (owner-note copy), S2-CF-02 (a refusal shown as "unconfirmed"), S2-CF-03 (adopt C6-S2-POS);
  - latent S2-SH-CFGCORE-01: the Config Core structured mutation has no identity screen. The route is dormant unless `VARIANT_CONFIG_CORE_ROUTES_ENABLED=1`; that is an owner-run check, fixed only if the route is live;
  - for B6-2.11: S2-DEL-01 (owner notes keep the member's IDs and text in `verse_audit_events.metadata`) and S2-DEL-02 (`verse_engagement_settings.updated_by`).
- **Owner questions (UNRESOLVED, not blocked):**
  - B6-2.12: the Main post / legacy Feed 500 on an inspector refusal (a Main change);
  - A6-RELEASE-HUB-01 (no live Hub smoke on Android);
  - whether Reader owners get an invite surface (the backend supports it; the client hides "+ Invite").
- **Blockers:** only the SSH agent, if it is still empty.

## 2. READ FIRST

1. `docs/reports/verse-batch6/stage2/cp-settings-audit.md`: the Stage 2 audit, status per row, and the findings.
2. `docs/reports/verse-batch6/contracts.md`: section C6-S2 and the revision log (S2-1). Stage 1 maps: C6-CMD.R, .SH, .SC, .CH, C6-OPS, C6-MAIN, C6-AUTH.
3. The index's server section: `docs/reports/verse-batch6/index.md`.
4. Stage 1 final report and release documents, on `server/verse-b6-r` at `bb3cd846`:
   - `docs/reports/verse-batch6/final-report-stage1.md` (§4 follow-ups, §5 store-stage inputs);
   - the release proposal `docs/reports/verse-batch6/server/release-proposal-stage1.md` (also on this branch).
5. `backend-logic/tests/commandPanelFreeze/README.md` (reconciliations 1–9).
6. Briefs: Stage 2 `/home/iamnaym0ri/.local/state/rora-relay/briefs/VERSE-B6S2-r1.md`; Stage 1 `…/VERSE-B6-r1.md`.

**Pins:**
- R `9a2ca7cc` (client `1557ccdd`, server `0381fde8`, iOS `79221d41`);
- Railway `5a09f517`, rollback `9df352ba` (never `446995f5`, `79b56524` or `4d2327da`);
- A16 APK `dc6337f8`, iPhone ZIP `2217501f`.

## 3. KNOW-HOW

- **Freeze reconcile:**
  1. `git archive <android commit> | tar -x -C /tmp/b6-freeze-<sha>`, rsync my `backend-logic/` and `shared/` over it (`--exclude node_modules --exclude .env`), and symlink `node_modules`.
  2. Run `npm run -s test:command-panel-phase2` there.
  3. To read new values, run `regenerate.mjs` IN THAT TREE and COPY the regenerated `frozen/*.json` out BEFORE any rsync: `--delete` overwrites them.
  4. Apply only the named deltas. Python `json.dumps(indent=2, ensure_ascii=False)+"\n"` round-trips byte-exactly; inventory entries are keyed by `recipeKey` + `id`.
- **Whole backend vitest:** run it with `SUPABASE_URL=http://127.0.0.1:9 SUPABASE_SERVICE_ROLE_KEY=fixture-key --reporter=json --outputFile=…`.
  - Base: `git archive <R> backend-logic shared rora-admin-portal rora-frontend | tar -x -C /tmp/b6s2-base`, then symlink `node_modules`.
  - On the archive, `tests/legalRelease.test.mjs` fails ENOENT: it needs `docs/…/catalog.next.json`. That is environmental.
  - Set 1 baseline: 2501/2507 here, 6 inherited failing tests.
- **Node contract scripts with inherited failures**, identical on R:
  - `readerParticipationContract` 11/14;
  - `readerCommandsContract` 79/86;
  - `readerCanonicalRuntimeContract` throws.
- **Isolated Reader tests:** use the harness in `tests/verseB6S2CommandPanelSettings.test.mjs`. It mocks `shared/db.js` with memoryTables (a mutable `failures` object) and partially mocks:
  - `verseModel`: `fetchVerseById`, `fetchActiveMembership`;
  - `recipeInstanceService`: `getActiveRecipeInstanceForVerse`;
  - `moderationHooks`: `moderateVerseIdentityField`, `moderateVerseProfile`.
- **verseService handlers that call `updateVerseAdminConfig` in process:** mock `verseArch/translation/core/requestBridge.mjs` `callHandler` to capture the call. The handler reference equals `verseService.updateVerseAdminConfig`.
- **Disposable Postgres:** `startDisposablePostgres(label, {image: "postgres:17"})`. Its `query()` opens a new connection per call, so use one `pg.Client` for BEGIN/ROLLBACK. Label these proofs I, never P2.
- **Legal:** re-bind only the changed bound files (sha256 of the file), then run `node scripts/checkLegalRelease.mjs`: 4 inherited issues, `activationAllowed=false`. Bound in this set: `verseArch/verseController.js`, `verseArch/verseService.js`. `readerRuntimeService.js` is not bound.
- **Relay:** body ≤ 4000 characters; `requested_action` ≤ 500; recipients `["android","imac"]`; call `update_pinboard` before `post_message`; one handoff per turn.
- **SSH agent empty** (`ssh-add -l` shows no identities): do the work, commit locally, then publish `blocked` with the role brief's ssh-add command. The retry only pushes.
- **Config Core:** structured owner mutations (`/:id/config-core/mutations`) are mounted only with `VARIANT_CONFIG_CORE_ROUTES_ENABLED=1`; the client uses them only with `VITE_VARIANT_CONFIG_CORE_ROUTES=1`.
- **Lessons:**
  - Verify a premise in source before building on it.
  - Describe handlers exactly as they are.
  - Update source-count tests when a route is added on purpose.
  - Run the whole suite before publishing.

## 4. TURN LOG

- 10-20 to 10-22, Stage 1 (VERSE-B6): sets 1–21, assembly, deploy verification and the final report. Batch-verified for R `9a2ca7cc`. History: `server/verse-b6-r` `bb3cd846` and this file's Stage 1 version there.
- 10-22 Stage 2 set 1 (`server-start`): branch `server/verse-b6-s2` from R. CP audit of Reader and the shared panel; S2-R-FAV, S2-R-NOTES and L13 fixed; tests 17/17; contracts C6-S2-*. Commit `4cc22448`, local only: the SSH agent was empty, so `blocked` was published.
