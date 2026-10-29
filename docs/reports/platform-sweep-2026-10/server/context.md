# Server context file: PLATFORM-SWEEP

Read this first after any fresh session or retry. Then do the start-of-turn check: if the task's work is already committed and pushed, publish the owed handoff and stop.

## 1. RESUME HERE

- **Phase:** Phase 1, with CHILD-SAFETY-L1 (owner-marked urgent) running alongside it.
- **Current task:** `server-address-review` (exec `server-mvsw9ru7-vrrb6`). The iMac's #1097 was changes-required on `8a34c002`, with PS-SAFE-API-714 P1 (NULL seal metadata passed the 04 CHECK, the 01 mark function and the 04 delete guard). That is fixed with one strict envelope validator in 01 (`child-safety-l1.md` §14), and the new server-source asks for the iMac's delta review from `8a34c002`.
- **Last handoffs:**
  - #1058 `server-work` (L1 chunk 1, `5eb1d6a3`);
  - #1064 `server-audit` (chunk 1, `490ff2e1`);
  - #1069 `server-source` (L1 complete, `9f0b33fa`, awaiting the iMac review);
  - #1071 `server-audit` (chunk 2, `2e9831e6`);
  - #1073 `server-audit` (chunk 3, `ae298852`);
  - exec `server-mvssrdcv-tx96v`: idle informational (no SWEEP-SOCIAL test report yet);
  - #1085 `server-source` (L1 review round 1, `01e3457f`);
  - #1090 `server-source` (owner decision #1087, migration 04, `8a34c002`);
  - this dispatch: `server-source` (714 fix). The commit is in the handoff and in `git log`.
- **Worktree:** `/home/iamnaym0ri/projects/rora-main-b4`.
- **Branch:** `server/platform-sweep`, from `76f721a6`, which is live `/health` `deployedSha` (28 Oct 22:54Z) and the coordinator's named base. The worktree's previous branch `server/verse-b6-s2-r` is untouched.
- **Push:** `core.sshCommand` uses `~/.ssh/rora-agent.sock`, and the agent had the key at turn start. The Vercel deploy guard is in place (`git.deploymentEnabled: false` in all three `vercel.json`).

## 2. Next step

1. **CHILD-SAFETY-L1:** wait for the iMac's delta `server-review` of the round-1 server-source.
   - On `changes-required`: fix only those findings, run `checkLegalRelease` (only the 4 inherited issues may remain; refresh exactly the changed bound files), and publish a new server-source.
   - On pass: `server-continue-after-source`. L1 is the server's complete L1 backend; Phase 1 audit work continues.
   - **Decided (#1087):** no volume; the database fallback is migration 04 (§13). Release order: 01, 02, 03, 04, then the API. Rollback order: 04 first.
   - **Owner fact (29 Oct):** `RORA_CHILD_SAFETY_ALERT_EMAIL` and `RORA_MEDIA_ALERT_EMAIL` are both `rora-contact@rorasocial.com` (§7 table). At release, check the live variable NAMES only.
   - Assembly must rebuild `priv-portal-dist` (`check_go` at `server-assemble`) and apply migrations 01, 02 and 03 under the owner's grant (`child-safety-l1.md` §7).
2. **PORTAL ACTION PASS (standing directive, its own server-audit turn):** both SWEEP-SOCIAL test reports exist: `7b819c68-2ede-4e19-b566-132a852236f9` (28 reported 30's DM 336) and `6d6a1ae2-9c5e-4a1b-8e4c-37f296ad5f73` (30 reported 28's DM 337). For each: triage, one reversible action, the appeal path if one exists, reverse, check the audit trail, close. Ledger every action, then publish `server-audit` with both closure receipts. Never touch report 040 or any other report.
3. **Phase 1, what is left:**
   - the portal action pass (triage, action, appeal, user action, then closing each test report and logging it) once android or imac file SWEEP-SOCIAL test reports;
   - the android cross-check when its findings arrive;
   - then `server-findings`.

   The only open report (6 Oct, spam, a non-test profile) is not to be touched.

   Directive (coordinator): android (account 30) files ONE spam/other report on account 28's `[sweep-test]` content, and the iMac (28) files ONE on 30's. They name the report ids. Re-run `portal-test-reports-since.mjs` first; act only when the reporter AND the subject owner are 28/30.

## 3. Open items and register IDs (`findings.json`)

| ID | State |
|---|---|
| PS-SAFE-API-001 (L1 absent → built) | fixed-unverified |
| PS-SAFE-API-002 (Vision enqueue fail-open) | open, owner triage |
| PS-SEC-DB-003 (history mutable; supersedes SR-MODHIST-GRANT-01) | fixed-unverified by migration 02 |
| PS-SEC-DB-004 (anon/authenticated DML on moderation tables) | open |
| PS-SAFE-API-005 (existing media quarantine) | fixed-unverified (live ban layer + pgproof) |
| PS-SAFE-ADMIN-006 (portal timer) | fixed-unverified (dist rebuild at assembly) |
| PS-SAFE-INFRA-007 (Shield limits, test input) | UNKNOWN, owner supplies |
| PS-DEL-API-008 (deletion stalls; supersedes SR-PURGE-COPYREVIEW-01) | **P0**, owner action |
| PS-DEL-API-009 (`/health` account_deletion flapping) | P3 |
| PS-SAFE-API-010 to 014 (D2 L1, L2, L3, L4, L7) | L3 and L4 are **P0** |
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

- **Pinboard:**
  - PS-U.01, PS-U.02 and PS-U.03 are `implemented`.
  - PS-1.01, PS-1.02, PS-1.03, PS-1.04 and PS-1.06 are `implemented` (assessed).
  - PS-1.05 is `in_progress` (read-only pass done; the action pass waits on test reports).
- **Owner prerequisites for the L1 release** (`child-safety-l1.md` §7):
  - the Shield variables;
  - the evidence public key;
  - the alert email, which is **now required**: without it the stage holds every upload;
  - DNS TXT for `rorasocial.com` (plus `api.rorasocial.com` if the portal asks);
  - no volume (decided).

## 4. Phone and preservation state

- The server role touches no phone and takes no social actions.
- **Portal:** one read-only pass on 28 Oct (login, views, logout; audited). No decision, release or report change. Logged in `social-ledger.md`.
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
- **Running the proofs:** `node tests/childSafetyL1Evidence.pgproof.mjs` (docker `postgres:17`) (28 checks) and `npx vitest run tests/childSafetyL1*.test.mjs` (43 tests) with `SUPABASE_URL=http://127.0.0.1:9`.
- **Round-1 facts:**
  - Supabase Storage `list` `search` is a name **prefix** filter, so pending match records live in `known-content/pending/`. The fakes model this, with a negative control.
  - The essential job `essential.known_content_recovery` matches the live claim guard.
  - `verseB6ReaderUploadRefusals.test.mjs` now takes the pass-through, because L1 precedes the decoder.
  - `essentialScheduler.test.mjs` and `mobileRetention.proof.mjs` fail at the base too (environment).
  - Whole suite: 2968/2975 after 04, the same 7 inherited failures (no JS changed in the 714 delta).
  - 714: every seal gate uses `known_content_seal_envelope_valid_v1` / `known_content_seal_digest_v1` (01). Compare with `coalesce(…, false)` or `IS NOT TRUE`, never bare. Negative control: `evidence/child-safety-l1/pgproof-714-negative-control-8a34c002.txt`. The iMac has no docker; their PG 18.4 run is attributed to them.
  - 04 facts: the largest upload is 50,000,000 bytes (`MESSAGE_ATTACHMENT_MAX_BYTES`), and the bucket limit is 64 MiB. Postgres reads `interval '1 year' year` as a field qualifier, so give the alias with AS. The self-hosted PostgREST body limit for a base64 row is UNKNOWN.
