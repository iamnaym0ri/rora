# Server context file: PLATFORM-SWEEP

Read this first after any fresh session or retry. Then do the start-of-turn check: if the task's work is already committed and pushed, publish the owed handoff and stop.

## 1. RESUME HERE

- **Phase:** Phase 1, with CHILD-SAFETY-L1 (owner-marked urgent) running alongside it.
- **Current task:** `server-fix-continue` (CHILD-SAFETY-L1 chunk 2): done and published as **`server-source`** for the iMac's first review of the whole L1 diff (base `76f721a6` → this commit). Phase 1 audit chunk 1 is also done (`report.md`).
- **Last handoffs:**
  - #1058 `server-work` (L1 chunk 1, `5eb1d6a3`);
  - #1064 `server-audit` (Phase 1 chunk 1, `490ff2e1`);
  - this turn's `server-source` (exec `server-mvsquvg6-mn631`), source = the commit that adds this revision of the file.
- **Worktree:** `/home/iamnaym0ri/projects/rora-main-b4`.
- **Branch:** `server/platform-sweep`, from `76f721a6`, which is live `/health` `deployedSha` (28 Oct 22:54Z) and the coordinator's named base. The worktree's previous branch `server/verse-b6-s2-r` is untouched.
- **Push:** `core.sshCommand` uses `~/.ssh/rora-agent.sock`, and the agent had the key at turn start. The Vercel deploy guard is in place (`git.deploymentEnabled: false` in all three `vercel.json`).

## 2. Next step

1. **CHILD-SAFETY-L1:** wait for the iMac `server-review` of the L1 server-source.
   - On `changes-required`: fix only those findings and publish a new server-source.
   - On pass: `server-continue-after-source`. L1 is the server's complete L1 backend; Phase 1 audit work continues.
   - Assembly must rebuild `priv-portal-dist` (`check_go` at `server-assemble`) and apply migrations 01, 02 and 03 under the owner's grant (`child-safety-l1.md` §7).
2. **Phase 1 audit, next chunk** (`report.md` §5):
   - L6 URLs and D3 store signals;
   - the ASVS walk: OAuth state, IDOR, rate limits, A07 logs, logger drop;
   - the upload magic-byte table;
   - portal controls and the portal pass (`portal.env`, TOTP);
   - D4–D7;
   - D8 and `release.json`.

   Then `server-findings`, once the ledger is reversed (empty so far).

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

- **Pinboard:** PS-U.01, PS-U.02 and PS-U.03 are `implemented`. PS-1.01, PS-1.02 and PS-1.03 are `in_progress`.
- **Owner prerequisites for the L1 release** (`child-safety-l1.md` §7): the Shield variables, the evidence public key, the alert email, and DNS TXT for `rorasocial.com` (plus `api.rorasocial.com` if the portal asks).

## 4. Phone and preservation state

The server role touches no phone. There are no social actions (`social-ledger.md` is empty) and no portal actions yet. `~/.config/rora-sweep/portal.env` has not been read.

## 5. What not to redo

- **Shield facts:** OpenAPI 1.1.0 (copy in `evidence/child-safety-l1/`) and the SDKs at TS `37c633fb` and Python `3dc3b198`. There is no published rate limit or match test input.
- **Live catalog reads for migrations 01 and 02:** `evidence/catalog/`. The 02 guard is empty on live; `purge_user_mod_records` is not executable by any API role.
- **Phase 1 chunk 1 reads:** done (`evidence/catalog/d1-purge.mjs`, `a-*.mjs` with results). The redacting secret scan is done: `evidence/secrets/` (scanner and outputs; parking* excluded by pathspec; 2,431 commits walked).
- **npm audit:** done (`evidence/npm-audit-*.json`).
- **Whole-suite base comparison:** done (`whole-suite-comparison.json`; 7 inherited failures at `76f721a6`).
  - Base tree: `git archive` into `/tmp/ps-base`.
  - Runner: `/tmp/ps-run/run.sh`.
- **Upload-touching tests** that exercise other behaviour need the explicit pass-through (`__passThroughKnownContentStageForTests`): 8 files carry it.
- **L1 chunk 2 facts:**
  - The quarantine reuses the live ban layer; `account_content_hidden_v1` drives 3 readers (`evidence/catalog/l1-quarantine-live-results.json`).
  - The portal build is denied in `server-fix-continue`.
  - The Python worker's restricted set is deliberately unchanged (`child-safety-l1.md` §11.4).
- **Running the proofs:** `node tests/childSafetyL1Evidence.pgproof.mjs` (docker `postgres:17`) (20 checks) and `npx vitest run tests/childSafetyL1*.test.mjs` (29 tests) with `SUPABASE_URL=http://127.0.0.1:9`.
