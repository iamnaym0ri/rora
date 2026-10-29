# Server context file: PLATFORM-SWEEP

Read this first after any fresh session or retry. Then do the start-of-turn check: if the task's work is already committed and pushed, publish the owed handoff and stop.

## 1. RESUME HERE

- **Phase:** Phase 1 for the server: `server-findings` revised after the iMac cross-check #1127 (changes-required on `939c6f37`). Phase 2 is owner triage. Release 1 is assembled on R and parked for the final combined release.
- **Current task:** `server-address-crosscheck` (exec `server-mvt19crd-ihkh9`). The iMac's #1134 (delta re-check of `144e9fe3`) accepted every §11 revision except 011's description. Corrected: Verse identity text is refused before saving, and only bios, DMs, comments and Verse chat are published flagged (report §11.5; fixture `evidence/d2/identity-hook-boundary.test.mjs`). P0 stands; counts are unchanged (60: 5 P0, 13 P1, 26 P2, 16 P3). The isolated-test label is now "fixture". Republished as `server-findings`.
- **Last handoffs:**
  - #1058 `server-work` (L1 chunk 1, `5eb1d6a3`);
  - #1064 `server-audit` (chunk 1, `490ff2e1`);
  - #1069 `server-source` (L1 complete, `9f0b33fa`, awaiting the iMac review);
  - #1071 `server-audit` (chunk 2, `2e9831e6`);
  - #1073 `server-audit` (chunk 3, `ae298852`);
  - exec `server-mvssrdcv-tx96v`: idle informational (no SWEEP-SOCIAL test report yet);
  - #1085 `server-source` (L1 review round 1, `01e3457f`);
  - #1090 `server-source` (owner decision #1087, migration 04, `8a34c002`);
  - #1100 `server-source` (714 fix, `656d99b1`): iMac review-pass #1103;
  - #1107 `blocked` (portal-dist build gate; R draft `2d8a0aaf`; both closure receipts);
  - #1113 `changes-required` / `crosscheck-android` on `bdf97cd4`. The owner's CROSS-CHECKS directive later made TalkBack an owner deferral, so only the contrast item stands;
  - #1118 `server-findings` (`939c6f37`): the iMac cross-checks it;
  - #1124 `review-pass` / `crosscheck-android` on android `a8356cc8`;
  - #1131 `server-findings` (`144e9fe3`, revision for #1127): the iMac's #1134 changes-required on 011's identity wording only;
  - this dispatch: `server-findings` (narrow 011 correction for #1134).
- **Worktree:** `/home/iamnaym0ri/projects/rora-main-b4`.
- **Branch:** `server/platform-sweep`, from `76f721a6`, which is live `/health` `deployedSha` (28 Oct 22:54Z) and the coordinator's named base. The worktree's previous branch `server/verse-b6-s2-r` is untouched.
- **Push:** `core.sshCommand` uses `~/.ssh/rora-agent.sock`, and the agent had the key at turn start. The Vercel deploy guard is in place (`git.deploymentEnabled: false` in all three `vercel.json`).

## 2. Next step

0. **Owner decisions of 29 Oct:**
   - **No relay task allows `admin-portal-build`.** List the `priv-portal-dist` rebuild (with `npm ci`) as an explicit owner-direct-session step in the release proposal, run from reviewed source before the deploy.
   - **Release 1 is NOT applied now:** L1 joins the final combined release on `server/platform-sweep-r`, and all variables are set then.
   - **At the seal:** merge the final android/ios heads into the release commit, tag `archive/<branch>` for every non-ancestor branch, then delete the branches (owner session).

   Update `release-proposal-1.md` (on R) to match at the next assembly turn.
1. **Retry of `server-assemble` (superseded for Release 1 by the owner decision above; the steps remain the recipe for the final release):**
   1. `git switch server/platform-sweep-r` (fast-forward to `origin`; draft head `2d8a0aaf`).
   2. `check_go admin-portal-build`.
   3. `cd rora-admin-portal && npm ci && npm run build`. **`rora-admin-portal` has NO node_modules on rora-Server**, so `npm ci` from `package-lock.json` is part of this build. If `check_go` names the install separately, ask for it as well. The outDir is `../backend-logic/priv-portal-dist`, and vite empties it first. Keep `git status` clean apart from the dist (`node_modules` is ignored).
   4. Commit ONLY `backend-logic/priv-portal-dist`. Verify that `R:backend-logic` differs from `656d99b1` only under `priv-portal-dist`, and that `shared`, `rora-admin-portal` and `rora-frontend` (= `ca86a9e1`) are unchanged.
   5. Run `checkLegalRelease` (only the 4 inherited issues; the dist isn't bound).
   6. In `release-proposal-1.md`, change the status line from DRAFT, and name the release commit in §1.
   7. Push, then publish `source-ready`/`release-source` (task `server-assemble`) with the proposal in the body. Draft at about 3,300 characters.
   - If instead the owner or coordinator decide to release WITHOUT the dist rebuild: change only the proposal's status line (the portal L1 views stay at the `76f721a6` build), push, and publish.
2. **After the release-source:** the owner's grant → `server-verify-deploy`. Then the phones' benign-upload proof → `server-verify`.
3. **After `server-findings`:**
   - the iMac cross-checks it (`crosscheck-server`). #1127 asked for §3.1–3.3, answered in `report.md` §11; #1134 asked for one 011 correction, answered in §11.5. The next iMac verdict is delta-only, against `144e9fe3`. On another changes-required, fix only those items;
   - the android re-check is DONE: `review-pass` on `a8356cc8` (both #1113 §4 items addressed; android's 422 is supported). Don't redo it. A later android re-publish is a delta against `a8356cc8` only.

   The portal action pass is done. The only open report (6 Oct, spam, a non-test profile) is not to be touched (PS-MOD-ADMIN-040).

## 3. Open items and register IDs (`findings.json`)

| ID | State |
|---|---|
| PS-SAFE-API-001 (L1 absent → built) | fixed-unverified |
| PS-SAFE-API-002 (enqueue failure strands a held post; not a bypass) | P2 (was P1), owner triage |
| PS-SEC-DB-003 (history mutable; supersedes SR-MODHIST-GRANT-01) | fixed-unverified by migration 02 |
| PS-SEC-DB-004 (anon/authenticated DML on moderation tables) | open |
| PS-SAFE-API-005 (existing media quarantine) | fixed-unverified (live ban layer + pgproof) |
| PS-SAFE-ADMIN-006 (portal timer) | fixed-unverified (dist rebuild at assembly) |
| PS-SAFE-INFRA-007 (Shield limits, test input) | UNKNOWN, owner supplies |
| PS-DEL-API-008 (deletion stalls; supersedes SR-PURGE-COPYREVIEW-01) | **P0**, owner action |
| PS-DEL-API-009 (`/health` account_deletion flapping) | P3 |
| PS-SAFE-API-010 to 014 (D2 L1, L2, L3, L4, L7) | L2 (011), L3 and L4 are **P0**; 010 P1 (moderator view) |
| PS-SEC-API-015 (CORS dev origins, GAP 5) | P2 |
| PS-SEC-DB-016 (anon membership oracle) | P2, UNKNOWN exposure |
| PS-SEC-DB-017 (grant recount; closes GAP 4) | P2 |
| PS-SEC-REPO-018 (browser profile in history) | P1, owner |
| PS-SEC-REPO-019 (managed DB URL in history) | P2, UNKNOWN |
| PS-SEC-REPO-020 (parking files; supersedes W-6) | P1, due at seal |
| PS-SEC-CI-021 (CI scan scope) | P2 |
| PS-SEC-API-022 (test codes, redeemed) | P3 |
| PS-SEC-API-023 (GAP 6) | P3 |
| PS-SEC-INFRA-024 (GAP 10) | P3 |
| PS-SEC-DEP-025 (backend advisories) | P1 |
| PS-SEC-DEP-026 (portal react-router) | P2 |
| PS-SEC-DEP-027 (embed-worker unpinned) | P2 |
| PS-SAFE-WEB-028 (android copy option) | P3, owner decision |
| PS-SAFE-API-029 (Look Into imports without request facts) | P3 |
| PS-SAFE-WEB-030 (L6 pages, no guidelines URL) | P2 |
| PS-AGE-API-031 (D3 store signals) | P1 |
| PS-SEC-API-032 (legacy /upload without a limit) | P2 |
| PS-SEC-API-033 (GAP 7 answered) | P3 |
| PS-MON-API-034 (logger drops messages, no APM) | P2 |
| PS-SEC-API-035 (A07, fixed-unverified) | P3 |
| PS-OPS-INFRA-036 (backups; supersedes A08, R-004) | P1 |
| PS-OPS-INFRA-037 (rel.mjs, stale main) | P1 |
| PS-OPS-DOCS-038 (stale runbooks) | P2 |
| PS-ADMIN-API-039 (portal controls; allowlist unused) | P2 |
| PS-MOD-ADMIN-040 (open report since 6 Oct) | P2, owner |
| PS-LEGAL-API-041 (10 false requirements) | **P0** |
| PS-LEGAL-API-042 (served documents differ from the intended ones) | P1 |
| PS-SAFE-API-043 (L1 log nit) | fixed-unverified (round 1) |
| PS-LEGAL-API-044 (L1 bound files) | fixed-unverified (round 1; 10 refreshed) |
| iMac register PS-SAFE-API-709 to 713 (L1 review round 1) | fixed-unverified on source (round 1), awaiting the iMac delta review |
| PS-SEC-INFRA-045 (embed debug routes; supersedes R-012) | P2 |
| PS-SEC-API-046 (session cap; R-026) | P3 |
| PS-SEC-INFRA-047 (Railway origin; R-011) | P2, UNKNOWN |
| PS-OPS-INFRA-048 (production env on rora-Server; R-027) | P2, owner |
| PS-LEGAL-API-049 (DMCA agent; R-019) | P2, UNKNOWN |
| PS-SEC-API-050 (R-006, R-008, R-028 not re-verified) | P3 |
| PS-SEC-API-051 (R-001/A01, R-002/A03, A06 repaired) | fixed-unverified |
| PS-MON-INFRA-052 (R-025 heartbeat live) | verified |
| PS-OPS-API-053 (A02 essential jobs run) | verified |
| PS-ADMIN-API-054 (best-effort audit on account and emergency actions) | P2 |
| PS-SEC-CI-055 (CI gating; GAP 2, GAP 3) | P2 |
| PS-SEC-API-056 to PS-MEDIA-API-059 (android cross-check) | P2, P2, P2, P3 deferred |
| PS-LEGAL-API-060 (operator-only export) | P2 accepted-risk (brief D8) |

- **Pinboard:**
  - PS-U.01, PS-U.02 and PS-U.03 are `implemented`.
  - PS-1.01, PS-1.02, PS-1.03, PS-1.04 and PS-1.06 are `implemented` (assessed).
  - PS-1.05 is `implemented`: the read-only pass on 28 Oct, and the action pass on 29 Oct on both test reports. The appeal step is owner-filed only and was not exercised.
- **Owner prerequisites for the L1 release** (`child-safety-l1.md` §7):
  - the Shield variables;
  - the evidence public key;
  - the alert email, which is **now required**: without it the stage holds every upload;
  - DNS TXT for `rorasocial.com` (plus `api.rorasocial.com` if the portal asks);
  - no volume (decided).

## 4. Phone and preservation state

- The server role touches no phone and takes no social actions.
- **Portal:**
  - a read-only pass on 28 Oct;
  - the action pass on 29 Oct 02:21Z: one login; soft-hide and restore of DMs 336 and 337; both reports `7b819c68` and `6d6a1ae2` closed `resolved_no_action`; signed out. Logged in `social-ledger.md`.

  The phones may now unsend 336 and 337. The DM state rows keep reason code `spam` while visible/clean (normal restore residue).
- `portal.env` is present with all 4 keys; the login works from rora-Server (tier `admin`). The script is `evidence/portal/portal-pass.mjs`.
- **Each login is audited and counts toward the 5-per-15-minute lockout:** don't loop it.

## 5. What not to redo

- **Shield facts:** OpenAPI 1.1.0 (copy in `evidence/child-safety-l1/`) and the SDKs at TS `37c633fb` and Python `3dc3b198`. There is no published rate limit or match test input.
- **Live catalog reads for migrations 01 and 02:** `evidence/catalog/`. The 02 guard is empty on live; `purge_user_mod_records` is not executable by any API role.
- **Phase 1 chunk 1 reads:** done (`evidence/catalog/d1-purge.mjs`, `a-*.mjs` with results). The redacting secret scan is done: `evidence/secrets/` (scanner and outputs; parking* excluded by pathspec; 2,431 commits walked).
- **npm audit:** done (`evidence/npm-audit-*.json`).
- **Chunk 3:** done.
  - Carried-ID table: `report.md` §8.1.
  - Evidence: `evidence/catalog/r025-heartbeat.mjs` with results.
  - The `checkLegalRelease` run shows 12 issues (4 inherited, plus 8 L1 bindings).
- **The iMac cross-check revision (#1127):** done (`report.md` §11). Evidence: `evidence/a/csrf-boundary.test.mjs` (11/11), `evidence/d2/text-filter-boundary.test.mjs` (3/3; run with `--experimental-test-module-mocks` from `backend-logic`), `evidence/catalog/d2-media-gates.mjs` and `d2-text-policy.mjs` with their results, `npm-audit-aestheticBuilder.json` and `npm-audit-root.json`. `check_go pip-audit-install` was denied in `server-address-crosscheck`.
- **Chunk 2:** done.
  - Evidence: passive L6 checks (in the report), `evidence/catalog/portal-*.mjs` with results, `evidence/portal/`.
  - The `release.json` requirement table is in `report.md` §7.
- **Whole-suite base comparison:** done (`whole-suite-comparison.json`; 7 inherited failures at `76f721a6`).
  - Base tree: `git archive` into `/tmp/ps-base`.
  - Runner: `/tmp/ps-run/run.sh`.
- **Upload-touching tests** that exercise other behaviour need the explicit pass-through (`__passThroughKnownContentStageForTests`): 8 files carry it.
- **L1 chunk 2 facts:**
  - The quarantine reuses the live ban layer; `account_content_hidden_v1` drives 3 readers (`evidence/catalog/l1-quarantine-live-results.json`).
  - The portal build is denied in `server-fix-continue`.
  - The Python worker's restricted set is deliberately unchanged (`child-safety-l1.md` §11.4).
- **Release 1 facts:**
  - Railway project `694d97d3-…`, service `rora`, environment `production`. Active API deployment `8bb1a0cd-e29c-45a2-b881-a1c11fc3105e` (`76f721a6`, read on 29 Oct); it is the rollback target.
  - `rel.mjs` exists only in the R2a receipt appendix (`docs/reports/verse-batch6/stage2/evidence/release-application-r2a.md`).
  - The portal dist is committed (Railway doesn't build it). R merges `ca86a9e1` (client) and `1023f9a1` (iOS docs); the merges are conflict-free.
- **Running the proofs:** `node tests/childSafetyL1Evidence.pgproof.mjs` (docker `postgres:17`) (28 checks) and `npx vitest run tests/childSafetyL1*.test.mjs` (43 tests) with `SUPABASE_URL=http://127.0.0.1:9`.
- **Round-1 facts:**
  - Supabase Storage `list` `search` is a name **prefix** filter, so pending match records live in `known-content/pending/`. The fakes model this, with a negative control.
  - The essential job `essential.known_content_recovery` matches the live claim guard.
  - `verseB6ReaderUploadRefusals.test.mjs` now takes the pass-through, because L1 precedes the decoder.
  - `essentialScheduler.test.mjs` and `mobileRetention.proof.mjs` fail at the base too (environment).
  - Whole suite: 2968/2975 after 04, the same 7 inherited failures (no JS changed in the 714 delta).
  - 714: every seal gate uses `known_content_seal_envelope_valid_v1` / `known_content_seal_digest_v1` (01). Compare with `coalesce(…, false)` or `IS NOT TRUE`, never bare. Negative control: `evidence/child-safety-l1/pgproof-714-negative-control-8a34c002.txt`. The iMac has no docker; their PG 18.4 run is attributed to them.
  - 04 facts: the largest upload is 50,000,000 bytes (`MESSAGE_ATTACHMENT_MAX_BYTES`), and the bucket limit is 64 MiB. Postgres reads `interval '1 year' year` as a field qualifier, so give the alias with AS. The self-hosted PostgREST body limit for a base64 row is UNKNOWN.
