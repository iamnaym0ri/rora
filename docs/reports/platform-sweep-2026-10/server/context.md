# Server context file: PLATFORM-SWEEP

Read this first after any fresh session or retry. Then do the start-of-turn check: if the task's work is already committed and pushed, publish the owed handoff and stop.

## 1. RESUME HERE

- **Phase:** Phase 1, with CHILD-SAFETY-L1 (owner-marked urgent) running alongside it.
- **Current task:** `server-urgent` (#1045 `urgent-fix`): CHILD-SAFETY-L1, chunk 1 done.
- **Last handoff:** the `server-work` for chunk 1 (exec `server-mvspok7p-k1403`), source = the commit that adds this file on `server/platform-sweep` (work commits `3ca596c2` and `7d763687`).
- **Worktree:** `/home/iamnaym0ri/projects/rora-main-b4`.
- **Branch:** `server/platform-sweep`, from `76f721a6`, which is live `/health` `deployedSha` (28 Oct 22:54Z) and the coordinator's named base. The worktree's previous branch `server/verse-b6-s2-r` is untouched.
- **Push:** `core.sshCommand` uses `~/.ssh/rora-agent.sock`, and the agent had the key at turn start. The Vercel deploy guard is in place (`git.deploymentEnabled: false` in all three `vercel.json`).

## 2. Next step

1. **Finish CHILD-SAFETY-L1, then publish `server-source` for the iMac review:**
   - quarantine the suspended uploader's existing media, through an account-level hold read in `readFilter` (PS-SAFE-API-005);
   - add the portal list of `upload_admission` cases with an age timer and the record-report action, with no media rendered (PS-SAFE-ADMIN-006; `rora-admin-portal`; `check_go` before any build);
   - add Shield to the platform heartbeat;
   - draft the §8 privacy, Data safety and App Privacy text.
2. **Then the Phase 1 audit,** in order:
   - D1 purge trace (SR-PURGE-COPYREVIEW-01; the new legal-hold gate sits before the copy review);
   - D2 L1–L7 inventory (§1 of the L1 report is the entry-point half);
   - secrets by name and history;
   - RLS and grants recount (84 anon / 187 PUBLIC baseline);
   - CORS;
   - the rest.

## 3. Open items and register IDs (`findings.json`)

| ID | State |
|---|---|
| PS-SAFE-API-001 (L1 absent → built) | fixed-unverified |
| PS-SAFE-API-002 (Vision enqueue fail-open) | open, owner triage |
| PS-SEC-DB-003 (history mutable; supersedes SR-MODHIST-GRANT-01) | fixed-unverified by migration 02 |
| PS-SEC-DB-004 (anon/authenticated DML on moderation tables) | open |
| PS-SAFE-API-005 (existing media quarantine) | open, next chunk |
| PS-SAFE-ADMIN-006 (portal timer) | open, next chunk |
| PS-SAFE-INFRA-007 (Shield limits, test input) | UNKNOWN, owner supplies |

- **Pinboard:** PS-U.01, PS-U.02 and PS-U.03 are `in_progress`. Nothing else has moved.
- **Owner prerequisites for the L1 release** (`child-safety-l1.md` §7): the Shield variables, the evidence public key, the alert email, and DNS TXT for `rorasocial.com` (plus `api.rorasocial.com` if the portal asks).

## 4. Phone and preservation state

The server role touches no phone. There are no social actions (`social-ledger.md` is empty) and no portal actions yet. `~/.config/rora-sweep/portal.env` has not been read.

## 5. What not to redo

- **Shield facts:** OpenAPI 1.1.0 (copy in `evidence/child-safety-l1/`) and the SDKs at TS `37c633fb` and Python `3dc3b198`. There is no published rate limit or match test input.
- **Live catalog reads for migrations 01 and 02:** `evidence/catalog/`. The 02 guard is empty on live; `purge_user_mod_records` is not executable by any API role.
- **Whole-suite base comparison:** done (`whole-suite-comparison.json`; 7 inherited failures at `76f721a6`).
  - Base tree: `git archive` into `/tmp/ps-base`.
  - Runner: `/tmp/ps-run/run.sh`.
- **Upload-touching tests** that exercise other behaviour need the explicit pass-through (`__passThroughKnownContentStageForTests`): 8 files carry it.
- **Running the proofs:** `node tests/childSafetyL1Evidence.pgproof.mjs` (docker `postgres:17`) and `npx vitest run tests/childSafetyL1*.test.mjs` with `SUPABASE_URL=http://127.0.0.1:9`.
