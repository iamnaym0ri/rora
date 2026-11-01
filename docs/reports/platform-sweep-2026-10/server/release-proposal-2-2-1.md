# PLATFORM-SWEEP Release 2.2.1 proposal: the release-source record for R2.2.1 `e298456f` (already live under the owner's 2.2 grant)

## 0. Status in plain words

**R2.2.1 is already deployed and applied.** It went live in the owner-granted direct session of 1 Nov 2026 under the release 2.2 grant. The owner authorized the two fixes in that session after the R2.2 smoke found two defects. The record is the grant receipt `evidence/release-2-2-application.md`, committed docs-only as **`d2132d35`** after R2.2.1.

| Unit | Live now | Source |
|---|---|---|
| API | **`e5fde932-bf87-413e-b88e-4d4589892014`**, the only active deployment | R2.2.1 `e298456f` |
| Embed worker | **`8cba9d56-433e-4431-b69b-ceab29cd781c`**, the only active deployment | R2.2.1 `e298456f` |
| Web | **`dpl_3NQNSjGc6T4wBfoS8GbD7g2G4h3g`** on rorasocial.com, app. and www. | R2.2 `1a3d4bd4`. `rora-frontend` is unchanged in R2.2.1, so the web was not redeployed |
| Migrations | 22, 23, 24 and 25 applied and verified, each with its D-066 runtime read | R2.2 (no SQL in 2.2.1) |
| `prod-pin` | **`e298456f`** (moved at 20:09:32Z on the owner's word) | — |
| Re-check switch | **ON** since 20:05:47Z (owner decision (a)). The first full pass (PS-U.05) is running | — |
| Off-site backup (036) | `offhost.state = copied`, verified by download | — |

**This release-source does not ask for a new deploy, migration, variable change or data-host step.** This turn took no production action. It did not deploy, change a variable, run SQL, push `main` or `prod-pin`, or send email.

It does three things:
- it binds R2.2.1 into the release chain, so the remaining steps are bound to the commit that is actually live: the owner's Backend live confirmation, then `server-verify-deploy` (read-only), then both phones' installs, then `server-verify-release`;
- it records that the iMac reviewed the source after the fact (**REVIEW-PASS #1684** on `e298456f`);
- it gives the rollback chain for what is live now.

**Owner step requested:** confirm Backend live for **R2.2.1 `e298456f`**, as applied under the 2.2 grant (receipt `d2132d35`). No new grant session is needed. Never press the Railway dashboard Deploy.

## 1. The source

**R2.2.1 = `e298456f4e6fdee3d46066e6f6bc922e0e666d42`** on `server/platform-sweep-22-r`. This is `source.commit`. There is no new product commit and no re-merge (coordinator approval for this turn).

| Commit | What | Review |
|---|---|---|
| R2.2 `1a3d4bd4` (product `768e7c85`) | server-source `4f170af9` + android client-source `9b6e919c`; iOS native = `35b27392` | iMac #1666; client-contract #1676; iPhone parity #1679; ios-review #1600; release-source #1681 |
| `302903ad` | Hub receipt lookup: the persona comes from the read authority's validated membership (defect 1, smoke S4) | iMac **#1684** |
| **`e298456f`** | prescreen bookkeeping counts only the policy's required capabilities; the worker binding is re-bound (defect 2, smoke S2) | iMac **#1684** |
| `d2132d35` (docs only, after R2.2.1) | the 2.2 / 2.2.1 grant receipt | — |
| this proposal's commit (docs only, after `d2132d35`) | this file and `release-2-2-1/assembly-checks.txt` | — |

The branch head is a docs-only commit. **What runs in production is `e298456f`.** `git diff --name-only e298456f d2132d35` touches only `docs/` (116 files, 0 outside `docs/`). This proposal's commit also touches only `docs/`.

`server/platform-sweep-r` stays `5549b386` (the 2.1 receipt) and `server/platform-sweep-22` stays `4f170af9`. Neither was moved.

### 1.1 Trees (`release-2-2-1/assembly-checks.txt`)

| Path | Tree at R2.2.1 | Equals |
|---|---|---|
| `backend-logic` | `ea8df094…` | R2.2 + `sendReceiptLookup.js` + `cs6HubReceiptLookup.test.mjs` |
| `shared` | `17ae5d7d…` | R2.2 + one `release.json` binding line |
| `embed-worker` | `f2e7284e…` | R2.2 + `rora_embed_worker.py` + `proofs/prescreen_contract.py` |
| `.github`, `infra`, `scripts`, `rora-admin-portal`, `backend-logic/priv-portal-dist`, `rora-landing`, `rora-waitlist`, `rora-frontend/android` | unchanged | R2.2 |
| `rora-frontend` | `f3b7ce06…` | R2.2 = android `9b6e919c` |
| `rora-frontend/ios` | `50736967…` | `35b27392` = R2.1 = R2.2 |

- **The diff from R2.2 is 5 files, +65 / −7.**
- **Lockfiles are unchanged:** backend `c71cf5a5…`, frontend `2105a67b…`.
- **No migration, workflow, infra or portal change.**

### 1.2 Checks

**Run this turn** (I, on a `git archive` of `e298456f`):

| Check | Result |
|---|---|
| Legal | `assertLegalArtifactIntegrity({verifySources: true})` PASS, **349** bindings, `activationAllowed=false`. `checkLegalRelease` shows the 4 inherited issues (`release_prerequisites_unresolved`, `terms_selection_mismatch`, `privacy_selection_mismatch`, `release_evidence_incomplete`). The only change from R2.2 is `embed-worker/rora_embed_worker.py`: `b92851d8…` → `bbe3ca5a…`, which equals the file's sha256 |
| Client build check (`check_go client-build-check`: go) | `npm ci` on lock `2105a67b…`: 287 packages. `npm run build` exit 0: isolation 17 files clean; operations 18/18; freeze **9813/9813**; the Vite legal guard passed on the re-bound `release.json`; **2987 modules**; private-data-plane 0 findings; `public-legal/privacy.html` carries `backups-interim` and `safety-checks-interim`; 0 source maps. Nothing committed |
| Hub receipt lookup | `tests/cs6HubReceiptLookup.test.mjs` **13/13** |
| Worker proofs | `run_worker_proofs.py --ci` **6/6** (`prescreen_contract` 10 tests) |

**Carried, not re-run:**

| Check | Result |
|---|---|
| GitHub CI on `e298456f` | Rora Backend Suites **41343625383**, Rora Baseline Checks **41343625400**, Secret Scan **41343625571**. Every executed job is success (10 jobs, including Legal Artifact Integrity, Embed Worker Proofs, Backend Vitest, Security Node Suites, and Frontend Lint And Build with its Vite legal guard). Public Schema Exposure Gate is skipped by its own `if:`. Read by `rel.mjs ci` (ok=true) in the grant session (receipt §9) and by the iMac (#1684). **Not readable from rora-Server in a relay turn (no token)** |
| Whole backend vitest | **3786/3786** on `e298456f` (receipt §9) |
| Since the R2.2 assembly | 15/15 security pgproofs (271 checks), `ciGate` 11/11, Phase 6 39/39. 2.2.1 changes no SQL, workflow, infra or Command Panel file |

## 2. The release 2.2 proposal is part of this proposal

`release-proposal-2-2.md` at `e298456f` (sha256 `23926eff3ff94620b2820e9db4e5c8cdca53178793b90db17415c8cd15a3bc34`, unchanged since R2.2) is the base. The receipt records how it was applied.

| 2.2 step | Applied (receipt) |
|---|---|
| §3.1 P0 | MATCH. CI on R2.2: 41279893656 / 41279893659 / 41279893643. Prerequisite reads passed. Restore point `rora-recovery-20261101T041548Z.cms` |
| §3.3 migrations | 22 `1cba01a1…` 97/97, 23 `50ac3c42…` 72/72, 24 `a9611a72…` 271/271, 25 `a36b728d…` 62/62. Each has its D-066 read. Live deletion-manifest proof 6/6 (128 entries, 136 columns). **Sensitivity:** all four were pre-approved (A3); 22 and 25 are SENSITIVE (triggers on write-path tables); 24 is sensitive in effect while ON. Lock and backfill: catalog-only changes on existing tables, no backfill |
| §3.4 / §3.5 deploys | API `f2b5aab7` and worker `00334ee5` on R2.2; then replaced by the 2.2.1 deploys (§3.2 below) |
| §3.6 web | `dpl_3NQNSjGc…`. `backups-interim` hash `4d97ea25…` and `safety-checks-interim` `254dba5b…` on both hosts |
| §3.7 036 | off-site copy made: `offhost:offsite-backups/rora-recovery-20261101T184951Z.cms`. Owner: 7-day lifecycle and 7-day bucket lock set; the R2 names removed from rora-Server's `.env`. **The restore proof (runbook §4) was not part of this grant** |
| §2.D owner decisions | D.1 **yes**: ship with the posts/rooms presend gap recorded as an improvement item. D.2 **(a)**: switch ON now. D.3 is not recorded separately in the receipt; the notice went out website-only as proposed (no in-app notice, no email) |
| §3.9 switch | ON at 20:05:47Z; cycle 1 started 20:06:23Z (517 objects); 0 withholds and 0 events at 20:09Z |

## 3. The 2.2.1 addendum (from receipt §9–§12)

### 3.1 The two fixes

| | Defect (live smoke on R2.2) | Fix | Proof |
|---|---|---|---|
| **1** `302903ad` (S4; PS-FUNC-API-726, `cs6-hub-receipt` .3) | Every Hub receipt lookup and every tombstone lookup answered 409 `CHANNEL_HUB_RECEIPT_SCOPE_MISMATCH`. The read authority leaves `senderSubaccount` null, so the 2.2 client could never see `committed` or `committed_unavailable`. Safety held: a replay of a deleted send was refused (410), and `unknown` never allows a resend | `callerPersona(authority)`: use `senderSubaccount.id`, otherwise the validated active membership's `subaccount_id`. No persona still answers 409 (fails closed). The shared authority is unchanged | The harness now returns the real read shape. It fails 8 tests on R2.2 and passes **13/13** with the fix |
| **2** `e298456f` (S2; CS6-PRESEND-1) | Every image prescreen finished `failed / incomplete`, because capabilities the policy does not require counted as incomplete | Only `record["required"]` decides. A required capability with no result counts as not completed (fails closed). This is bookkeeping only: nothing reads the job status | The new case fails on R2.2's worker and passes **10/10** with the fix; worker proofs 6/6. Legal re-bind as in §1.2 |

### 3.2 The 2.2.1 deploys (applied; guarded SHA method)

- **API:** `rel.sh deploy e298456f… f2b5aab7… 1a3d4bd4…`.
  - CI gate ok at 19:55:58Z.
  - **`e5fde932`** started 19:56:00Z and reached SUCCESS at 19:59:25Z.
  - PASS: `/health` on R2.2.1; variables fingerprint `9606481c` unchanged; unrelated services unchanged; 1 trigger.
  - After: G-0 holds (direct 403 `origin_not_allowed`, through Cloudflare 200). Logs show 0 ERROR or WARN and 0 `source_mismatch`.
- **Worker:** `rel-worker.mjs deploy e298456f… 00334ee5… 1a3d4bd4…`.
  - **`8cba9d56`** reached SUCCESS at 20:03:48Z.
  - PASS: worker `/health` ok; worker variables `0e386588` unchanged; API unchanged; 0 triggers.
- **Not changed by 2.2.1:** web, migrations, variables, lockfiles, the portal dist.

### 3.3 Re-smoke on R2.2.1 (20:04:25–20:04:59Z; account 50, Verse 293; ledgered and reversed)

| # | Result |
|---|---|
| S2 | stage `verified`; prescreen job 2 **`done / completed`**; the `media_screening_results` count was 1 before Send and 1 after (the answer was reused); the message was released; the attachment was served with the matching sha256. **PASS** |
| S4 | lookup X **`committed`**; after deletion **`committed_unavailable` / `message_deleted`**, `exactReplayAllowed: false`; Y **`unknown` / `unproven_absence`**; replay of X **410**, nothing written, 1 tombstone. **PASS** |
| S5 / S6 | withhold list complete and empty; re-check OFF before the switch. **PASS** |
| S7 / S8 / S9 | G-0 403/200; `minimumVersion` null on both platforms; web `dpl_3NQNSjGc…` on all three hosts. **PASS** |
| S10 | both messages deleted. Balance: 0 of the 5 smoke messages remain. Residue belongs to account 50 and is purged with it: 4 tombstones, 1 room receipt, 2 prescreen jobs, 2 staged objects. S3 (room retry) passed on R2.2, and 2.2.1 does not touch that path |

## 4. Migrations in 2.2.1

**None.** The 2.2 migrations are listed in §2. Their rollback state now:
- **25** refuses: tombstones exist.
- **24** refuses: the switch has been used, so the off path is the switch.
- **23** refuses while a job is in flight.
- **22** refuses while a receipt exists.

Keeping each one is safe with an older API (2.2 proposal §3.3).

## 5. Rollback chain (what is live now)

| Unit | Order | Tool / step |
|---|---|---|
| **API** | 1. **`f2b5aab7-3161-429f-ba55-8fb2b23b29e3`** (R2.2); 2. **`98264d5f-a2ed-42cb-adf9-1ff9b8a7dde0`** (R2.1) | `tools/rollback-api221.mjs`, then `tools/rollback-api22.mjs` (receipt evidence; their hashes are listed in `tools-sha256.txt`). Going back to R2.2 brings back defect 1, which fails closed: lookups answer 409 and clients stay at unknown, with no resend. **Never `446995f5`, `79b56524` or `4d2327da`** |
| **Embed worker** | 1. **`00334ee5-02fc-451b-9fb6-76ec2b641ab6`** (R2.2); 2. **`99362cd7-9281-40fe-a4cf-8f6bd88d55db`** (R2.1) | Railway rollback. R2.2's worker brings back defect 2 (bookkeeping only) |
| **Web** | **`dpl_BbpJ62dpwnFtaestwzM3c5QRCToQ`**, **only after the off-site copy is turned off** | First remove `offhost` from `/etc/rora-recovery/config.json` (the pre-change copy is beside it) and rerun `install-recovery.sh`; then promote. Otherwise the served notice would describe a copy that no longer runs |
| **Re-check** | at any time | `SELECT public.set_media_recheck_mode_v1('off', '<reason>');` as the database owner |
| **Migrations** | reverse order, only after the API rollback | §4. Never run a rollback that is not sha-checked |
| **`prod-pin`** | with whichever API rollback is used | back to `1a3d4bd4` (R2.2) or `78a8a608` (R2.1) |
| **Legal** | — | nothing activated; `activationAllowed=false` |

## 6. Old-client compatibility

- **R2.1 builds** (still installed until the phones update): the same as 2.2 proposal §4. 2.2.1 changes only the receipt lookup route, which R2.1 clients don't use, and the worker's bookkeeping, which they can't see.
- **The R2.2 client** (android `9b6e919c`, the live web): the lookup now answers `committed` and `committed_unavailable` instead of 409, so PS-FUNC-WEB-064's terminal exits are reachable from the server's answer.
- **Version floor:** null. No client is told to update.

## 7. Checks for `server-verify-deploy` (read-only, after the owner's Backend live)

- `/health`: `deployedSha` = `e298456f`; workers ok (19 once `drift` registers); knownContent `ready`; `essential.media_recheck` ok.
- Railway: API active = `e5fde932` only; worker = `8cba9d56`; 1 `prod-pin` trigger; `origin/prod-pin` = `e298456f`.
- The deployed trees equal §1.1.
- Web: `dpl_3NQNSjGc…` on all three hosts, with `backups-interim` = `4d97ea25…`.
- G-0: direct 403, through Cloudflare 200.
- Re-check status and withhold counts (names and counts only).

## 8. What this release carries (closed by ID at `release-verified`)

| ID | State proposed after deploy-verified |
|---|---|
| PS-FUNC-API-726 / CS6-HUB-RELEASE-RECEIPT | fixed; live re-smoke S4 passed; reviewed #1684 |
| PS-SAFE-API-912 (CS-6 items 1 and 2 on Main DM, Look Into and Hub) | fixed; S2 passed live (presend reuse, job `done`) |
| CS-6 item 5 / PS-U.05 | switch ON; first full pass running; stays in progress until the pass completes and its result is recorded |
| PS-SAFE-API-723 / 724, PS-SEC-API-725, PS-SEC-DB-727 | as 2.2 §6 (S3, S5 and the catalog checks passed) |
| PS-OPS-INFRA-036 | off-site copy verified; **the restore proof is still open** |
| LEGAL-SLIP-1 / PS-LEGAL-API-042 (interim) | live on both hosts |
| PS-FUNC-WEB-064, PS-FUNC-IOS-722 | physical proofs on the phones after their installs |
| PS-SEC-DB-063 | sha-checked, never run |

## 9. Limits and open items (none blocks Backend live)

1. **CI is not read here.** §1.2 cites the receipt and the iMac.
2. **Receipt §13.3 (audit mismatch):** the v2 reader places `backups-interim` first, because v2 has no Overview section. The notice is live and correct, but the R2.2 unit test cannot tell the two positions apart.
3. **Receipt §13.4:** migration 22's comment on trigger order is wrong (the guard fires third). This has no effect on correctness.
4. **Receipt §13.5, for android, unverified:** a room-send POST replay after deletion answers 410 without `operationId`, and `roomOperations.js` reads that field.
5. **036:** the restore proof on another host, with the owner's key (`keyRecoveryTested` unchanged).
6. **The re-check first pass is running.** A match withholds the object at once and runs normal match handling, which can suspend an account.
7. **Receipt "Not done" disclosure (owner):** one commented-out line from the old managed-database configuration was printed into the grant session's transcript. The owner should confirm that the key is revoked (it ties to PS-SEC-REPO-019).
8. **Carried owner items:** the root review of deletion requests 3 and 4, then O-16; O-14.
9. **Phones:** the client is R2.2's (`rora-frontend` = `9b6e919c`). Each phone builds R2.2.1 in place under `phones-available`; the coordinator schedules it.

This proposal claims no owner acceptance. The live facts above are the grant session's (receipt `d2132d35`). This role re-verified source, fixture and build only.

/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/release-proposal-2-2-1.md
/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/release-2-2-1/assembly-checks.txt
/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-application.md
