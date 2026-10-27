# Stage 2 deploy verification: R2 `f02d252d` (turn 44, 27 Oct 2026)

**Task:** `server-verify-deploy`, exec `server-mvr1pg7g-mdjw3`. **Input:** the owner's `backend-live` (#1013) for R2 `f02d252d59dccdc2b92b4cc285495b340b8ee91f` (`combined-source` #1012).

**Method (read-only):**
- HTTP: `/health` and two anonymous GET probes.
- The Railway CLI: the deployment list and deployment logs. No variables, no project token.
- The owner's direct-session receipt `stage2/evidence/release-application-stage2.md`, in docs commit `359d85bd` after R2.

No SQL, no `.env`, no token, no write. Evidence log: `stage2/evidence/s2-r2-turn44-deploy-verify.txt`.

**Verdict: DEPLOY VERIFIED for R2.** Every §7 check of the proposal passes or is owner-run by design. The named release notes in §3 are not failures. **Not `batch-verified`, and the batch is not closed (#135).**

## 1. The proposal's §7 checks

| Check | Pass when (proposal §7) | Reading | Result |
|---|---|---|---|
| `/health` | `deployedSha` = R2; status ok | 18:57:13Z: `status ok`, `deployedSha f02d252d59dccdc2b92b4cc285495b340b8ee91f`, supabase/sessionStore/redis `healthy` | **pass** |
| Workers | the essential workers listed and ok | 18:57Z: the 12 essential workers (incl. `safety_media_holds`, `moderation_media`) and `poller` all `ok`. **19:09:31Z:** 13 ok, plus `drift` ok (second tick clean, 69/69). `account_deletion` reads `failed` (13/15): both failed runs are the pre-existing copy-review gate on the 2 due requests (§3.4), which R hits the same way | **pass**, with §3.4 named (operator gate, not R2) |
| Railway | the live deployment is R2's, built by the guarded method | `b2e87990` SUCCESS, commit `f02d252d…`, created 18:34:07Z; the receipt's guarded deploy log: preconditions, `varsUnchanged`, `unrelatedUnchanged`, 0 automatic triggers, PASS 18:38:56Z | **pass** |
| E1 | start log "Platform heartbeat armed", no "writers are DISABLED" | R2 log: heartbeat armed 1 (18:38:42Z), probe armed 1, writers DISABLED 0. Receipt: `DISABLE_PLATFORM_TELEMETRY_WRITERS` absent (name check only) | **pass** |
| Heartbeat | a `platform_heartbeats` row within 5 minutes of the start | Receipt (owner-run SQL, 18:39:20Z): 1 row with `release=f02d252d…`, tick slot 18:35, writer `b2fb3b52…` | **pass** (owner-run reading) |
| E2 | within an hour, no "earliest-tick read failed" / "latest-observation read failed"; Health `current` (owner read) | Receipt check 1 (T+2): 0 and 0; read path works as `service_role` (SQL and PostgREST). **My log read of R2's whole life to 19:09:27Z (T+31; 657 lines): 0 and 0.** The Health `summary.monitoring.state` read is owner-run (no agent token) | **pass** (log, T+31); Health state **owner-run** |
| Migrations | the five receipts exist with their checks | #1–#5: each gated pre-check all `t`, `sha256sum -c` OK, one transaction (`COMMIT`, exit 0), verify exit 0; D-066 runtime reads PASS (#1 and #5 through PostgREST as the backend's role; #2 and #4 role-switched). One literal `f` under #4 is pre-existing (§3.2) | **pass** |
| Item 14 | `changed` = the plan's `refreshCount`; `stampMismatch` 0; a second plan shows 0 | plan: target 51, refresh 44 (7 current); apply: **changed 44**, verification total 51, withControls 51, **stampMismatch 0**; second plan: **refreshCount 0** (51 current) | **pass** |
| Rollback target | re-read at P0 | `cf09d379` = R `9a2ca7cc` with the post-E1 variables (receipt: `canRollback` true at 18:32:23Z), or a guarded redeploy of `9a2ca7cc`. Never `9df352ba`, `446995f5`, `79b56524`, `4d2327da`, `663f546c`, `5a09f517`. The CLI lists `cf09d379` as REMOVED like every replaced deployment; its JSON has no rollback field | **recorded** |

**New behaviour, read-only probes:**
- **The R2-only route** `GET /verses/1/resources/operations/<uuid>` (C6-S2-RES-OPS) answers **401** from `requireAuth`, while an unrouted path answers Express **404**. R2's router serves the new route, and the probe reached no handler.
- **Other changed behaviour** needs a signed-in caller (no agent token). It is in the phones' read-only smoke (proposal §8).
- **Bindings** (receipt P0): legal at R2 shows 349 bindings, `activationAllowed=false`, 4 inherited issues; the ten SQL files and the proposal pass `sha256sum -c`; R2 `backend-logic` = `71a52870`.

## 2. What is live now

- **API:** R2 (`b2e87990`).
- **Schema:** #1–#5 applied (18:32:57–18:33:57Z) with their checks. The receipt also records the function md5s before and after.
- **Panels:** item 14 refreshed 44 of 51 canonical Verses.
- **E1:** done (the owner's step). Heartbeat and probe are armed, and an R2 heartbeat row exists.
- **W-2:** this receipt is #1's live receipt. `maxFiles = 5` remains a later client step (not in this release).
- **Website:** not touched. **`main`:** not pushed.

## 3. Named release notes (not failures)

1. **E1's dashboard Deploy built `main` `b4642c05`.**
   - **What happened:** the API ran the 8 Oct code from 18:19:11Z to about 18:32:23Z (`663f546c`), until the guarded restore of R (`cf09d379`). The grant wording said to press Deploy; that is corrected for later releases (receipt Disclosure 1).
   - **The read-only log of that window** (279 lines) shows:
     - **Requests:** 133 served: GET 200 ×62, GET 404 ×32 (routes today's clients call that `b4642c05` lacks), OPTIONS ×15, POST 200 ×24. The request lines carry no route, so **what those 24 POSTs wrote is not visible read-only**. That would need an owner-run database read.
     - **Workers:**
       - 6 essential cycles, with nothing removed; `account_deletion` skipped both due requests;
       - 3 observer sweeps;
       - 2 interpretation passes (Verse 215: nothing unusual; Verse 303: 2 statements through 25 Oct). R and R2 recomputed both later with the same results, so they are superseded;
       - 1 age recheck (3 checked, 0 changed).
     - **Heartbeat:** armed, and `b4642c05` heartbeat rows exist at the 18:25 and 18:30 slots (receipt).
     - **Not seen:** no purge, no HALT, no E2 line.
2. **`service_role` already has DELETE/TRUNCATE (`arwdDxtm`) on `verse_moderation_actions` and `verse_moderation_reports`.**
   - It predates #4. #4 changed no grant: both ACLs are byte-identical before and after. #4's function is SECURITY INVOKER and writes as the API did.
   - **This corrects my premise:** the owner-run check in proposal §2 and #4's design notes assumed the history table was append-only for `service_role`. In production it isn't.
   - Revoking would be **an owner decision** (proposed ID **SR-MODHIST-GRANT-01**, owner). Nothing was changed.
3. **Ledger #2's write smoke (`PUT /verses/:id/roles` on a fixture Verse) was not run.** The grant authorizes read-only checks only. #2 is proven on a disposable database (22/22) and was verified live by catalog and runtime identity. **The owner's Health monitoring read stays owner-run.**
4. **Account purges are held at the pre-existing copy-review gate.** This corrects proposal §4.
   - **What the logs show:** `/health` lists 2 due deletion requests. Every R2 sweep reports `due 2, purged 0, skipped 2`.
   - **At 18:43:42Z** the sweep claimed request 3 and stopped in `runCleanupPrerequisites` with **`copy_review_required`**. R (`cf09d379`) stopped request 4 the same way at about 18:33Z. When R's lease expired, R2 claimed request 4 at **19:07:42Z** and stopped at the same gate. Each claim holds a 30-minute lease, so the skips in between are those leases.
   - **`/health` shows `essential.account_deletion` as `failed` after each such run** (19:09Z: 13/15). It will alternate with `ok` every 30 minutes until the reviews exist. This is the gate, not an R2 regression: the code is unchanged since R, and R hit it the same way.
   - **The gate:** an `account_copy_reviews` record by a named reviewer. The code says not to fill it mechanically. It is unchanged since R, and it runs **before** `purge_account_database_v2`, where S2-DEL-02's manifest guard lives.
   - **So:** S2-DEL-02 and #3 are live, but **no purge has reached the database phase yet**. Proposal §4's "after this release, purges due since 19 Oct will run" holds only once the operator completes those copy reviews.
   - **The 22 Oct "109 failed" reading** was attributed to the manifest guard "consistent with, not confirmed". At least today, the failure is this earlier gate.
   - **Not an R2 defect.** It is an operator action: the owner's (proposed ID **SR-PURGE-COPYREVIEW-01**, owner/operator).
5. **The `drift` worker failed on its first R2 tick (18:53:42Z).**
   - **What failed:** the logger's privacy serializer dropped the message (`err={"type":"Error","frames":[]}`).
   - **What it is:** a read-only audit of canonical Verses' frozen `builder_config` against their cutover baseline. Its code (`verseArch/configCore/**`) is byte-identical to R, where it read `ok` on 25 Oct (`cp-live-facts.md`). Each run makes two reads per canonical Verse, and any read error throws.
   - **Effect:** no user-facing behaviour depends on it. It retries every 15 minutes.
   - **Second tick (19:08:42Z): clean,** scanned 69, ok 69, no alert, so the worker reads `ok`. **The first failure was transient** (cause not recorded, since the message was dropped). It is closed as a named one-off.
6. **"Media cleanup retry required"** (CDN invalidation `revoking`, then `CDN purge request accepted`) appears under R2 (10) and under R (5) alike. It is pre-existing and transient; the heartbeat lines return to `complete`.

## 4. Re-check at T+30 (drift's second tick, E2)

One background read at 19:09:31Z (`/health` and R2's deployment log), not a poll:
- `deployedSha` = R2, `status ok`.
- `drift` **ok** (second tick clean, 69/69).
- E2 lines **0/0** over T+31.
- Heartbeat armed 1; writers DISABLED 0; no HALT.
- `account_deletion` `failed` from the copy-review gate (§3.4).

Evidence: §6 of the evidence log.

## 5. Register states proposed

| ID | Proposed |
|---|---|
| B6-2.13, CP-10 | **deploy-verified** for R2. Next: both phones' in-place installs, then STANDBY (#135) |
| Server items shipped in R2 (S2-DEL-02 with #3, SR-CHANNEL-KIND-01, SR-CE9-01, S2-7/9/10/11/13/14/26, the CP-03 guard, RES-OPS with #5, role identity with #2, report decisions with #4) | reviewed → **dependency-live** |
| CP-04/CP-07 declarations on existing Verses (item 14, LG-ALL-SETUP-01) | **dependency-live** (44 refreshed; 0 stamp mismatches) |
| W-2 (#1) | the live receipt exists; enabling stays a later client step |
| E1/E2 (CP-06 Health) | E1 done; E2 clear in the logs; Health "current" **owner-run** |
| SR-MODHIST-GRANT-01, SR-PURGE-COPYREVIEW-01 | **reported**, owner decisions or actions (not R2 defects) |
| Drift tick (§3.5) | transient; the second tick is clean; closed as a named one-off |
| B6-2.14 | the owner's alone |

## 6. Limits

- No authenticated probe was made (no agent token). The Health `current` state and every signed-in behaviour are owner-run, or are in the phones' smoke.
- Heartbeat rows, migration catalog checks and the item-14 counts are the owner session's readings (the receipt), checked here for completeness and consistency. Nothing was re-read from the database.
- What `b4642c05` wrote in its 13 minutes is not visible from the logs.

**Skills used** (Impeccable `08d5b470`, text only):
- *harden* › "Error states": a worker `failed` is reported with its cause class and blast radius, never omitted. The purge gate is named as an operator action, not as "purges run".
- *clarify*: each note says who acts.

`MAIN UI TOUCHED: none` (verification only). `VERSE DIRECTION: none this turn.`
