# Server context file: PLATFORM-SWEEP

Read this first after any fresh session or retry. Then do the start-of-turn check: if the task's work is already committed and pushed, publish the owed handoff and stop.

## 1. RESUME HERE (updated 2 Nov, exec `server-mvyven9v-rcq0o`)

- **Phase:** Phase 3 under manifest **revision 3** (brief Parts 4 and 5 override Parts 1-3; brief at `~/.local/state/rora-relay/briefs/PLATFORM-SWEEP-r3.md`).
- **Live production (never touch):** **R2.2.2 `a69e98682a25c5ad6f5e21218ba994c8e9228e5b`** (API `3cd52db2`, rollback `e5fde932`; worker `8cba9d56` unchanged; web `dpl_BkGhTMSN`; migrations 26 + 27 applied; `prod-pin` = `a69e9868`). Grant receipt `c0ec4b4a` (on `server/platform-sweep-22-r`); deploy-verified #1760 (`release-2-2-2-deploy-verification.md`). Installed in place on both phones: Android #1764 (APK `128471d1…`), iPhone #1763.
- **This handoff:** `server-verify-release` on R2.2.2 = **CHANGES-REQUIRED `release-findings`** (= release 2.2.3). Receipt `release-receipt-2-2-2.md` (evidence `evidence/release-2-2-2-final/`). Both install receipts bind to R and preserve accounts 30/28; the live state matches.
- **2.2.3 work (server first, in this order):**
  1. **PS-FUNC-IOS-732 (P1, server):** the room branch of `authorize_owned_media_v4` (live lines 100-113, md5 `1592aaed…`) joins `verse_chat_channels` on the sender persona's raw `verse_id`. That is NULL for predefined-Verse seats, so every room image in Verses 1-4 is refused to everyone incl. the sender (staged or multipart, any client). Disposable proof `evidence/release-2-2-2-final/room-media-732.pgproof.mjs` 13/13.
     - **Fix:** a guarded live-md5 migration (pre-approved class):
       - bind the channel via the message's room/channel and the room's Verse;
       - check the sender persona with `media_resolve_verse_v1`;
       - keep the viewer rule = the API room read (`channelHubChatAuthority.js` fetchActiveMembership + channel policy + private room + grants);
       - keep the migration 19 owner view.
     - Lock-first rollback.
     - Both-ways proof: the 732 cells flip; strangers, anon, non-members, held and fenced stay refused; custom Verses unchanged.
     - D-066 read.
  2. **PS-FUNC-API-070 (P2, server, new):** Reader resource removal steps never complete: 3 open since the grant, `media_cleanup_failed` every ~30-40 s, 0 on R2.2.1.
     - Log the failing step code.
     - Reproduce with the real `completeResourceMediaRemoval`: a discarded stage; a work file deleted after its work; library removal.
     - Make it complete idempotently and prove both ways.
  3. **PS-FUNC-ADMIN-069 (P3) + extension:**
     - the files-hold label and stage;
     - close the work's admission when 27's rule releases or the work is removed (1 stale `awaiting_review`/`screening_unavailable` admission live, S6's work).
  4. A server fixture cross-check for R222-A1: the feed/profile read returns the author's own held Only-me post.
  5. The receipt residue amendment (docs): 2 stages + 2 resources + 4 state rows (#1760) + the stale admission + the 3 open removal steps.
- **Android owns:**
  - PS-UX-IOS-733 (P2): the room composer's keyboard inset on iOS (the iMac verifies);
  - R222-A1/A2 (P2): #286 author-at-once;
  - 731, R222-A3, R222-A4 and the #1754 P3s.
- **Register:**
  - Server rows updated: 065 verified; 066 verified for staging (display = 732); 068 fixed-unverified (propose close by evidence); 069 open + extension; 070 new, open.
  - Proposed for other owners: Look Into presend (912 item 1) verified on both phones; R221-A2 verified (Android in-app); 728/729 verified live; 730 closed by evidence; PS-U.05 verified (cycle 1: 511 checked, 0 withholds; the next cycle starts ≥ 7 days after cycle 1's start, by design).
  - The store-build gate is NOT met (732 P1).
- **Branches:**
  - The 2.2.2 line: `server/platform-sweep-22` = `85990d77`, `-22-r` = `c0ec4b4a`.
  - Build 2.2.3 server work on `server/platform-sweep-22`, or on a `-23` line if the coordinator says so; never `main`.
  - Reports go on `server/platform-sweep`.
  - `server/platform-sweep-r` holds the 2.1 receipt: don't touch it.
- **Read method this turn:**
  - `railway logs` works only from `/home/iamnaym0ri/projects/rora/backend-logic` (the linked dir).
  - The audit role goes through `evidence/catalog/ro-client.mjs` with `RORA_SWEEP_REQUIRE_AUDIT_ROLE=1`: counts only, and text columns only if listed in `sweep_audit.countable_columns`.
- **Open (not this turn):** PS-SEC-API-067 (P3), PS-MON-API-061 (P3, route-less logs).

## 1h. Earlier RESUME entries (superseded by §1 above)


- **Phase:** Phase 3 under manifest **revision 3** (batch brief Parts 4 and 5: the owner's triage decisions of 29 Oct and the child-safety addendum of 30 Oct override Parts 1-3; brief at `~/.local/state/rora-relay/briefs/PLATFORM-SWEEP-r3.md`). Phase 1 is closed: the cross-check passes are #1124, #1138 and #1142.
- **Current task (this handoff):** `server-verify-deploy` (exec `server-mvyt44e9-262jl`, 2 Nov), inputs release-source #1757 (R2.2.2 `a69e9868`) + the owner's backend-live #1758 + grant receipt `c0ec4b4a` (`-22-r`, docs only): **DEPLOY-VERIFIED, bound to `a69e9868`.**
  - **Live (read-only):** `/health` `a69e9868` 19/19, knownContent `ready`, holds 0/0. API only `3cd52db2` (SUCCESS); `d4c9b717` SKIPPED = the owner's `prod-pin` move. Worker only `8cba9d56` (unchanged). `prod-pin` = `a69e9868`; `main` = `b4642c05`.
  - **Web:** `dpl_BkGhTMSN…` on all three hosts. The six legal pages are byte-equal to my R2.2.2 build (bundle name normalised); the `/privacy` notice hashes are unchanged.
  - **Catalog (audit role):** **576/576** (22-25 476 unchanged; 26 50/50; 27 50/50). D-066 = the receipt's service_role reads + the 2.2.2 API's own writes (3 consumption rows).
  - **Other live state:** re-check ON with cycle 1 complete (511 checked, withholds 0); off-site run success 04:18Z (`offhost.state` carried from the receipt); Apple true; G-0 403/200; version null; signup available; legal current unchanged, v2 effective 2026-12-02, `activationAllowed=false`.
  - **Rollback chain present:** 27 rb → API `e5fde932` (→ `f2b5aab7` → `98264d5f`, all with images) → web `dpl_3NQNSjGc` (Ready) → 26 rb.
  - **Audit mismatch (docs):** the receipt's residue list omits 2 Reader storage stages, 2 Reader resource rows (discarded/deleted) and 4 subjectless state rows. All are inert account-50 bookkeeping; nothing visible remains.
  - **NEW P3 PS-FUNC-ADMIN-069:** the `awaiting_attached_file` hold is projected as stage `human`, so the portal queues it as "Awaiting human review — a person decides" while 27's rule releases it with no person. Authors are unaffected (#286 holds in every 2.2.2 client); safety is unaffected (the guard refuses a premature Clear). Fix proposed for the next round.
  - **Records:** `release-2-2-2-deploy-verification.md`, `evidence/release-2-2-2-verify/`.
  - **NEXT:** both phones build R2.2.2 in place (`phones-available`): the Look Into presend live proof (#290), a staged post shown as posted, R221-A2; then `server-verify-release` bound to `a69e9868`.
- **Previous:** `server-assemble` (exec `server-mvynne3i-829vz`, 2 Nov), input iMac #1750 + coordinator approval: **RELEASE-SOURCE 2.2.2 = `a69e98682a25c5ad6f5e21218ba994c8e9228e5b`** on `server/platform-sweep-22-r`.
  - **What it is:** R2.2.2 = product `67452fb5` = `commit-tree(65c5bb7a^{tree}, -p 85990d77 -p 65c5bb7a)`, plus one docs commit.
  - **Inputs:** server `85990d77` (iMac #1711 #1731 #1738 #1750); client `65c5bb7a` (client-contract #1754; parity #1744 + #1755); iOS `35b27392` unchanged; live R2.2.1 `e298456f`.
  - **Trees:** equal to their inputs. Lockfiles unchanged. Worker, infra, portal and iOS = R2.2.1.
  - **Deploy units:** migrations 26 (`5a23d17e…`/rb `688677d8…`) then 27 (`73112ee4…`/rb `ebfd23ae…`) before the API; API (`rel.mjs deploy R2.2.2 e5fde932… e298456f…`); web (w1-deploy retargeted, right after the API). No worker, portal or variable change.
  - **Checks (all on an archive of `67452fb5`):** legal PASS 352, `activationAllowed=false`, 4 inherited; client build 9813/9813 (2988 modules, 0 private-plane findings); lint 0 errors; whole vitest 3902/3902; ciGate 11/11; 17/17 pgproofs (317 checks); worker proofs 6/6; syntax, protected-data and Admin Control Plane suites green; secret scan 0 on 368 changed files. **GitHub CI not read here:** `rel.mjs ci R2.2.2` at P0 is the gate (10 jobs, no exception).
  - **Owner decision D.1:** a private Reader test Verse for account 50 for the live Reader smoke S5/S6. Recommendation (a): create it.
  - **Rollback order:** 27 rollback → API `e5fde932` → web `dpl_3NQNSjGc…` → 26 rollback. An API rollback after the phones install 2.2.2 is an owner decision: their stage-on-attach routes would be gone.
  - **Records:** `release-proposal-2-2-2.md`, `release-2-2-2/assembly-checks.txt`, `release-2-2-2/pgproofs-assembly.txt` (on the -22-r line). The old "no migration" prose in `release-2-2-2-source.md` is consolidated.
  - **NEXT:** the owner's grant for the server's direct session (P0 … smoke S1-S11) → backend-live → `server-verify-deploy` (read-only, bound to `a69e9868`) → `prod-pin` → R2.2.2 → both phones install in place (Look Into presend live proof, a staged post with no review notice, R221-A2) → `server-verify-release`.
- **Previous:** `server-review-client` (exec `server-mvyntrxx-jfc3u`, 2 Nov), input android #1751, the 2.2.2 client-source `65c5bb7a531aeea579dd32947528dc7ada789c1c` (delta from `7dfa382b`, which merges server `85990d77`): **REVIEW-PASS (client-contract)**. PS-FUNC-WEB-068 is closed on source and fixtures, proposed fixed-unverified.
  - **The fix:** a status-first reconciliation of every frozen Verse post slot. published → recovered, 0 creates; stored → the same items only, one explicit Create; a raced 409/503 → back to the status read; absent/410 → new operation; mixed, unknown or 503 → fence plus Check again. Frozen rows are non-evictable `action` rows.
  - **Server truth checked:** finalize + migration 26 publish atomically with the insert, and the sweeper never cleans a published stage.
  - **Independent probe:** android's REAL hook with stubbed React and axios (`evidence/r22-client-65c5bb7a/`), C0-C11 pass. Negative controls: old head C0 fails; M1 (published short-circuit removed) C1 fails; M2 (mixed as expired) C7 fails.
  - **Other checks:** android tests 46/46; server paths = `85990d77`; integrity PASS 352; `activationAllowed=false`. Showcase copy P3 fixed.
  - **Open P3s (not blocking):** mount-time generic copy; no exit from a persistent unknown; the draft kept after recovery; the `VersePostNotice` dead branch. Report `client-review-65c5bb7a.md`.
  - **NEXT:** iMac client parity on `65c5bb7a` (carrying #1744), then the 2.2.2 assembly on the coordinator's approval:
    - server line `85990d77` + this client;
    - migrations 26 (`5a23d17e…`/rb `688677d8…`) and 27 (`73112ee4…`/rb `ebfd23ae…`) before the API; 27's rollback BEFORE any API rollback; rollback API `e5fde932`;
    - every CI job green on the combined head;
    - the phones prove Look Into presend live.
- **Previous:** `server-contract-request` (exec `server-mvynabnw-o2nk1`, 2 Nov), input android #1745 (`b5fa62d1`, the 068 fix): **release 2.2.2 server-source = `85990d77da000e29e3323805effcc92604307da8`** (#1747) on `server/platform-sweep-22` AND `-22-r` (ff from `700de4fb`).
  - **Bindings only:** `composerStages.js` `9692dd8c` → `92d7955b`, `useComposerStages.js` `53a04334` → `cc16f8cd` (= blobs at `b5fa62d1`); 18/20 other entries already equal; 352; `activationAllowed=false`.
  - **Checks:** combined integrity PASS 352, freeze 9813/9813, `legalArtifactGuard` 2/2. Record: `release-2-2-2-source.md` §13 (on the -22 line).
  - **iMac REVIEW-PASS #1750.** That commit also refreshed a stale copy of this file on the -22 line; THIS file (on `server/platform-sweep`) is the authoritative one.
- **Earlier:** `server-review-client` (exec `server-mvym3iyg-i860x`, 1 Nov), input android #1739 = final cumulative 2.2.2 client-source `7dfa382b983809ab185d643ccb4bc4066b3ffba0` (delta from `9b6e919c`): **CHANGES-REQUIRED (client-contract)**, one P2: **PS-FUNC-WEB-068** - `useComposerStages.post` freezes the Verse post stage row before Create and releases it only on 422 content_refused; `composerStages.ensure` then refuses every later media post in that Verse composer (shared scopes `aesthetic:1:<v>:new`, postCuration draftKey, `atlas:1:<v>:new`, `discovery:1:<v>:new`) with 'Publication is not confirmed' and never reads the slot status; only the 7-day draft TTL frees it (also after a definite 429/400/403). Fix (android): status-first reconciliation of the frozen slots (published -> clear + confirm, send nothing; stored -> unfreeze, same stagedMedia; raced 409/503 on a frozen op -> back to status, never a new slot; absent/410 -> unfreeze; mixed/503 -> keep fence + Check again). No server change. Everything else PASS: #286, 066 (Main, rooms Idempotency-Key = operationId, Reader .2), Look Into carried, R221-A2, server paths = `700de4fb`, 352/352 bindings, `activationAllowed=false`, delta tests 158/158. P3: Showcase draft-recovery 'awaiting review' copy; dead 'under review' branch in VersePostNotice. Report `client-review-7dfa382b.md`; evidence `evidence/r22-client-7dfa382b/`. NEXT: android's fix delta -> my delta re-review (068 only, accepted facets carry) -> iMac client parity -> 2.2.2 assembly on approval (migrations 26 + 27 before the API; 27's rollback BEFORE any API rollback; rollback API e5fde932).
- **Previous:** `server-contract-request` (exec `server-mvylkymk-6md3d`, 2 Nov), input android #1733 (reissue of #1727 after the interrupted fold turn, which applied the change locally and pushed nothing): **release 2.2.2 server-source = `700de4fbc9f708463312800ded2b92878ac5b102`** on `server/platform-sweep-22` AND `-22-r` (ff from `6923ae85`, iMac **REVIEW-PASS #1731**). Delta vs `6923ae85`: ONE binding (`readerWorkFileStage.js` `13fbec63…` -> `66f2bbae…` = blob at android `145ef353`) + report §12 (`c7e7f032` the fold, `700de4fb` a §12 wording fix). 19/19 request entries = blobs = ours; 352 bindings; `activationAllowed=false`. Combined (android `145ef353` client) integrity PASS 352, 4 inherited, freeze 9813/9813; `legalArtifactGuard` node:test 2/2; server-only = `verseNav.jsx` + 3 android staging modules missing (#283 pattern). NOTE: at turn start `git fetch` failed (publickey; `rora-agent.sock` refused) but the push later succeeded: always retry before declaring blocked. NEXT: android incorporates `700de4fb` once and publishes ONE final cumulative client-source; the iMac's review of `6923ae85..700de4fb` (bindings only); then the 2.2.2 assembly on approval.
- **Earlier:** `server-address-review` (exec `server-mvykkckt-tzeka`, 2 Nov), input iMac #1725 CHANGES-REQUIRED on `3a0ffaad` (carries #1723 on `e9bbc8a4`; binding fold and 730 accepted): **release 2.2.2 server-source = `6923ae857630da4f0073e7715f15b0be84d41b07`** on `server/platform-sweep-22` AND `-22-r` (ff from `3a0ffaad`). Report `release-2-2-2-source.md` §11; evidence `evidence/r22-reader-stage-729-guard/`.
  - **729 rest:** migration 27 adds `reader_work_file_release_guard` (BEFORE UPDATE on `moderation_subject_state`; `reader_work_file_release_guard_v1` + `reader_work_file_waiting_v1`): any write making a post readable (visible, not pending_review) while a claimed+referenced file hasn't cleared (latest admission released or row clean) -> RMS01 `reader_work_file_release_required`. Covers reviewed Clear/Restore/Overturn (`decide_reviewed_post_v1`), portal, worker, appeals. `reviewedPostService.js` maps it to 409 (not bound). Rollback KEEPS the guard; re-apply recreates it. Migration 27 sha256 `73112ee4…`, rollback `ebfd23ae…`; locks now include `moderation_subject_state`. Contract `.2` unchanged version (moderation paragraph + digests; no client change).
  - **Proof:** pgproof 32/32 (real `decide_reviewed_post_v1` + `post_review_version_v1` = live; iMac's fixture); 6/32 fail on `3a0ffaad`'s migration; 2 guard mutations caught; `readerWorkFileStage` 26/26; whole vitest 3902/3902; ciGate 11/11; bindings unchanged (352).
  - **NEXT:** the iMac's delta review of `3a0ffaad..6923ae85` (only the guard); android incorporates ONCE (no client change from this source) and publishes ONE final cumulative client-source; then 2.2.2 assembly on approval (migrations 26 + 27 before the API; 27's rollback BEFORE any API rollback; grant catalog check includes the guard).
- **Previous:** `server-contract-request` (exec `server-mvyjdqtc-7ux4h`, 2 Nov), input android #1717 (checkpoint `02be939b`, cumulative binding request sha256 `c3e1f7c4…`): **release 2.2.2 server-source = `3a0ffaad2f5df0b82ad53ea7aca84083d0c91b9d`** on `server/platform-sweep-22` AND `-22-r` (ff from `e9bbc8a4`, the 729/730 corrections; the iMac started reviewing, #1719). Report `release-2-2-2-source.md` §10. Bindings only: 17/18 entries = `02be939b` blobs; `composerStages.js` -> `9692dd8c…`; NEW `rora-frontend/src/blocks/features/reader/readerWorkFileStage.js` `13fbec63…`; **352 bindings**, `activationAllowed=false`. Combined (android `02be939b` client) integrity PASS 352, 4 inherited, freeze 9813/9813; server-only: `verseNav.jsx` + `source_missing` for android's 3 staging modules (#283 pattern). Whole vitest 3900/3900. NEXT: the iMac reviews `79172fd4..3a0ffaad` once (729/730 + this fold); android incorporates `3a0ffaad` (contract `reader-work-file-stage .2`; its `02be939b` was built on `79172fd4`) and publishes ONE final cumulative client-source; then 2.2.2 assembly on approval (migrations 26 + 27 before the API; 27's rollback BEFORE any API rollback).
- **Previous:** `server-address-review` (exec `server-mvyj31y0-2im91`, 2 Nov), input iMac #1715 CHANGES-REQUIRED on `79172fd4` (R1 PS-FUNC-API-729 P1, R2 PS-FUNC-DB-730 P2; #1711 PASSED `5872dd53`): **release 2.2.2 server-source = `e9bbc8a4b23324b2e99797e73ae0e9a48dee99f0`** on `server/platform-sweep-22` AND `-22-r` (ff from `79172fd4`). Report `release-2-2-2-source.md` §9; evidence `evidence/r22-reader-stage-729-730/`; contract `reader-work-file-stage-2026-11-01.2`.
  - **729:** a still-checking claimed file -> the create writes a files hold `{hold, holdReason: awaiting_attached_file, reasonCodes: [], awaitingResources}` in the insert (author sees posted, #286; others nothing; enforced in observe mode; the gate's own hold stays + names the files; post media + pending = 409 `READER_WORK_FILE_PENDING`). Migration 27 .2: `reader_work_file_parent_v1` (release when every claimed+referenced file is clean/released and the hold is exactly the files hold: no reason codes, no person, no `editHeldAt`; remove on refused/failed/cancelled/gone: removed/actioned `attached_file_refused` + system event), via `reader_work_file_settle_v1` (never fails its caller; WARNING, stays held), run by the post trigger (renamed `rora_posts_reader_work_files`, fires after `rora_posts_publication_hold`) and the new `reader_work_file_verdict` trigger on `media_admissions` (stage row `FOR UPDATE` first: races serialised).
  - **730:** rollback (sha256 `03a2b7bb…`) runs BEFORE the API rollback: closes staging (`reader_work_file_stage_closed` BEFORE INSERT OR UPDATE OF verse_id), fences never-published stages (verse_id negated + `stageFence`; nothing else changes, nothing queued; hidden accounts skipped), settles held works, drops the rules. Re-applying 27 (sha256 `7b6b1b19…`) restores. Order for the grant/proposal: 27 rollback, API `e5fde932`, 26 rollback.
  - **Proof:** pgproof 28/28 (in CI; 14 fail on `79172fd4`'s migration; 3 SQL mutations caught); `publicationGateEdits` 79/79 (4 fail on `79172fd4`); `readerWorkFileParentRead` 4/4 (real read filter: held -> nobody else; released -> full; removed -> notice/stripped); the iMac probe EXACT now `hold: true` (its empty state map still reads full), ADAPTED +1 line -> 0 rows; whole vitest 3900/3900 (CI env); ciGate 11/11; Phase 6; freeze combined 9813/9813; legal combined PASS 351 (bindings `verseService.js`, `verseResourceService.js`); secret scan 0. Read-only catalog reads (audit role) recorded in the evidence.
  - **NEXT:** the iMac's delta review of `79172fd4..e9bbc8a4` (729/730 only); android incorporates ONCE (`reader-work-file-stage .2`, no new field) and publishes ONE cumulative client-source; 2.2.2 assembly on approval.
- **Previous:** `server-contract-request` (exec `server-mvyh2y03-3pxog`, 1 Nov), input android #1709 (`57bb2008`, R222-READER-RESOURCE-STAGE + its cumulative binding request) + coordinator part-3 approval: **release 2.2.2 server-source part 3 = `79172fd4c37003c61d6a5a75ef8f09c28481602f`** on `server/platform-sweep-22` AND `-22-r` (ff from `5872dd53`, which the iMac was reviewing, #1708). Report `release-2-2-2-source.md` §8; evidence `evidence/r22-reader-stage/`; contract `contracts/reader-work-file-stage-contract.json` (`reader-work-file-stage-2026-11-01.1`); `composer-stage-2026-11-01.2` UNCHANGED (android pins the string; doc pointer `readerWorkFile` only).
  - **Fold #1709:** 17/17 existing entries = `57bb2008` = our bindings; added `rora-frontend/src/platform/composerStages.js` `9d453f5f…` and `useComposerStages.js` `53a04334…` (351 bindings); refreshed `verseService.js`, `verseResourceService.js` `6925b772…`, `verseResourceModel.js` `4ff18a33…`; `activationAllowed=false`. Server-only head: legal fails on exactly `verseNav.jsx` + the two new modules (`source_missing`) — #283 pattern; combined (android `57bb2008` client) PASS 351 + 4 inherited; freeze combined 9813/9813, server-only 9812/9813.
  - **R222 stage:** managed Resource Core authority `reader.work_file` (private storage, `owner_only`, listed nowhere, 404 on every generic route, unattachable, reserved key `stage`); routes `POST/GET/DELETE /verses/:id/reader/work-files/:operationId` (Reader owner authority before multer); states absent|in_flight|expired|staged(review)|consumed(workId)|discarded; replay / re-queue from stored bytes / shared-bytes race; 7-day stages + owner sweep. Publish: `file.resourceId` in `reader.resourceIds`, server-owned `reader.stageClaims`; create accepts a still-checking stage (#286; gated as pending), edit requires clean (409 `READER_WORK_FILE_PENDING`; `mutate_reader_work_v1` unchanged, live body = repo).
  - **Migration 27** `PLATFORM_SWEEP_2026-11-01_27_reader_work_file_stages.sql` sha256 `451e4913…` / rollback `799e0495…` (SENSITIVE, pre-approved #289; before the API; inert for R2.2.1): `reader_work_file_stage_consume_v1` (definer, no API EXECUTE) + trigger `reader_work_file_stage_consume` (AFTER INSERT OR UPDATE OF metadata on `rora_posts`): one work consumes a stage atomically, promotes it to a library row (visibility mapped from the work), refuses unclaimed stage references. No table. Rollback lock-first, after the API rollback: retires never-published stages (soft delete, removal queued; the one non-preserving effect, counted first; backup 036), drops the rule.
  - **Proof:** pgproof 15/15 (in CI; negative control first); `readerWorkFileStage` 24/24; `publicationGateEdits` 76/76 (+8; 6/8 fail on `5872dd53`, 2 unchanged-path controls); mutations caught (5 service, 2 SQL); whole vitest **3893/3893** with CI env (`backend-logic/.env` is gone from rora-Server: run vitest with `SUPABASE_URL=http://127.0.0.1:9 SUPABASE_SERVICE_ROLE_KEY=ci-fixture-key`); ciGate 11/11; syntax ok; Phase 6 39/39 + 51/51 + parity 7/7; operations 18/18; secret scan 0. Carried (identical on `5872dd53`): 10 older node contracts outside CI. Read-only live catalog read (audit role) before writing 27 (`evidence/r22-reader-stage/catalog-read.md`).
  - **Open (UNRESOLVED in the handoff):** edit with a still-checking file waits (changing `mutate_reader_work_v1` would make it post at once; not done); text-class files wait for a person as today (create now posts at once); never-staging-again owners keep expired private stages (a scheduled sweep later); CI on `79172fd4` not readable here.
  - **NEXT:** the iMac's verdict on `5872dd53` (in progress) then its delta review of `5872dd53..79172fd4` (part 3 only); android incorporates ONCE (Reader stage + the 2 bound modules) and publishes ONE cumulative client-source; 2.2.2 assembly on approval (migrations 26 and 27 before the API; API + web + phones; rollback API `e5fde932`, then 27's rollback, then 26's).
- **Previous:** `server-address-review` (exec `server-mvygjk9s-kw8jt`, 1 Nov), input iMac #1705 CHANGES-REQUIRED on `069bd899` (one P2, R1 / PS-FUNC-API-728): **release 2.2.2 server-source = `5872dd539a7e529360b630b3987059211ef3dfc1`** on `server/platform-sweep-22` AND `-22-r` (ff from `069bd899`). Report `release-2-2-2-source.md` §7; evidence `evidence/r22-728/`.
  - **R1 fixed in the database, atomic with the insert:** migration 26 `PLATFORM_SWEEP_2026-11-01_26_composer_stage_consumers.sql` sha256 `5a23d17e…` / rollback `688677d8…` (SENSITIVE, pre-approved #289; before the API; inert for R2.2.1): table `composer_stage_consumers` (stage PK, cascade, RLS, no API privilege), `composer_stage_single_parent_v1` (definer, no API EXECUTE), AFTER INSERT OR UPDATE triggers on `rora_posts` + `verse_chat_messages`; only composer intents; shared finalizer untouched.
  - **API:** `composerStageConsumedError` -> 409 `media_upload_key_conflict` (reason `media_upload_already_used`); each consumer reads its own receipt first (same-key race replays: Reader recover, room replay, Main 201; unreadable receipt -> existing uncertain answer). Contract `composer-stage-2026-11-01.2`. CI: `composerStageConsumers.pgproof.mjs` added to the security proofs.
  - **Proof:** pgproof 14/14 (negative control reproduces R1 before 26); iMac probe ADAPTED (6 lines) on PG 18.4 stops at its defect line; vitest composerStagedMedia 42/42, composerStageRoomSend 11/11, publicationGateEdits 68/68; the 7 new tests fail on `069bd899`; whole vitest 3861/3861; ciGate 11/11; syntax ok; Phase 6 ok; prescreen + room pgproofs pass; freeze combined 9813/9813; legal combined PASS 349 (bindings verseService `17f47d43…`, mainContentService `cadfde0c…`); secret scan 0.
  - **NEXT:** the iMac's delta review of `069bd899..5872dd53` (only R1 + touched surfaces; accepted facets carry); android's ONE client-source (#286 rendering, 066 composers incl. the 409 restage rule, R221-A2, Look Into proof); 2.2.2 assembly on approval (migration 26 before the API; API + web + phones; no variable/worker change; rollback API `e5fde932` then 26's rollback).
- **Previous:** `server-contract-request` (exec `server-mvyf8d2m-1r32t`, 1 Nov), input android #1700 (`75d567ee`) + coordinator part-2 approval + owner #286-#290: **release 2.2.2 server-source part 2 = `069bd8995123d3222a6ed0e84b91f75031d4a4d7`** on `server/platform-sweep-22` AND `-22-r` (ff from `4ab7a75d`). Report `release-2-2-2-source.md` §6 (on the -22 line).
  - **Fold #1700:** freeze `POST_CREATED` bodyHash -> `db683bd781e7c9ad`; binding `verseNav.jsx` -> `95a9ed3e…`. Combined tree (android `75d567ee` client) freeze 9813/9813 + integrity PASS; the SERVER-ONLY head fails exactly these two in Legal Artifact Integrity and Frontend Lint And Build (#283 pattern; coordinator to confirm the exception).
  - **#286:** `cs6-send-2026-11-01.5` every hold renders as posted (only refusal/removal = notice); profile posts list returns the author's held post content (`profileMainPostsService.js`).
  - **066 (`composer-stage-2026-11-01.1`, no migration):** kinds verse_post (`verse/<vt>/posts/<u>`, 8 MiB, slots 0..5), main_post (`shell/posts/<u>`), verse_room (`verse/<vt>/chat/staged-v1/<u>`, 12 MiB, slot 0). Stage routes `/verses/aesthetic/posts/uploads/:op/:slot[/status]`, `/verses/chat/uploads/:op/:slot[/status]`, `/rora/main/content/uploads/:op/:slot[/status]`; authority before multer (`composerStageAuthority.js`). Upload step = `uploadToBucket` (+ server-only `intendedUse`), then prescreen surface `message_stage`. Consumers: `createAestheticPost` (`meta.stagedMedia`), Main `createContent` (`stagedMedia`, schema transform re-emits it), `sendChatMessage` (`stagedMedia`, schema field; after authority + keyed receipt). `cs6-presend-2026-11-01.3`. Look Into (#290) confirmed wired, no change.
  - **Bindings:** mainController `35d2b8a0…`, mainContentService `7822504c…`, mediaUpload `f32f4fde…`, verseController `f80bac0c…`, verseService `5097eb12…` + verseNav fold; 349; `activationAllowed=false`.
  - **Tests:** composerStagedMedia 39/39, composerStageRoomSend 8/8, publicationGateEdits 67/67, profileMainPostsReviewStage 6/6, cs6 contracts 13/13; negative control on `4ab7a75d` fails the new behaviour; whole vitest 3854/3854 (268); ciGate 11/11; Phase 6 ok; syntax ok; mediaPrescreen + verseChatOperations pgproofs pass; secret scan 0. `profileMainPosts.pgproof` updated, not run.
  - **NEXT:** the iMac's delta review of `e298456f..069bd899` (non-docs); android ONE client-source (065/#286 rendering, 066 composers, R221-A2, Look Into phone proof); then 2.2.2 assembly on the coordinator's approval (API only + web + phones; no migration/variable/worker; rollback API `e5fde932`).
- **Previous:** `server-fix-release` (exec `server-mvyep9nu-qq5o3`, 1 Nov), input release-findings #1696 on R2.2.1: **release 2.2.2 server-source = `4ab7a75dc52dcb7b21a2299a2f25dceb9230115b`** on `server/platform-sweep-22` AND `-22-r` (both fast-forwarded: -22 from `4f170af9`, -22-r from `93ff98f6`). Base = `93ff98f6` = R2.2.1 `e298456f` + 2 docs commits (non-docs paths equal `e298456f`). Report `release-2-2-2-source.md` (on the -22 line).
  - **PS-FUNC-API-065 server half:** `publicationReview.js` `publicationReviewFromState` (owner view) + `publicationReviewForHeldBlock` (the trigger-materialised state; create == later reads; computed from the block). `createAestheticPost`, `createShowcaseWork` and the profile posts list (author only) answer `review {status, reason, stage, admission}`; additive; holds unchanged. `getPostPublicationReview` now uses the owner view (restricted codes never named to the author). Contract `cs6-send-2026-11-01.4` `posts.authorFeedback` (+ examples, forAndroid line).
  - **Bindings:** `verseService.js` `5fbcda21…`, `showcaseRuntimeService.js` `d57e37f7…` (exactly these two; 349; `activationAllowed=false`).
  - **Tests:** publicationGateEdits 62/62 (+9, incl. a switchable fixed gate verdict `mocks.gateOverride`), profileMainPostsReviewStage 4/4 (new), cs6SendContract 4/4; negative control on `e298456f`: 11/13 new fail (2 unchanged-behaviour controls pass); whole vitest 3800/3800 (266 files); ciGate 11/11; CP freeze 9813/9813; legal 349/349 + 4 inherited; secret scan 0. `profileMainPosts.pgproof` assertion updated, NOT run (needs the proof-template stack). CI on the head: not readable here.
  - **New P3 PS-SEC-API-067** (open): create responses echo `post.metadata.moderationGate` to the author (no restricted code today); post-launch owner-safe projection.
  - **NEXT:** the iMac's delta review of `e298456f..4ab7a75d` (non-docs: 4 sources, 4 tests, 1 contract, 2 bindings); android's client half (keep stage/admission; automated = normal post) + R221-A2 as ONE client-source; then the 2.2.2 assembly on the coordinator's approval (API deploy by guarded SHA; web + both phones rebuild; no migration/variable/worker; rollback API `e5fde932`).
- **Previous:** `server-verify-release` (exec `server-mvydj8wk-b8x4m`, 1 Nov 22:00-22:10Z), inputs iPhone #1692 (docs `e6cd9e2d`) + Android #1693 (docs `da7e5d6d`): **RELEASE-VERIFIED, bound to R2.2.1 `e298456f`.** Receipt `release-receipt-2-2-1.md`; evidence `evidence/release-2-2-1-final/`; register `findings.json` (036 fixed-unverified, 063 verified, 064 fixed-unverified, NEW 065 P2 open, NEW 066 P2 deferred).
  - **Bindings:** Android APK `9a646683…` (installed = built, release `e298456f`, cert `2883ac87`); iPhone ZIP `13c01515…` reused (client tree = `9b6e919c`, native `35b27392`), one in-place install. Accounts 30 and 28 preserved.
  - **Live:** `/health` `e298456f` 19/19; knownContent ready, holds 0/0; re-check ON 233/513 checked, withholds 0, events 0; held texts 0; takedown 0; admissions 44 released; deletion requests 2 purging (3/4); content reports 1 open (O-14); apple true; off-site run live (`rora-recovery.service` success 18:49-18:50Z, timer next 2 Nov 04:17:41Z; unprivileged `systemctl show` over the tailnet as `ubuntu`; status.json is root-only, not read).
  - **Phone uploads reconciled, no orphan:** 3 stages published, 3 visible/clean, jobs done 3 + skipped 1, 3 screening results (DM prescreen reused), cleanup 3/3, outbox 1/1, 0 privileged/Verse moderation actions. The 2 platform `stored` stages = R2.1 smoke post 3493's F2 part stages (cleaner, 24 h).
  - **R221-A1 classified:** posts 3494/3495 were automatic gate holds released by the machine check (no person). The notice shows because `createAestheticPost` (`verseService.js:14392`; also Showcase `showcaseRuntimeService.js:1335`, `profileMainPostsService.js:79`) answers `review` without `stage`/`admission` -> **PS-FUNC-API-065 (P2)**: server adds `stage: holdStageOf(gateBlock)` + admission view; android keeps them and renders automated holds as normal posts. Pre-existing since release 2. R221-A2 (stale focus after delete) = android P3.
  - **722:** one GET aborted by the client at 10,029 ms (21:44:57.9Z, req 865), the only request over 5 s in 21:40-21:52Z; route not logged (061); fits the iPhone Post Focus timeout; not recurring.
  - **Register proposals:** 912 fixed-unverified (presend Main DM + Hub verified live; item 2 Main DM verified, posts not met = 065; Look Into not live); room retry/725, 726, 723, 727, LEGAL-SLIP-1 verified; 724 and 064 fixed-unverified (negative paths fixture-only; propose close by evidence); 721 and 063 closed by evidence; 722 open facet; 036 restore proof missing; PS-U.05 in progress.
  - **NEXT:** the coordinator schedules 065 (+ android half) and the store builds (this verdict is their gate). Owner items: deletion requests 3/4 root review then O-16; 036 restore proof; 703 Apple e2e (O-16); O-17 testers; O-18 reviewer account; store forms at registration (G-2 12 countries); O-14; revoke the disabled managed-DB key (019); CS-4 NCMEC.
- **Previous:** `server-verify-deploy` (exec `server-mvyc3lc0-idnoe`, 1 Nov 21:21-21:45Z), inputs release-source #1686 (R2.2.1 `e298456f`) + owner backend-live #1687: **DEPLOY-VERIFIED, bound to `e298456f`.** Report `release-2-2-1-deploy-verification.md`; evidence `evidence/release-2-2-1-verify/` (on `server/platform-sweep`).
  - **Live, read-only:** `/health` deployedSha `e298456f`, 19/19 workers ok, knownContent `ready`; API only SUCCESS `e5fde932` (f8361b53 SKIPPED = prod-pin move); worker only active `8cba9d56` (SLEEPING); `prod-pin` = `e298456f`, `main` = `b4642c05`; web `dpl_3NQNSjGc…` on all three hosts (`vercel inspect`), `/privacy` paragraph hashes = catalog (`backups-interim` `4d97ea25…`, `safety-checks-interim`, `release-2-interim`); providers apple true; version floor null; signup available; G-0 direct 403 / Cloudflare 200; legal current unchanged, v2 effective 2026-12-02, `activationAllowed=false`; API logs 1,488 lines all INFO; worker logs clean.
  - **Catalog (audit role, ONE READ ONLY tx, PG 17.6):** migrations 22-25 **476/476** (`catalog-verify.mjs`, expected objects parsed from the R2.2.1 files). Counts: room receipts 1, tombstones 0, prescreen jobs 2, Hub tombstones 4 (= smoke residue); withholds 0, events 0; re-check mode_log 1 (the `on`), cycle 1 started not completed, **164/513** items checked since 20:05:47Z (24 in the last 15 min). D-066 = receipt's service_role reads + live backend use (`essential.media_recheck` 41/41).
  - **Not re-read (limits, not mismatches):** the off-site copy (data host / R2 only; carried from receipt §6; coordinator: owner-run read or allowance); the withhold envelope and mode value (service_role only). Observations: inventory 513 vs the receipt's 517 (deleted media excluded by design, unverified row-wise); `essential.account_deletion` 39/41 = the known copy-review wait.
  - **NEXT:** both phones build R2.2.1 in place (`phones-available`; client = `9b6e919c`; 064 + 722 physical proofs + benign upload), then `server-verify-release` bound to `e298456f` (installs bound to R2.2.1, preservation, ledger, register states; PS-U.05 progress; no fix work).
- **Previous:** `server-assemble` (exec `server-mvybr5zc-x14td`, 1 Nov): **RELEASE-SOURCE 2.2.1 = EXACTLY `e298456f4e6fdee3d46066e6f6bc922e0e666d42`** (coordinator approval: no new product commit, no re-merge). R2.2.1 is ALREADY LIVE from the owner's 2.2 grant session (receipt `d2132d35`, docs only): API `e5fde932-bf87-413e-b88e-4d4589892014`, worker `8cba9d56-433e-4431-b69b-ceab29cd781c`, web `dpl_3NQNSjGc6T4wBfoS8GbD7g2G4h3g` (R2.2; rora-frontend unchanged in 2.2.1), migrations 22-25 applied, `prod-pin` = `e298456f`, re-check switch ON since 20:05:47Z (decision (a); first full pass = PS-U.05 running), off-site copy `copied` (restore proof NOT done).
  - **R2.2.1** = R2.2 `1a3d4bd4` + `302903ad` (Hub receipt lookup persona from the read authority's membership; smoke S4) + `e298456f` (prescreen counts only required capabilities; worker binding `bbe3ca5a…`; smoke S2). iMac **REVIEW-PASS #1684** on `e298456f` (delta `1a3d4bd4..e298456f`).
  - **Docs commit `93ff98f6`** on `server/platform-sweep-22-r` (after `d2132d35`): `release-proposal-2-2-1.md` (= the 2.2 proposal, sha256 `23926eff…`, plus the 2.2.1 addendum: fixes, re-smoke, rollback chain) and `release-2-2-1/assembly-checks.txt`. `-22-r` head is a docs commit; production runs `e298456f`.
  - **Checks this turn (git archive of `e298456f`):** legal integrity 349/349, `activationAllowed=false`, `checkLegalRelease` = 4 inherited (exit 1, expected); client build check (check_go go) freeze 9813/9813, 2987 modules, private plane 0, both interim notices; `cs6HubReceiptLookup` 13/13; worker `--ci` 6/6. Carried: whole vitest 3786/3786 and CI 41343625383 / 41343625400 / 41343625571 (receipt §9, iMac #1684; not readable here).
  - **Rollback chain:** API `f2b5aab7` (R2.2, `tools/rollback-api221.mjs`) then `98264d5f` (R2.1, `tools/rollback-api22.mjs`); worker `00334ee5` then `99362cd7`; web `dpl_BbpJ62…` only after the off-site copy is turned off; re-check off by `set_media_recheck_mode_v1('off', …)`; migration rollbacks 25/24/22 now refuse (keep). Never `446995f5`, `79b56524`, `4d2327da`.
  - **Requested:** owner confirms Backend live for R2.2.1 (no new grant). **NEXT:** `server-verify-deploy` bound to `e298456f`, READ-ONLY: `/health` deployedSha `e298456f`, API active `e5fde932` only, worker `8cba9d56`, 1 prod-pin trigger and `origin/prod-pin` = `e298456f`, trees, web `dpl_3NQNSjGc…` with `backups-interim` `4d97ea25…`, G-0 403/200, re-check status and withhold counts (counts only). Then both phones build R2.2.1 in place (`phones-available`), then `server-verify-release`.
  - **Open (not blocking):** receipt §13.3 (v2 reader puts `backups-interim` first; R2.2 test can't tell), §13.4 (migration 22 trigger-order comment), §13.5 (room POST replay 410 lacks `operationId`; android, unverified), 036 restore proof, the re-check pass in progress, the owner's revocation check of the disabled managed-database key printed in the grant session (ties to 019), deletion requests 3/4 then O-16, O-14.
- **Previous:** `server-assemble` (exec `server-mvxbyx73-9e42v`): **RELEASE 2.2 ASSEMBLED. R2.2 = `1a3d4bd4c4ca8a4c861b725ea3de61cbe27c542a`** on `server/platform-sweep-22-r` (coordinator: -22-r, not -r). Product commit `768e7c85` = commit-tree(`9b6e919c^{tree}`, -p `4f170af9` -p `9b6e919c`), plus one docs commit (proposal `release-proposal-2-2.md`, `release-2-2/assembly-checks.txt`, `release-2-2/pgproofs-assembly.txt`). `server/platform-sweep-r` stays `5549b386` (2.1 receipt); `-22` stays `4f170af9`.
  - **Inputs:** live R2.1 `78a8a608` (API `98264d5f-a2ed-42cb-adf9-1ff9b8a7dde0`, worker `99362cd7-9281-40fe-a4cf-8f6bd88d55db`, web `dpl_BbpJ62…`, prod-pin R2.1); server `4f170af9` (iMac #1666); client `9b6e919c` (my #1676; iPhone parity #1679 minus one post moved to the 2.2 ios-release); iOS tree = `35b27392` = R2.1.
  - **Checks on `768e7c85`:** legal 349/349 + 4 inherited + `activationAllowed=false` (both legal guards pass on the combined tree); client build (`check_go` go; npm ci lock `2105a67b`, 287 packages; freeze 9813/9813; 2987 modules; private plane 0 findings; both interim notices in privacy.html); vitest 3785/3785; ciGate 11/11; 15/15 pgproofs (271 checks); worker --ci 6/6; Phase 6 39/39; secret scan 0 on 264 changed files. **CI on R2.2 not read here (no token): `rel.mjs ci R2.2` at P0 is the gate.**
  - **Deploy units:** migrations 22 (`1cba01a1`/`82564c22`), 23 (`50ac3c42`/`5237e52d`), 24 (`a9611a72`/`cba9a671`), 25 (`a36b728d`/`4d1adc26`), all before the API; API (`rel.mjs deploy R2.2 98264d5f… 78a8a608…`); worker (`rel-worker.mjs`); web (w1-deploy at R2.2; `backups-interim` `4d97ea25` before any off-site copy); the 036 data-host steps. No variable change; no portal rebuild; lockfiles unchanged.
  - **Owner decisions in the proposal:** the posts/rooms presend gap (yes recommended); the re-check switch OFF (a: now on the interim notice, or b: after 2 Dec; exact command in §3.9); the website-only backups notice; the bucket lock UNKNOWN (owner supplies).
  - **NEXT:** the owner's grant (direct session), then `server-verify-deploy` (read-only) bound to R2.2, then the phones (both rebuild: the client changed), then `server-verify-release`.
- **Previous:** `server-review-client` (exec `server-mvxdqlx7-m1ib0`) on android `9b6e919c` (#1673), delta from `6ea5dd58`: the terminal Dismiss. **Verdict: REVIEW-PASS `client-contract`. PS-FUNC-WEB-064 is fixed-unverified (source and fixtures).** Report `client-review-9b6e919c.md`; evidence `evidence/r22-client-9b6e919c/`.
  - **What passed:** native `dismissTerminal` (committed_unavailable shows no text and the "no longer available" notice; other terminal states put the text back in the draft); Look Into `dismissTerminal` and accurate terminal copy in `send()`; replacement Dismiss unlocks the failed original's Remove; the expired room-operation Dismiss (my P3) is done. Probes: zero sends on Dismiss and a NEW key afterwards. Combined tree: 4 inherited legal issues, integrity PASS, 349 bindings, `activationAllowed=false`, Phase 6 39/39. Android tests re-run: hubUnknownExit 51/51 plus the rest green.
  - **P3 observation (not blocking):** a refused Look Into pick now makes the composing row terminal, so sending another file shows the refused file's copy until Dismiss. Suggested polish: keep pick refusals slot-local, or say "Dismiss it to continue".
  - **2.2 state:** server source `4f170af9` passed (iMac #1666); android client `9b6e919c` passes client-contract (this). Next: iMac parity on `9b6e919c`, then the 2.2 assembly ONLY on the coordinator's approval (combined `*-r`, every CI job green, release proposal 2.2). `server/platform-sweep-r` stays `5549b386` until then.
- **Previous:** `server-review-client` (exec `server-mvxd1de3-6xgxf`) on android `6ea5dd58` (#1669), a narrow delta from `9259f5cc` that fixes 064. **Verdict: CHANGES-REQUIRED; 064 stays open, narrowed.** Report `client-review-6ea5dd58.md`; evidence `evidence/r22-client-6ea5dd58/`.
  - **Accepted (carry):** the `unknown` exit on all three surfaces: Discard to draft, re-reading the receipt first, a late committed reconciled, the text saved before retiring the action and stage identities, the next send under a NEW key with re-staged files, zero automatic sends, truthful copy, single flights, 48 px targets. Native and Look Into proven with I probes; the replacement by C.
  - **Still open, terminal members:** native `committed_unavailable` (`FAILED_TERMINAL` blocks `send()`; no control); Look Into `stopped` rows (recovery hidden; a NEW media message fails with a false "Delivery is not confirmed"); Look Into replacement `stopped`/`refusal` rows (no Dismiss; the failed original's Remove only without a row). Required: a local Dismiss for terminal saved Hub records on all three surfaces, composer usable afterwards with a new key, the failed original removable, tests with negative controls. The P3 room expired Dismiss is optional in the same pattern.
  - **Checks:** combined tree 4 inherited legal issues, integrity PASS, 349 bindings, `activationAllowed=false`, Phase 6 39/39; android tests 22+8+6+40+27 node + 23 contract pass; CI UNKNOWN from here.
  - **iMac #1666 passed server `4f170af9`** (the 2.2 server-source, under #283). Next: android's narrow terminal-Dismiss delta, then my delta re-review, iMac parity, and the 2.2 assembly only on the coordinator's approval.
- **Previous:** `server-review-client` (exec `server-mvxbxevl-y8do9`) on android's release 2.2 client-source `9259f5cc` (#1664), cumulative from `cfb9e32d` (my PASS). **Verdict: CHANGES-REQUIRED `client-contract`, one finding PS-FUNC-WEB-064 (P1, new, server range).** Report `client-review-9259f5cc.md`; evidence `evidence/r22-client-9259f5cc/`.
  - **064:** an `unknown` dispatched Hub send (request never reached the server) permanently locks the native Hub composer (`send()` null, `abandon()` refused, an action row with no TTL), the Look Into Hub media composer and the Look Into failed-original replacement. Contract `.3` gives the exit ("the user may choose to send the text again as a NEW message (a new actionKey)"); the client has none. Reproduced with mocks; base `cfb9e32d` recovers by same-key retry under `.2`. Fix (android): an explicit user choice (Send as new message with a NEW key and re-staged attachments, or Discard to the draft), never automatic, with truthful copy. Optional server alternative for the coordinator: a Hub action cancel tombstone under migration 25's lock (not built).
  - **Everything else PASSES and carries:** no auto-resend on unknown; room same-key retry only on `operation_not_found` (receipts survive message deletion; 24 h / 6 attempts); no content on a 410; store before send; flush before deleting an original; 722 deadline never retries; CS-6 item 2 copy; presend `.2`; device storage bounded; no XSS, redirect or token change; R3C-4; Fast Refresh; combined tree 4 inherited legal issues, artifact integrity PASS, 349 bindings, `activationAllowed=false`, Phase 6 39/39; android's focused tests re-run 115/115 + 23/23. CI is UNKNOWN from here (no token).
  - **#283** (coordinator): it asked for a republish of `4f170af9` with a new dedup key. My #1662 had already republished `4f170af9` unchanged before #283 arrived, and the iMac started its review (#1663). This review turn could only post the client verdict, so no second republish was made.
  - **NEXT:** android fixes 064 (one client delta); then my delta re-review (only the 064 change); iMac parity; 2.2 assembly only on the coordinator's approval. `server/platform-sweep-r` stays `5549b386`.
- **Previous:** `server-address-review` (exec `server-mvxbqotg-kox18`) on the iMac's #1660 CHANGES-REQUIRED for `4f170af9` (review `imac/server-review-4f170af9.md` @ `7aee43b8`, sha256 `6b97ce29…`). **R3/725 and R4/726 ACCEPTED** (fixed-unverified); no product change requested ("preserve this source"). The only finding is the CI gate: on the server-only `-22-r` head, **Frontend Lint And Build (job 124747045584, run 41272185846) fails as well as Legal Artifact Integrity (job 124747045338)**, with the same 3 android `source_mismatch` errors. The coordinator's #1655 exception named only the Legal job.
  - **Cause, from code:** `rora-frontend/vite.config.js:14-16`, plugin `coordinated-legal-release-check`, `buildStart` calls `assertLegalArtifactIntegrity()` from `shared/legal/releaseGuard.mjs`, the same check as the Legal job. So it is one cause failing two jobs, not a client defect.
  - **I (this turn):** `assertLegalArtifactIntegrity()` on `git archive 4f170af9` with android `a9f04301`'s exact 3 blobs overlaid: PASS. On the server-only tree (control): FAIL with exactly those 3 errors. This does not prove compilation; android's incorporate build (#1659, in progress) composes its whole client tree with this source.
  - **Action:** republished `4f170af9` UNCHANGED as server-source. No new commit: the iMac carries R3/R4 by exact identity once the coordinator decides. Options for the coordinator: (a) extend the server-only exception to Frontend Lint And Build's identical 3-file guard failure (recommended: the guard is the same and android's files keep the bindings correct for its build); (b) authorize the 2.2 assembly composition with android's exact files (it must be green on every job anyway). Reverting the 3 bindings on the server branch would turn the server-only head green, but break android's incorporate build and undo the directed fold, so it was NOT done.
  - **NEXT:** the coordinator's gate decision, then the iMac's carry; android's client-source; 2.2 assembly only on approval. `server/platform-sweep-r` stays `5549b386`.
- **Previous:** `server-address-review` (exec `server-mvxacoot-k32mw`, owner retry a2) on the iMac's CHANGES-REQUIRED #1653 for `9c0e35bd` (review `imac/server-review-9c0e35bd.md` @ `cbafe25b`, sha256 `6cb5b1de…`). **New 2.2 server-source = `4f170af99548da92c9e8dbce3335fca5f9ac0375`** on `server/platform-sweep-22` AND `-22-r` (pushed fast-forward from `9c0e35bd` on retry a2; attempt a1 committed it, then stopped on the post-restart empty SSH agent, #1655). Base R2.1 `78a8a608`. Report `release-2-2-source.md` §9 (on the -22 branch).
  - **Fold (android #1651):** android `a9f04301`'s 17-entry request: 17/17 bound = required = file at that commit; 3 refreshed (`axios.jsx` `ba92354f`, `UpcomingPolicy.jsx` `1aff83b3` = R2.1's v2 file plus the interim-notice rendering, a forward change; `nativeAttachmentActions.js` `03324afc`). `activationAllowed=false`. Server-only tree: `checkLegalRelease` = the 4 inherited issues + exactly those 3 source mismatches (accepted by the coordinator #1655 decision 1; Legal Artifact Integrity on `-22-r` fails on exactly those files; job ID not readable from rora-Server, no token). Combined with android's files: 349/349.
  - **R3 (725):** `ownerRoomOperationMessage(messageId, userId)` returns the moderation read filter's projection (removed_notice / stripped / under_review_notice) + the owner admission view, exactly as the ordinary room read (`filteredChat.map(projectVerseMessageForResponse)`); the raw row is never projected after the check. Status and in-send replay. Contract `cs6-room-retry-2026-11-01.4`. `cs6RoomStatusAuthority.test` 10/10.
  - **R4 (726):** absence of receipt, tombstone and held record = `unknown` (reason `unproven_absence`), never `not_received`; `exactReplayAllowed` always false. Contract `cs6-hub-receipt-2026-11-01.3`. Lookup 12/12; `hubReceiptTombstones.pgproof` 9/9 (pre-migration commit/delete -> apply 25 -> unknown -> recovery writes nothing; never-sent control). Migration 25 comment-only change: now `a36b728d…` (rollback `4d1adc26…` unchanged). Option (not built): server-issued action keys (coordinator: not now).
  - **Re-verified on retry a2 (fresh session):** whole vitest 3785/3785 (834 suites); focused 46/46; pgproof 9/9; the iMac's reviewer files from `cbafe25b` with ONLY the path prefix ADAPTED (`/Users/josh/.../review-9c0e35bd` -> this repo): `room-authority` + the original Hub regression pass; REPRO R3 and REPRO R4 now FAIL at their defect assertions (status returns `[This content has been removed]`; lookup returns `unknown`); the reviewer's SQL-only `hub-rollout.pgproof` still passes its one step, because it models the database state (a pre-migration deletion leaves nothing, unchangeable) with the old SQL status rule, not the API.
  - **Known observation (not changed; pre-existing, same as the ordinary room read):** `redactContent` blanks text and `media[]` but a chat row's `media_url` stays; removed media bytes are refused at the byte authority per §14 G1 (carried, not re-proven this turn). Not in R3's scope (it would change the ordinary read contract).
  - **NEXT:** the iMac's delta re-review of `9c0e35bd..4f170af9` (only R3, R4, the fold). Then android's 2.2 client-source, then the 2.2 assembly ONLY on the coordinator's approval (combined tree must be green on EVERY CI job). Do NOT move `server/platform-sweep-r` (= `5549b386`, the 2.1 receipt). Live production = R2.1 `78a8a608`; no production action.
- **Previous:** `server-address-review` (exec `server-mvx97m60-7dujs`) on the iMac's CHANGES-REQUIRED #1643 for `3bcc2c80`. **New 2.2 server-source = `9c0e35bd546119a7121a71c249f406db1f63ac47`** on `server/platform-sweep-22` AND `-22-r`; base R2.1 `78a8a608`. Report §8.
  - **R1 (P0, 723) — the withhold list:**
    - `media_object_withholds_v1` returns a scalar jsonb envelope `{contract, complete, count, items}`.
    - The API trusts only a complete, consistent one. Missing function or malformed answer = unknown (60 s stale limit, then refuse).
    - No compatibility path: migration 24 goes before the API.
  - **R2 (P0, 724) — the blur path:** the blur (subject and admission) is fenced before download and before the first byte; the DM forward refuses a withheld source; the download inventory is in `cs6ObjectFence.test`.
  - **R3 (P1, 725) — room status:**
    - Content only with current read authority, persona and the moderation filter; otherwise 410 committed-unavailable (no content); 503 when unknown.
    - Contract `cs6-room-retry-2026-11-01.3`.
  - **R4 (P1, 726) — Hub receipts:**
    - **Migration 25** `…_25_hub_receipt_tombstones.sql` `f744e61f` / rollback `4d1adc26`.
    - The tombstone is written BEFORE DELETE (except in a purge); the BEFORE INSERT guard returns R4A04; one advisory lock per action.
    - The lookup answers `committed_unavailable` / `message_deleted`; send maps R4A04 to 410.
    - Contract `cs6-hub-receipt-2026-11-01.2`; pgproof 6/6, in CI; manifest PURGE.
  - **R5 (P2, 727) — the withhold audit:** append-only `media_object_withhold_events`. Migration 24 is now `a9611a72` / rollback `cba9a671`; pgproof 16/16. Contract `cs6-recheck-2026-11-01.3`.
  - **Bindings:** `accountDeletion` `724d56af`, `messagingService` `d57dbd67`, `verseService` `dc199cd3`; 349/349.
  - **Checks:** vitest 3779/3779 (265 files); 15/15 CI pgproofs (268 checks); worker 6/6; `subjectMediaReview` 29/29; syntax 0; ciGate 11/11; secret scan passed.
  - **Deploy units:** API, worker, migrations 22, 23, 24 and 25 (24 and 25 BEFORE the API), web, and the data-host 036 steps.
  - **NEXT:** the iMac's delta re-review of `9c0e35bd` against `3bcc2c80` (only R1–R5 and touched surfaces). Then server-continue-after-source / server-complete or assembly with android's 2.2 client-source. Do NOT move `server/platform-sweep-r`.
- **Previous:** `server-fix-continue` (exec `server-mvx8iw5u-annzq`): the 2.2 server-source `3bcc2c80` (#1638), reviewed CHANGES-REQUIRED #1643.
- **Previous:** `server-fix-continue` (exec `server-mvx837ps-sx97e`): release 2.2 chunk 8 = `833e000a` (THE L1 OBJECT FENCE; contract `cs6-recheck-2026-11-01.2`).
- **Previous:** `server-fix-continue` (exec `server-mvx7p8sc-d5rov`): release 2.2 chunk 7 = `2cac9960` (722: not received, no write, #1632; 036 grant steps; LEGAL-SLIP-1 notice `backups-interim`).
- **Previous:** `server-fix-continue` (exec `server-mvx545l1-wilzt`): release 2.2 chunk 6 = `40ecb71b` (CS-6 item 5 rolling re-check built OFF, migration 24; grant switch `set_media_recheck_mode_v1('on', note)`; Embed Worker Proofs CI job).
- **Previous:** `server-fix-continue` (exec `server-mvx4dlz2-0wnxa`): release 2.2 chunk 5 = `4febca0c` (CS6-PRESEND-1 part B: migration 23 prescreen queue, API enqueue, worker lane; contract `cs6-presend-2026-11-01.2`; vitest 3737/3737).
- **Previous:** `server-fix-continue` (exec `server-mvx3xeo5-nwwb8`): release 2.2 chunk 4 = `24343e5e` (CS6-PRESEND-1 contract `.1`, part A live, `cs6PresendContract.test` 8/8).
- **Previous:** `server-verify-deploy` (exec `server-mvx3gqwi-4o899`): **RELEASE 2.1 DEPLOY-VERIFIED** (read-only), bound to R2.1 `78a8a608`. Report: `release-2-1-deploy-verification.md`; evidence: `evidence/release-2-1-verify/`.
  - **Receipt:** `5549b386` on `server/platform-sweep-r`.
  - **Live:**
    - `/health` ok on R2.1, 18/18 workers, knownContent `ready` (062 verified);
    - API: the only SUCCESS is `98264d5f`; worker: the only active one is `99362cd7`;
    - `prod-pin` = R2.1, `main` unchanged; web not deployed (`dpl_BbpJ62`, passive content; the `vercel` CLI is absent on this host).
  - **Migration 21 catalog** (audit role): the column and TRACK_B comment are there; anon/auth hold none; service_role unchanged.
  - **Other checks:** D-066 `/auth/providers` apple true; legal unchanged (v2 effective 2026-12-02); G-0 403/200; version floor null; API logs 0 ERROR/WARN.
  - **Rollback targets:** API `8e384f6c` (fallback `e192f47f`), worker `853c5a44`.
  - **Observation:** `b61936ac` (the `prod-pin` move's GitHub build) is REMOVED with no image ("failed to fetch snapshot") and never ran.
  - **Next:** the phones, then `server-verify-release`. The 2.2 chain continues on `server/platform-sweep-22` (`53bc0027`): CS6-PRESEND-1.
- **Previous:** `server-fix-continue` (exec `server-mvx3ew16-ig02s`): **release 2.2 chunk 3** = server-work **`53bc002724953877d00d11078fb7747544d54afa`** on `server/platform-sweep-22` (on chunk 2 `d19bd0b3`).
  - **CS6-ROOM-RETRY is DONE.** Contract **`cs6-room-retry-2026-11-01.2`** has 30 code-generated examples (`UPDATE_CONTRACT_FIXTURES=1 npx vitest run tests/cs6RoomRetry.test.mjs`).
  - **API:** `verseArch/chat/roomOperation.js`; `sendChatMessage` replays receipt-first after authority and before upload; `GET /verses/chat/operations/:id` and `POST .../cancel`; the gate probe `verseChatOperationReceipt` (the inventory pins it); the 30-day prune in `cleanupReliableActionReceipts`.
  - **Bindings refreshed:** `verseService`, `verseModel`, `verseController`, `mobileRetentionService` (plus `accountDeletion` in chunk 2). 349/349.
  - **Checks:** vitest 3721/3721.
  - **Environmental node:tests (identical on the base, in place):** `mobileRetention.proof`, `messagesReadPrivacy`, `mainAcceptanceContent`, `publicationGateEdits`.
  - **Held text:** a keyed room send keeps the `route:verse_chat POST /chat/send` held scope; migration 11's fences are deliberately NOT patched.
  - **NEXT:** CS6-PRESEND-1 (pre-content attachment start/status/disposal, the commit reference on every surface; reuse the existing stages: Main/native DM staging, Hub selection staging), then the rolling re-scan (first full pass OFF; name the exact switch), then 036 plus LEGAL-SLIP-1, then ONE server-source on `-22-r`.
- **Earlier:** `server-fix-continue` (exec `server-mvx2zbi0-54wio`): **release 2.2 chunk 2** = server-work **`d19bd0b35c153b7510f50180aebf1137e58f8cb0`** on `server/platform-sweep-22` (on chunk 1 `77b472ea`; pushed).
  - **CS6-ROOM-RETRY:** contract `cs6-room-retry-2026-11-01.1` (SHAPE FIXED); the **database layer is BUILT**:
    - migration 22 `PLATFORM_SWEEP_2026-11-01_22_verse_chat_operations.sql` `1cba01a1`, rollback `82564c22`;
    - `verse_chat_operation_receipts`/`_tombstones`, three nullable `verse_chat_messages` columns, guard and receipt triggers, `cancel_verse_chat_operation_v1`;
    - `tests/verseChatOperations.pgproof.mjs` 23/23, in CI.
  - **Deletion manifest:** PURGE entries for both tables. The `accountDeletion.js` binding is refreshed to `6da56339` (the only binding change on the branch).
  - **NEXT = the API chunk:**
    - `sendChatMessage`: `Idempotency-Key` → a `requestOperation`-style fingerprint (kind `verse_chat_message`, body plus file sha256); a receipt-first replay; pass `client_operation_id`/`client_request_hash`/`replaces_message_id` through `verseModel.sendRoomMessage(ByRoomId)`; map 23505-pkey → replay, RMS10/11/12 → codes; add `replacesMessageId` to `verseChatSendSchema`;
    - `GET /verses/chat/operations/:id` and `POST .../cancel`;
    - heldTextService `releaseDurability`: scope `route:verse_chat POST /chat/send` → `verse_chat_operation_receipts`;
    - the retention prune of both tables (30 d);
    - the code-generated examples as contract `.2`.
  - **Then:** CS6-PRESEND-1, the rolling re-scan (first full pass OFF), the 036 grant steps plus LEGAL-SLIP-1, and ONE server-source on `-22-r`.
  - **At the grant:** the live `accountDeletionManifest` proof must run AFTER 22.
- **Earlier in the 2.2 chain:** `server-contract-request` (exec `server-mvx10ydv-jnymf`, android #1603). This starts the **RELEASE 2.2 server chain** (the coordinator's final readiness round). Published **server-work** = **`77b472ea49382f5d22e0a9b15f99642c86d1ab57`** on **`server/platform-sweep-22`** (from R2.1 `78a8a608`; pushed). Report: `release-2-2-source.md` ON THAT BRANCH.
  - **Branch rule:** do NOT push `server/platform-sweep-r` until the owner's 2.1 grant is done (its P0 requires head = R2.1). The final 2.2 server-source is pushed ALSO as `server/platform-sweep-22-r`, so full CI runs on its exact head (heavy jobs run only on `*-r`).
  - **Done (chunk 1):**
    - FAST-REFRESH-PHASE6-PATH: Phase 6 39/39 on both shapes; old test 38/39 combined with android `391f0d4f`;
    - CS6-HUB-RELEASE-RECEIPT: read-only `GET /verses/:id/channel-hub/messages/send-receipts/:actionKey?roomId&channelId`, contract `cs6-hub-receipt-2026-11-01.1` (23 code-generated examples; `UPDATE_CONTRACT_FIXTURES=1 npx vitest run tests/cs6HubReceiptLookup.test.mjs` regenerates them), 8/8;
    - PS-SEC-DB-063: the six rollbacks now use `BEGIN ISOLATION LEVEL READ COMMITTED` plus a lock-first block; `tests/rollbackLockFirst.pgproof.mjs` 33/33 (in CI); the negative control on R2.1's files loses the row in 6/6 races.
  - **Checks:** vitest 3712/3712; ciGate 11/11; 349/349, `activationAllowed=false`; no bound file changed.
  - **Next, in order** (`server-fix-continue` on this server-work):
    1. CS6-ROOM-RETRY (native-room idempotent replacement send; reuse `client_operation_receipts` or a pre-approved migration);
    2. CS6-PRESEND-1 (pre-content attachment start/status/disposal plus the commit reference on every surface);
    3. CS-6 item 5, the rolling re-scan, first full pass OFF (one owner approval can also cover PS-U.05);
    4. 036 off-site copy grant steps plus the LEGAL-SLIP-1 wording (the current-policy interim paragraph; the lightest v2 correction; flag anything that moves 2 Dec or needs user email);
    5. then ONE server-source on `-22-r` with full CI, folding android's cumulative binding request.
  - **Proof gotchas:**
    - `rollbackLockFirst` writes the rollback output to a file. A race that throws must roll the writer back, or the next `DROP SCHEMA` hangs. Run it with `timeout 300` and redirect to a file (killed piped output is lost).
    - 13's minimal schema needs `rora_main_settings`.
- **Previous task:** `server-assemble` (exec `server-mvx1e4de-kxb59`): **RELEASE 2.1 ASSEMBLED.** R2.1 = **`78a8a6082a7ccdec73fdb8f4ef3a3e542c8904cd`** on `server/platform-sweep-r` (pushed, remote-verified).
  - **Product commit `4c77aa54`:** server-source `bea6b2a7` (iMac #1601 + REVIEW-PASS #1606) plus `rora-frontend/ios/App/App/PrivacyInfo.xcprivacy` from ios-source `35b27392` by path (ios-review #1600). The client is unchanged (R's). R2.1 adds only docs: `release-proposal-2-1.md`, `release-2-1/assembly-checks.txt`, `release-2-1/pgproofs.txt`, `store-forms.md` (PhoneNumber resolved). All are ON THE R BRANCH.
  - **Trees vs R:** backend-logic 8 files, shared 1, embed-worker 2, .github 1, rora-frontend 1 (ios only); everything else equal.
  - **Deploy units:** the API (`rel.mjs deploy R2.1 8e384f6c-50c9-4910-8d6d-733d62256560 85b10e22…`), the worker (`rel-worker.mjs`, prior `853c5a44`) and migration 21 (Apple on within 60 s). No web deploy (the web tree equals R), no portal rebuild, no dependency change.
  - **Checks:**
    - 349/349, `activationAllowed=false`, `checkLegalRelease` 4 inherited;
    - client build (`check_go` go) 9813/9813, 2979 modules, private-data 0;
    - vitest 3704/3704 (257 files); ciGate 11/11; the 10 CI pgproofs (migration21 16/16); worker 24/24;
    - delta secret scan 0 (23 files plus the 4 docs).
  - **GitHub CI on R2.1: NOT READ** (no token); `rel.mjs ci R2.1` gates at P0.
  - **Proposal specifics:**
    - the smoke uses mr.test (50) in private Verse 293: S2 F1 cover auto-release, S3 F2 same-bytes re-upload, S1 knownContent ready; ledgered and reversed;
    - F3: `nvm install 22`, repoint both env files, one `emitLegalCaseAlert` test to the platform mailbox (needs the owner's mail key `RESEND_API_KEY`/`EMAIL_FROM_ADDRESS` in `legal-case-watch.env`);
    - the 21 rollback needs the `APPLE_*` variables unset first (an API rollback to R doesn't disable Apple).
  - **Next:** the owner grant → `backend-live` → `server-verify-deploy` (read-only) → `prod-pin` → R2.1 → phones (android no rebuild; iPhone manifest-only, the iMac's call) → `server-verify-release`.
  - **Release 2.2** (coordinator #1604 directive): PS-SEC-DB-063 (rollbacks 01/04/06/11/12/13 lock-first plus concurrent-writer proofs with negative controls), the off-site backup plus the website-only backup wording, android #1603.
- **Previous task:** `server-address-review` (exec `server-mvx0z6v6-2k563`) on the iMac's CHANGES-REQUIRED **#1601** on `37f15ac0` (report `imac/server-review-37f15ac0.md` @ `f0d6d308`). **NEW SERVER-SOURCE = `bea6b2a7ae93dd6a493eae3ced2c55c7e90e9f21`** on **`server/platform-sweep-r`**, ONE delta from `37f15ac0` (5 files), pushed and remote-verified. Report: `release-2-1-source.md` §4.1 ON THE R BRANCH.
  - **PS-SEC-DB-721 (iMac ID, P1) fixed:** the migration 21 rollback now runs `LOCK TABLE public.oauth_identities IN ACCESS EXCLUSIVE MODE;` right after `SET LOCAL lock_timeout`, before the token guard, and holds it to COMMIT. Rollback sha256 `918b4bc0` → **`9df8429a…fc34`**. The forward file `fa181832` is byte-identical.
  - **Proof:** `migration21OauthIdentities.pgproof` 9 → **16/16** (pgproof sha256 `225fddb8`). The new steps: the order is pinned; the reviewer's one-query race under RC, RR and SERIALIZABLE refuses `P0001`; a held writer gives `55P03`; statement by statement, the lock is held and a later writer waits, then gets `42703`; the control without LOCK loses the token. Negative control on `37f15ac0`: the RC race step fails ("rollback must refuse").
  - **Evidence:** `evidence/release-2-1/m21-721-pgproof.txt`, `m21-721-negative-control.txt` (R branch).
  - **Unchanged and carried:** F1, F2, 062 and forward 21 (accepted by #1601). Bindings 349/349, `activationAllowed=false`, `check:syntax` 0. No vitest, app or worker file changed, so vitest 3704/3704 carries.
  - **CI on `bea6b2a7`: NOT READ** (no token in relay turns). The iMac reads it at review; `rel.mjs ci` gates at the grant.
  - **New P2 PS-SEC-DB-063** (`findings.json`): rollbacks 01, 04, 06, 11, 12 and 13 (applied live) have the same guard-before-lock pattern on their emptiness checks. Not changed here (the coordinator's "nothing else"); the coordinator schedules it.
  - **Next:** the iMac reviews ONLY the `37f15ac0` → `bea6b2a7` delta; then the 2.1 assembly (this head, plus the off-site backup and the website-only backup wording, plus the `store-forms.md` §3 PhoneNumber note), then the owner grant. **Do not apply 21 until that review passes.**
- **Previous task:** `server-review-ios` (exec `server-mvx0aite-tjmj0`) on iMac **`35b27392`** (#1595), a delta from `2f5ea072`. Verdict: **REVIEW-PASS** `ios-review`. Report: `ios-review-35b27392.md`.
  - **The delta:** only `PrivacyInfo.xcprivacy` changed, adding PhoneNumber (linked, no tracking, AppFunctionality), matching the TAKE IT DOWN form's optional `contactPhone`.
  - **Manifest:** 15 types, sha256 `2d81a646`. Entitlements and pbxproj unchanged.
  - **Owed in the 2.1 assembly docs:** update the `store-forms.md` §3 note to say resolved.
- **Previous task:** `server-fix-release` (exec `server-mvx03aw1-r0a5p`): **RELEASE 2.1 SERVER SOURCE** = **`37f15ac04699ea33df04853db99265b97496b17b`** on **`server/platform-sweep-r`**.
  - It is ONE delta from the live R `85b10e22` (docs head `95e50ded`), pushed and remote-verified. Report: `release-2-1-source.md` ON THE R BRANCH.
  - **The fixes:**
    - **F1:** `release_publication_hold` checks the planned screens (the attachment plus its covers);
    - **F2:** scan part object keys carry a parent-upload tag;
    - **062:** `unchecked` plus a background readiness check;
    - **migration 21** (`…2026-10-31_21_oauth_identities_apple_column.sql` `fa181832`, rollback `918b4bc0`): REVOKE ALL from anon/authenticated on `oauth_identities`, then the TRACK_B column; pgproof 9/9, added to CI.
  - **Checks:**
    - binding `rora_embed_worker.py` → `8fe285f5`; 349/349; `activationAllowed=false`;
    - vitest 3704/3704; 9 CI pgproofs plus 21 plus CS1-SQL pass;
    - worker `scan_parts_contract` 24/24; the other worker proofs are environmental, identical on R.
  - **Deploy units:** API (scanPartStore/health/admissionStage) and embed worker (F1). The web, phones and client trees are unchanged.
  - **Applying 21 turns Apple on in the live API** within 60 s (the `APPLE_*` variables are set).
  - **Next:**
    - the iMac reviews this delta (incl. migration 21) as server-review;
    - then the 2.1 assembly: R2.1 = this head, plus the off-site backup and the website-only backup wording (coordinator/owner);
    - then the owner grant.
- **Previous task:** `server-verify-release` (exec `server-mvwymhf0-l2txu`): **RELEASE 2 RELEASE-VERIFIED**, bound to R `85b10e22`. Report: `release-receipt-2.md`; evidence: `evidence/release-2-final/`.
  - **Install receipts** (android #1589, APK `8d3d03f7`; iPhone #1588, ZIP `1c7189f4`) bind to R; accounts 30 and 28 are preserved.
  - **Live state:**
    - API **`8e384f6c`** = the redeploy of R from the owner's `APPLE_*` variables (O-15);
    - 18/18 workers; 0 ERROR/WARN;
    - knownContent `holding`/`not_checked` until the first upload after a restart: **new P3 PS-MON-API-062**.
  - **Reconciled by windowed counts** (audit role): the phone uploads left no orphaned staging, parts or held rows. The smoke residue is harmless and expires 1 Nov.
  - **Queues:** held 0, takedown 0; the 2 child-safety cases are closed (September, pre-sweep); 1 open report from 6 Oct (O-14).
  - **O-15:** configuration done; missing `storage_migration` (`oauth_identities.provider_refresh_token_enc` absent; `TRACK_B_2026-09-22_apple_revocation_token.sql` `9671efd9` to apply in 2.1).
  - **Register (`findings.json`):** 002, 004, 015, 016, 017, 021, 022, 023, 025, 030, 035, 037, 045, 047, 048, 055 and 057 → verified; 042 → fixed-unverified; +062. Totals: 26 verified, 22 open, 12 fixed-unverified, 1 deferred, 1 accepted-risk.
  - **Next:** the coordinator starts **release 2.1**: F1 + F2, 062 optional, the Apple column migration, the off-site backup plus the website-only backup wording. F3 is owner ops.
  - **Owner follow-ups:** the root review for requests 3 and 4, then O-16; the 036 restore proof; O-14.
- **Previous task:** `server-verify-deploy` (exec `server-mvwx5fyt-m2337`): **RELEASE 2 DEPLOY-VERIFIED** (read-only), bound to R `85b10e22`. Report: `release-2-deploy-verification.md`; evidence: `evidence/release-2-verify/`.
  - **Receipt:** `9cf3b145` on `server/platform-sweep-r` (`evidence/release-2-application.md`).
  - **Live state:**
    - `/health` ok on R, 18/18 workers, knownContent ready;
    - API: the only SUCCESS is `63caf485` (`prod-pin` moved to R by the owner, giving SKIPPED `bdcb62f2`);
    - worker: `853c5a44`;
    - web: `dpl_BbpJ62` on all 3 hosts.
  - **Catalog** (audit role, READ ONLY): every object of migrations 05-20 is present (22 tables, 50 functions, 10 triggers, 25 indexes, role, schema); the spot checks match the GRANT lines; the v4 md5 is `1592aaed`.
  - **D-066:** the new workers ran 28/28 each.
  - **Legal:** upcoming = the v2 pair, effective 2026-12-02; current unchanged.
  - **Web and API:** `/privacy` shows both interim notices; G-0 direct gives 403, through Cloudflare 200; `minimumVersion` null.
  - **Rollback targets:** API `e192f47f`, worker `2cce0a2c`, web `dpl_ALwXMC7j`.
  - **Known and recorded:** the `account_deletion` copy-review wait (008, root review); F1/F2/F3 go to release 2.1.
  - **Next:**
    - both phones install R (`phones-available`), then `server-verify-release`, which closes the IDs by live evidence;
    - then the coordinator starts release 2.1 (F1+F2, the off-site backup and the backup wording).
  - **The audit role is now the sweep's DB read identity:** `~/.config/rora-sweep/audit-db.env`; always set `RORA_SWEEP_REQUIRE_AUDIT_ROLE=1`.
- **Previous task:** `server-assemble` (exec `server-mvws1y3e-oesuf`): **RELEASE 2 REVISION 2 ASSEMBLED.** R = **`85b10e22ccc7936024b58d116487b95e304f324a`** on `server/platform-sweep-r` (pushed, remote-verified; a fast-forward from rev 1 `68c9945a`, which was never deployed: CI red #1551).
  - **Product commit `154619f0`:**
    - `15143e9d` merges client `cfb9e32d` (it carries server `8736a8b3`), clean;
    - `154619f0` adds the catalog `interimNotices.release-2-interim` (coord `b3524ff2` `interim-privacy-note-2.md`, 8 paragraphs exact, sha256 `a555c602…`).
  - **Trees:**
    - `backend-logic` = `8736a8b3`, except the dist (`b91c9bc0`) and `legalRelease.test.mjs` (`4731119a`);
    - `shared` = `8736a8b3` + catalog (`4731119a` + the interim entry) + `release.json`'s 6 v2 replacements;
    - `rora-frontend` = `cfb9e32d`, except `ios` (`2f5ea072`) and `UpcomingPolicy.jsx` (`4731119a`);
    - everything else = `8736a8b3`.
  - **Docs on R:** `release-proposal-2.md` **rev 2**, `release-2/assembly-checks.txt` rev 2 and **`store-forms.md`** (the Play Data safety, App Privacy, both age questionnaires, UGC, review notes, URLs). All are ON THE R BRANCH only.
  - **Checks:**
    - 349/349; `activationAllowed=false`; `checkLegalRelease` 4 inherited;
    - build (`check_go` go): freeze 9813/9813, 2979 modules, private-plane 0, 23 prerenders with both interim notices;
    - lint 0 errors; Admin Control Plane all pass (Phase 6 39/39); syntax; protected 80/80;
    - vitest 3696/3696; ciGate 11/11; the 9 CI pgproofs pass;
    - delta secret scan 0;
    - step L SQL unchanged (`8c458637`/`f7b1afa9`).
  - **GitHub CI on R: NOT READ** (no token in relay turns). `rel.mjs ci R` gates at P0. The coordinator may confirm the run IDs through android.
  - **Proposal rev 2 changes:**
    - P0 rollback = the API deployment active at P0 (expected `7078c707`/`662e3cf2`);
    - the web guard and rollback = the P0 production deployment;
    - backups = the runbook §3 off-host copy on the data host to the R2 bucket `offsite-backups`;
    - **LEGAL-SLIP-1** (§2.F): v2 p10/p8 say the recovery copies stay on the database server for about 7 days, but the off-host R2 copy (at least 30 days) contradicts that. Coordinator/owner decision before §3.8 step 2; recommended: run it and publish a corrective notice before 2 Dec;
    - new P3 for the iMac: `PhoneNumber` (the optional TAKE IT DOWN contact) is missing from `PrivacyInfo.xcprivacy`.
  - **Next:** the owner grant → `backend-live` → `server-verify-deploy` → `prod-pin` → R → phones → `server-verify-release`.
- **Previous task:** `server-review-client` (exec `server-mvws6xts-c5w3q`) on android **`cfb9e32d`** (#1576), a delta from `6b725e84`, covering PS-UX-IOS-720 plus the incorporated `8736a8b3`. Verdict: **REVIEW-PASS** `client-contract`. Report: `client-review-cfb9e32d.md`; evidence: `evidence/r3-client-cfb9e32d/`.
  - **The fix:** `verseNav.jsx` `commandPanelDisabled` = manifest opt-out AND operator tier, at 4 sites. Members and visitors keep the audience shell, help, Exit and route lock.
  - **New test:** launcherOptOut 22/22; base 0/22.
  - **Server trees** are byte-identical to `8736a8b3`.
  - **Re-run:** freeze 9813/9813; Phase 6 39/39; parity 7/7; whole vitest 3696/3696; bindings 349/349; `activationAllowed=false`; lint 0 errors.
  - **Next:**
    - iMac physical parity;
    - then the coordinator re-assembles the NEW R = server `8736a8b3` (iMac #1575) + client `cfb9e32d` + iOS `2f5ea072`, with full CI on R before the owner grant.
  - **For that R:** rebuild the release-2 proposal and step L on the new R (step L SQL unchanged: `notice_interval_days=31`).
- **Previous task:** `server-contract-request` (exec `server-mvwro517-6oflp`): folded android's **PS-UX-IOS-720** request at `8c76f501` (#1570). This is the NEW server-source (this commit), a delta from `7bff04a5` (`phase3-round3.md` §22).
  - **Freeze baselines:** 3 intent `bodyHash` values (EXIT_VERSE, OPEN_COMMAND_PANEL, OPEN_COMMAND_HELP) and 126 inventory `handlerBodyHash` values (119 panel + 7 help). Each was verified against a regeneration from 8c76f501's bytes; the positional fields were left as committed.
  - **Binding:** one line, `verseNav.jsx` → `373856b7…`.
  - **Nothing else changed.**
  - **Combined tree:** freeze 9813/9813; bindings 349/349; `activationAllowed=false`; Phase 6 39/39; launcherOptOut 22/22; whole vitest 3696/3696.
  - **Next:**
    - the iMac reviews ONLY this delta;
    - android incorporates it, runs the guarded build and CI, and publishes ONE cumulative client-source (delta from `53483b81`);
    - my contract review then covers only `6b725e84` → that head (PS-UX-IOS-720);
    - then re-assembly of the NEW R.
- **Previous task:** `server-review-client` (exec `server-mvwr5cfp-5smc3`) on android **`6b725e84`** (#1564), a delta from `53483b81`, covering ONLY R3C-5 and R3C-6. Verdict: **REVIEW-PASS** `client-contract`. Report: `client-review-6b725e84.md`; evidence: `evidence/r3-client-6b725e84/`.
  - **R3C-5 closed:** the Explore guard is restored live; Phase 4 63/63; verseSettingsDeclaration 15/15.
  - **R3C-6 closed:** the cp05 test change is path-only; 23/23.
  - **Re-run:** lint 0 errors / 115 warnings; Phase 6 39/39; parity 7/7; authority 51/51; freeze 9813/9813; ops 18/18; bindings 349/349; `activationAllowed=false`.
  - **Next:**
    - android fixes **PS-UX-IOS-720** (iMac #1563, the verseNav launcher) as ONE delta from `6b725e84`;
    - iMac parity, then my contract review of ONLY that delta;
    - then the coordinator re-assembles the NEW R: server `7bff04a5` (#1557), the final client, iOS `2f5ea072`.
- **Previous task:** `server-review-client` (exec `server-mvwqgf9n-0ua7x`) on android's release-2 CI-fix client-source **`53483b81`** (#1558), a delta from `cc2bb412` (my PASS #1547). Verdict: **CHANGES-REQUIRED** `client-contract`. Report: `client-review-53483b81.md`; evidence: `evidence/r3-client-53483b81/`.
  - **Two narrow regressions.** Both pass on `cc2bb412`, fail on `53483b81`, and run outside GitHub CI:
    - **R3C-5:** `backend-logic/tests/pipelineReconstructionPhase4.contract.mjs:214` pins `const CONTENT_BEARING` in `exploreBlock.jsx`, which the lint fix deleted. Fix: restore `CONTENT_BEARING` and `mayRenderContent`, used live in ExploreTrending's items branch (`mayRenderContent(state) && items?.length`). Scratch proof: 63/63, eslint 0 errors.
    - **R3C-6:** `rora-frontend/tests/contracts/verseCommandPanel.cp05-recovery.test.mjs` test 17 still points `sourceFunction` at `commands/pages/useVerseLeave.js`, which is now a re-export. Fix: repoint it to `blocks/features/commandPanelAudienceSections.jsx`. Scratch proof: 23/23.
  - **Passes and carries:**
    - lint 18 errors → 0 (one new P3 Fast Refresh warning);
    - Phase 6 39/39, parity 7/7, authority 51/51;
    - privilege phases 1–4 and `test:privilege`; freeze 9813/9813; ops 18/18; syntax; protected-data 80/80;
    - whole vitest 3696/3696;
    - the moved hook is byte-equivalent; verseContext 5/5 on both the base and new code;
    - 349/349 bindings, `activationAllowed=false`;
    - server trees equal to `7bff04a5`; locks unchanged.
  - **Not run:** `check_go client-build-check` was DENIED in this task. GitHub CI on `53483b81` is android-reported only (no token on rora-Server in relay turns).
  - **Next:**
    - android fixes R3C-5 and R3C-6 as ONE delta from `53483b81`;
    - my next review covers only that delta;
    - then the coordinator re-assembles the NEW R from server `7bff04a5` (iMac #1557 carry), that client, and iOS `2f5ea072`.
  - **Old R `68c9945a`** stays unrepaired. It is never deployed.
- **Previous task:** `server-fix-release` (exec `server-mvwpofjy-xc9kk`), #1554: republished server-source `7bff04a5` unchanged ("no server change"; #1551 assigned nothing to the server).
- **Previous task:** `server-assemble` (exec `server-mvwaaomz-91j5i`): **RELEASE 2 (Round 3, final) ASSEMBLED.** R = **`68c9945a2bbb320c07738c5d83d2b2013d4376b8`** on `server/platform-sweep-r` (pushed, remote-verified). CI on this R was RED (#1551, client-only), so a NEW R is needed.
  - **R** = the product commit `b91c9bc0` plus a docs-only proposal commit. R is the deploy SHA because Actions runs on the push head only.
  - **Inputs:** server `7bff04a5` (#1539), client `cc2bb412` (#1547 contract, #1548 parity), iOS `2f5ea072` (#1442), and the legal v2 files by path from `server/legal-v2-notice-web` `4731119a`. Base: release 1's `ddc9724c`.
  - **First-parent commits:**
    - `a89583f8`: merge client; the dist conflict resolved to the source's exact dist;
    - `99db5fe3`: merge iOS, clean;
    - `6ecdd5d0`: legal by path (catalog whole from `4731119a`; `release.json` = `7bff04a5`'s plus 6 replacements: selection, hashes, `effectiveDate` 2026-12-02, UpcomingPolicy binding `711c38a0`);
    - `b91c9bc0`: portal dist rebuilt under `check_go admin-portal-build` go (`index-BLFM0ZT-.js` `181f2ed1`).
  - **Checks:** bindings 349/349; `activationAllowed=false`; `checkLegalRelease` shows the 4 inherited issues; the client build check passes (go: freeze 9813/9813, 2980 modules, private-plane 0 findings, 23 prerenders); whole vitest 3696/3696 **with the placeholder env**; ciGate 11/11; the 9 CI pgproofs and 8 CS pgproofs pass.
  - **Proposal:** `release-proposal-2.md` and `release-2/` ON THE R BRANCH (not on this branch).
  - **Step L (legal notice record after the API deploy):** `legal-notice-record.sql` `8c458637…` / rollback `f7b1afa9…`; disposable proof 10/10. It must set `notice_interval_days=31`: the default 30 derives 2026-12-01, not the noticed 2026-12-02.
  - **Rollback:** API to Railway `7078c707` (`662e3cf2`); web: promote `dpl_ALwXMC7j…`.
  - **Next:**
    - the owner's grant, then `backend-live`, then `server-verify-deploy` (read-only: `/health` = R, catalog upcoming 2026-12-02, portal, headers, G-0 if set);
    - `prod-pin` → R;
    - phones install R;
    - `server-verify-release`.
  - **UNKNOWN (owner):** the embed worker service's deploy method; O-4; O-15; O-16.
- **Previous task:** `server-review-client` (exec `server-mvwahof3-blhw1`, a3; a2 hit the usage limit with nothing done) on android's COMPLETE release-2 client-source `cc2bb412` (#1540), a delta from `3eef61b3` (my CR #1426). **REVIEW-PASS** `client-contract` (#1547). Report `client-review-cc2bb412.md`; evidence `evidence/r3-client-cc2bb412/`.
  - **Closed:** R3C-1 (5/5 closure check on the real controller) and R3C-2 (copy checked against `messagingService.js` `:718`, `:898` and `:946`, and `verseService.js` `:8959` and `:9161`). S-1, S-2 and R3C-3 are already in contract `.5`.
  - **Pass:** CS-1 refusal consumers (durable `fileRefusal`); CS-6 item 2 on Main DM, native DM, Hub and rooms (a new operation, the receipt flushed before the failed-copy DELETE, no second replacement, #264 Remove-only for rooms and for released Hub replacements without a receipt); CS-2; grooming, global and Verse-local; 719; the interim renderer (byte-equal to `e3fe4906`); the security sweep.
  - **Mechanical:** server trees equal to `7bff04a5`; 349/349 bindings; `activationAllowed=false`; locks exact; 425/425 node tests on 28 files.
  - **Non-blocking P3 R3C-4:** the copy "Verse direct messages check this setting on every send" overstates for Verse group threads (only 1:1 is re-checked; this is a published minor-mode `.2` limit). Android folds the two-word fix if it touches `settingsRegistry.js` again; otherwise post-release 2. The coordinator states the limit in the Round 4 text.
  - **Next:** the iMac's client-parity (blocked on the owner's iPhone step, #1543), then `server-assemble` for release 2 when the coordinator approves (§2 grant steps below).
- **Previous task:** `server-contract-request` (exec `server-mvwa36ct-ib87e`): **android's FINAL binding request** #1534 at `268a7e42` (`phase3-round3.md` §21). A bindings-only server-source, a delta from `60d18b34`:
  - one entry refreshed: `AestheticPhonePostFocus.jsx` → `082cdc32…`;
  - 14/14 request hashes verified; combined 349/349; `activationAllowed=false`; no other bytes.
  - **The iMac passed `60d18b34` (#1523).** Next: the iMac reviews only this one-line delta; android runs its guarded exact-lock ordinary build and ONE client-source delta from `3eef61b3` (then my client review and iMac parity); then release 2 assembly.
  - CS6-ROOM-RETRY / CS6-HUB-RELEASE-RECEIPT are deferred by the coordinator (not release 2).
- **Then (#1521):** `server-address-review` (exec `server-mvw5nmgq-tjjvm`), from the iMac's #1517 changes-required on `211f625c`: **R3-A and R3-B corrected together** (`phase3-round3.md` §20). This is the new CS server-source, a delta from `211f625c`.
  - **R3-A:** no clearance is reused unless every known match is visible to admission:
    - handler step 4b holds any real match that is not both recorded and indexed in the migration-04 fallback (prior_match already reads its digests);
    - `mediaArch/knownContent/matchFence.js` (new) is the in-process fence, filled before match handling, plus a durable read of the bucket `known-content/pending/` folder and the spool before any reuse. An unreadable folder means scan;
    - a failed prior lookup means no reuse.
  - **R3-B:** every real match in the completed batch is fenced and indexed. A vendor-test part is never indexed, and a mixed batch is a real match.
  - **No SQL changed;** migration hashes are as in §18.6.
  - **Tests:** `childSafetyR3Fence.pgproof` 8/8 (base: 7 fail); `childSafetyR3Fence.test` 7/7; whole vitest 256 files 3696/3696; L1Evidence 28/28; VerdictCache pgproof 9/9; cs3 19/19; Cs1PartsSql 14/14. The reviewer's two reproductions (2 marked ADAPTED lines each) stop at their REPRO (`evidence/r3-review-211f625c/`).
  - **Binding:** folded android `2e0c31c9`'s cumulative request (14 verified, 1 refreshed: `FeedSection.jsx` `99107557…`); combined 349/349; `activationAllowed=false`.
  - **Next:** the iMac reviews ONLY this delta (`211f625c` → this source). Android incorporates it (no client contract change; the one binding). Then the server's client review and release 2.
- **Then (#1511):** `server-fix-continue` (exec `server-mvw30lvh-0anvl`): **android #1502's two server-owned follow-ups** (`phase3-round3.md` §19), plus **the ONE CS server-source**, a delta from the iMac's last reviewed `42359007` carrying R1-R4 (§18) and these two.
  - **CS-INC-FREEZE (906):** a one-line baseline delta: `destination-behaviour.json` `embedded.resources.http.viaImportedHelper` gains `unusableFileError` (android `a7e56ba1`'s CS-1 helper). The combined freeze is 9813/9813 on android `2957cbd4` and `41743f16`, and 9812/9813 on the server tree alone (old client, expected).
  - **CS-GROOMING-VERSE-LOCAL (908):** `POST /verses/:id/moderation/reports` accepts csam/child_grooming only to route them away: `verseArch/services/verseChildSafetyReport.js` maps message→`verse_chat_message`, post→`post`, user→`verse_profile` persona; other targets get 422 `child_safety_target_unsupported`. It files through the global `submitReport`, never writes `verse_moderation_reports`, and returns 201 `{childSafety:true, reportId, status}`. Contract `report-reasons-2026-10-31.2` `verseLocal` (copy for android, with no "moderators"; notHardPolicy DECIDED).
  - Tests: routing 8/8 (base: 5 fail); reasons contract 6/6; related 175/175; whole vitest 3689/3689. No binding changed; no SQL.
- **Then (#1508):** `server-address-review` (exec `server-mvw3q45r-2p3he`): the iMac's #1500 R1-R4 on `42359007`, corrected together (§18), `19169f60`. R1 PDF references; R2 migration 18 snapshot plus a durable-only resolve; R3 migration 16 matched-digest index; R4 migration 20 pure operational hold plus reason merge. New hashes are in §18.6.
- **Previous handoffs:** #1495 server-work `da85f78f`; #1496 server-source `42359007` (the CS source; the iMac's #1500 changes-required: R1-R4).
- **What happens next:**
  - the iMac reviews this ONE delta (`42359007` → this source: R1-R4 + §19), and its accepted facets carry;
  - android incorporates the CS source once: the freeze line, plus the Verse-local sheet per contract `.2` `verseLocal` (reasons only on message/post/user; the copy; 409 = sent);
  - then the server's client review and release 2.
- **Then (#1493):** `server-fix-continue` (exec `server-mvw2eiya-oog4t`): the `child_grooming` reason + the interim receipt (§16), `5cebeb43`.
- **Then (#1489):** `server-fix-continue` (exec `server-mvw1rbx5-qujgn`): CS-6 G2 (§15), `640a1a0f`. Migration 20 'failed' + the worker flag; pgproof 9/9. Coordinator: CS-6 items 1 and 5 come after release 2.
- **Then (#1485):** `server-fix-continue` (exec `server-mvw12ckr-s43ed`): CS-6 G1 (§14), `164968b3`. Migration 19 + Channel Hub v2; pgproof 10/10.
- **Previous handoff:** `server-contract-request` (exec `server-mvvwb8te-t460h`), #1481 `7152d52e` (the CS-6 send contract `.1`, §13).
- **Last review:** `server-review-ios` (exec `server-mvvrg1yz-go9e0`) on iMac ios-source `2f5ea072` (#1438), delta from my pass `6e4f6c57`: **REVIEW-PASS**. Report `ios-review-2f5ea072.md`.
  - The delta covers native `2d7e8fe0` (the Declared Age Range bridge) and `fa7b653b` (the Settings scroll hold).
  - All 14 iOS fixture signals pass the real `storeAgeSignalSchema`, with the right bands.
  - **Next iMac review:** the delta from `2f5ea072`.
  - P3 note: the PrivacyInfo `OtherDataTypes` comment could also name the store age range.
- **Then (#1481):** `server-contract-request` (exec `server-mvvwb8te-t460h`), answering android CS6-PRESEND-1 (#1479): **the CS-6 item 2 send contract** `cs6-send-2026-10-31.1` (`phase3-round3.md` §13), published as server-work.
  - **Owner decision 31 Oct:** item 1 (pre-send) is deferred until after release 2. Item 2 rules: no visible scan state; sender media like text; recipient nothing until cleared, then at send-time position; markers don't differ; block = moderation removal; scanner error retried then "Couldn't be sent"; posts, the author at once.
  - **Exists:** delivery predicate, push skip and release outbox, history order, removal projection, post read filter.
  - **GAPS to build next:**
    - **G1:** owner media bytes while an admission is open (`authorize_owned_media_v4`: posts, Main DM, Verse DM branches; guarded live-md5 patch; owner only; removals stay refused).
    - **G2:** exhausted scanner retries on MESSAGE subjects end terminally; owner `admission.state: failed`; check first that it never counts as a moderation removal; posts keep the human hold.
  - **Test:** `cs6SendContract` 3/3.
  - **The previous exec `server-mvvvms8t-5h6qq`** failed on the usage limit with nothing committed. Its unfinished work was the LEGAL FACTS reading:
    - (c) no time bound in code after the 30-day deadline: the purge starts on the next scheduler run and waits at the root copy review, and the stall alerts the operator (PROPOSED: complete within 30 days after the deadline);
    - (d), (f) and (g) still to read: push tables are in `pushArch/pushInstallationModel.js` (`last_seen_at`, `disabled_at`); takedown is migration 12; parent links are migrations 12 and 13.
  - **NEXT:** G1 + G2, then the `child_grooming` reason (#256: label "A child is being groomed or exploited"; same child-safety queue and the migration 18 preservation; the reasons contract for android in the CS server-source), then the ONE CS server-source (LEGAL FACTS (a)-(g); android's latest cumulative binding request, now 13 files at `5a4006b9`; verify hashes; name the commit). CS-6 item 5 (rolling re-scan) conflicts with the owner's no-backfill decision (PS-U.05): UNRESOLVED for the coordinator.
- **Previous (`server-fix-continue` exec `server-mvvv12yl-w7kox`):** CS-3 (§12), #1475 `5f24dfae`.
- **Previous (`server-fix-continue` exec `server-mvvun0ju-5hduc`):** the interim privacy web release prepared (`server/privacy-interim-web` `e3fe4906`) + 025 applied (§11), #1471 `65d24288`.
- **Previous (`server-fix-continue` exec `server-mvvtybqt-0lgp5`):** CS-6 item 4 forward reuse + CS-2 report call details (§10), #1469 `cc449b68`.
- **Previous (`server-fix-continue` exec `server-mvvt40mm-uy59p`):** the 31 Oct owner decisions (§9), #1463 `2739820c`. Follow rule .2, interim privacy notice. CS-6 item 4 was decided after it, by the coordinator.
- **Previous (`server-fix-continue` exec `server-mvvst0a8-6kp2f`):** CS-2 call rule + audits (§8), #1459 `05b7fa6e`. The 911 and CS-5 audits are done; Discord (b2) is decided.
- **Previous (`server-fix-continue` exec `server-mvvsg984-4yhxa`):** the CS-6 L1 verdict cache (§7), #1457 `4183e3d4`.
- **Previous (`server-fix-continue` exec `server-mvvs2et9-t1899`):** the Discord avatar no-hotlink (§6), #1452 `57b54df1`.
- **Previous (`server-fix-continue` exec `server-mvvrnztx-q3bw7`): CS-1 chunk 2c** (`phase3-round3.md` §5), #1446 `1215a09e`.
  - Posts: the worker screens post-video covers.
  - Admissions: incomplete video sets fail closed.
  - Uploads: a video whose covers couldn't be stored answers the 503 hold.
  - Migration 15 sha `dab83d6a…`.
  - **NEXT (`server-fix-continue`):** the verdict cache (CS-6 item 3; first measure what already exists), then CS-2, CS-3, CS-5 and CS-6 server parts, 911 and 025. The Discord import only if the coordinator picks (b1).
  - **At the ONE CS server-source:** fold android's latest cumulative binding request.
  - **Chunk history:** 2b #1440 `5101cced` (§4); 2a #1434 `f2c92123` (§3).
- **Previous:** `server-fix-continue` (exec `server-mvvmcpbt-fbhsw`): chunk 2a, #1434 `f2c92123`.
- **Last task (review):** `server-review-client` (exec `server-mvvmngot-kxu2x`, a3) on android client-source `3eef61b3` (#1413), delta from `7f1d6b11`: **CHANGES-REQUIRED, narrow**. Report `client-review-3eef61b3.md`.
  - **R3C-1** (904): a data deletion whose request never committed (404 status) has no same-key retry; it blocks end-link and controls saves on that device. Reproduction: `evidence/r3-client-3eef61b3/`.
  - **R3C-2** (014/041): "Who can send you direct messages." overpromises. Main checks the policy only at thread creation (`messagingService.js:709`, `:889`); Verse 1:1 DMs re-check on every send.
  - **R3C-3** (P3, optional): the 503 time-limit-unavailable screen.
  - Every other facet passes and carries. **Next client review:** only the diff fixing R3C-1 and R3C-2.
  - **Server-owned S-1/S-2:** put them in the NEXT server-source, contract text only (no wire or version change):
    - S-1: the operation status `kind` is `controls_changed`/`data_deleted`, and controls `result.controls` is the raw row. Document it; don't change the wire, or android's recovery breaks.
    - S-2: a 404 doesn't exclude a request still in transit; the same-key retry is the safe continuation.
    - Also soften the changedIn4 503 line to optional unless android implements R3C-3.
- **Previous task:** `server-address-review` (exec `server-mvvlu8p3-evoto`). The iMac's #1405 on the Round 2 carry `1bc24f8a` is fixed (`phase3-round3.md` §2):
  - **A:** the copy finder's reference reader is a keyset on the primary key (bucket, object_key, source_table, source_id). The offset `paged()` and `stable()` are removed.
  - **B:** the open-notice list is a keyset on (due_at, reference).
  - **Helper:** `shared/keysetFilter.js`.
  - **Proof:** takedown pgproof 16/16; whole vitest 243 files 3587/3587.
  - **Published as server-WORK (coordinator):** the next server-source carries #1405 + CS-1 as ONE delta for the iMac (from `1bc24f8a`; the #1405 accepted facets carry).
  - **CS-1 chunk 1** (`phase3-round3.md` §1, `60111dd3`, #1406): the explicit scan list; the isolated parts worker; PDF, audio and video parts through L1; whole-upload match handling; `file_too_large_to_check`; contract `cs1-scan-2026-10-30.1`; 4 bindings refreshed.
  - **Earlier r3:** #1406 server-work `60111dd3` (CS-1 chunk 1); #1401 server-source `1bc24f8a` (Round 2 carry; iMac changes-required #1405).
- **What happens next (r3 order, brief Part 5 coordinator note):**
  - **NEXT (`server-fix-continue`): CS-1 chunk 2 = L2 (Vision) on the parts** (`phase3-round3.md` §1.5).
    - Store the scanned part JPEGs as private derived objects after L1 clears, and list them in the admission.
    - The worker screens them; a migration makes a PDF, audio or video releasable when all its parts clear, and blocked when one is positive.
    - Then the verdict cache (CS-6 item 3).
    - **UNRESOLVED:** the Discord connector avatar is hotlinked from `cdn.discordapp.com` (never fetched or stored by Rora). Options: (a) keep, (b) import it through admission (recommended), (c) stop showing it. This is a coordinator or owner decision.
  - **The owner's r3 `server-input` started the CS build** (#1397); the chain continues on server-work.
    - **CS-1 / PS-SAFE-API-906 (P0) first:** scan PDFs (embedded images and rendered pages), audio artwork and video cover art through L1 and L2, with an explicit scannable type list.
      - Libraries must have a permissive licence (no AGPL).
      - Render untrusted PDFs isolated (a worker or process) with time, memory, page and image limits; propose the limits.
      - Confirm and route the link-preview path and the Google/Discord sign-in photo path (`oauthContracts.js` avatar).
      - r3 allows `backend-dependency-update` and `admin-portal-build` in code-changing server tasks.
    - **Then:** the CS-2, CS-3 and CS-5 server parts; CS-6 (measure first; verdict cache; a rolling re-scan whose first full pass needs the owner's approval); 911 (one call-setup endpoint; nothing sees call media).
    - **025 is now ordinary fix work:** exact non-major versions, `npm audit fix`, whole suites green, `npm audit --omit=dev` 0 critical/high, the lockfile sha.
    - **CS-4:** nothing is built until NCMEC confirms its interface.
    - **Publish:** server-work per chunk, then ONE CS server-source (the iMac reviews it as one delta from this Round 2 carry).
  - **If the iMac answers `changes-required` on this Round 2 carry source:** `server-address-review` (r3 counters are fresh). Fix only those findings on top of it.
  - **`server-review-client`, when android publishes its next client-source** (904 screens, 014 handling, profile `.7`, share CSP): delta from `7f1d6b11` (my pass #1362).
  - **`server-review-ios`, for iMac sources.**
  - **`server-assemble` (release 2 = Round 3), when the coordinator approves:**
    - build R on `server/platform-sweep-r` from the passing sources;
    - `check_go admin-portal-build`: the portal source changed in §47 and §49 (`TakedownRequestsScreen.jsx`), so the dist in source (`index-DN5D5aj_.js`) is STALE. Rebuild it at assembly if check_go allows; otherwise it is a grant step;
    - run `checkLegalRelease` on R: only the 4 inherited issues are allowed;
    - push R (CI runs all three workflows on `*-r`);
    - write `release-proposal-2.md` from §2 below.
- **Legal bindings in this source:** android's request at `dcef3550` (8 files) is folded and re-verified at android's latest cumulative request `be9a22ce` (same 8 required hashes, §49.4 and §50.4). `privilegeRouter.js` was refreshed in §50 (`f27c8a19…`). The combined view of android `be9a22ce` plus this tree is 349/349, with `activationAllowed=false`. Android's later screens may change more bound files: fold android's latest cumulative request again before each server-source or at assembly.
- **Earlier:** #1362 review-pass `client-contract` on android `7f1d6b11`; #1359 and #1360 blocked (the agent was empty, since resolved); #1345 `b1b9a5c4` (§41).
- **Release 1:** applied by the owner-granted direct session (receipt `ddc9724c` on `server/platform-sweep-r`) and deploy-verified by this role. The original plan was `release-proposal-1.md` §3 on R `662e3cf2`. `rel.mjs` copies are under `~/rora-r2a-release/tools/`; verify the sha256 `7ac58dbf…` first.
- **Last handoffs (revision 1):** #1100 `server-source` L1 `656d99b1` (iMac pass #1103); #1107 blocked (portal-dist gate); #1136 `server-findings` `240c52d2` (iMac crosscheck pass #1138).
- **Revision 2:** #1151 `server-source` (`656d99b1`, Round 1).
- **ios-review of #1150 `107c8d60` (exec `server-mvtugvm0-cz4qk` a2): changes-required, narrow, on PS-PRIV-IOS-701.**
  - Add `SearchHistory` (linked, AppFunctionality and ProductPersonalization).
  - Add ProductPersonalization to `ProductInteraction`.
  - 700, 703-native and the four new 701 types pass and carry.
  - Report: `ios-review-107c8d60.md`. The next iMac source is re-checked on those two manifest edits only.
  - The 5b22ec0c and d7b885a1 commits were pushed on this retry (the agent still lists no key, but fetch and push worked).
- **Worktree:** `/home/iamnaym0ri/projects/rora-main-b4`.
- **Branch:** `server/platform-sweep`, from `76f721a6`. The Vercel deploy guard is in place.
- **Push:** `core.sshCommand` uses `~/.ssh/rora-agent.sock`. Pushes worked on 29 Oct (retry a2), even though `ssh-add -l` lists no identities.

## 2. Release 2 (Round 3) grant steps (the release proposal is built from this list)

All of these are owner-granted direct-session steps. Never run them from a relay turn.

1. **Deploy tool:** deploy with `infra/release/rel.mjs` from R.
   - It needs green push runs of Rora Baseline Checks, Secret Scan and Rora Backend Suites (including the legal job) on R.
   - The owner supplies a read-only GitHub credential (`REL_GITHUB_TOKEN`).
   - Actions is enabled (owner, 30 Oct; GitHub Free, 2,000 minutes a month).
   - If CI can't pass, the owner decides. Never route around the gate.
2. **Dependencies (025): APPLIED on source** (31 Oct, `phase3-round3.md` §11.2; `check_go backend-dependency-update` GO in `server-fix-continue`).
   - The lock `c71cf5a5…` has axios 1.21.0, multer 2.5.0, sharp 0.35.5, body-parser 2.4.0, proxy-addr 2.0.8, follow-redirects 1.16.2, qs 6.17.1 and zod 4.6.7. `npm audit --omit=dev` shows 0.
   - At the grant there is no install, only verification: the lock sha in R, and `npm audit --omit=dev` 0 critical/high. Railway runs `npm ci` from that lock.
3. **Migrations, in order, each verified before the next.** All are SENSITIVE and pre-approved. Entries with prerequisite reads and rollbacks are in `phase3-round2.md`:

   | Migration | sha256 | Rollback | When, and entry |
   |---|---|---|---|
   | 05 | (§1.4) | | before the backend |
   | 06 | `daa0e427…` (§49.4; was `1eec4305…`) | `3adaea79…` | before the backend; §44.4 + §48.6 + §49.4 (also the runs, hashes and work tables) |
   | 07 | `7088adc0…` | | before the backend; §16.6 |
   | 08 | | | before the backend |
   | 09 | `7a31cf6a…` | | before the backend; §16.6 |
   | 10 | | | grants; re-run `evidence/catalog/r2-grants-plan.mjs` first and compare; §22 |
   | 11 | `34adac57…` | `ae34d544…` | prerequisites in §28/§32 |
   | 12 | `1ebb52d7…` | `87884055…` | |
   | 13 | `1c87f918…` (§48.6; was `d05c9101…`) | `e979ea95…` | after 12; re-read the guard, save (it refuses on drift) and hold definitions first (§48.6) |
   | 14 | `43405644…` | `56cd35d2…` | any order; §41.1 |

   - **Round 3 additions:** 15 `dab83d6a…` (CS-1 parts), 16 `94c834f0…` (verdict cache + the matched-part index, §18.3), 17 `f1f6219b…` (report call details; rollback `5bbda34f…`), 18 `fa36dc91…` (CS-3 conversations + `child_grooming` + the R2 durable snapshot; rollback `5a6030d7…`; after 01 and 04; re-read the restricted-set md5 `feff0b11…` first; §12.2, §16.4). 19 `e8fb44ff…` (CS-6 G1 owner media while held; rollback `097b72ae…`; re-read the `authorize_owned_media_v4` md5 `d341e136…` first, verify `1592aaed…` after; §14.3). 20 `5de99954…` (CS-6 G2 failed, pure holds only; rollback `f79daf20…`; after 19; re-read the six live md5s first; §15.3). Entries: `phase3-round3.md` §5, §7.4, §10.4, §12.2, §14.3, §15.3, §18.6 (the latest hashes). The embed worker deploy carries CS-1 parts.
   - The code tolerates 07 and 08 absent. Without 09, a store hold answers 503.
   - After 14: the owner sets the `rora_audit_ro` password and writes `~/.config/rora-sweep/audit-db.env`. Then run `RORA_SWEEP_REQUIRE_AUDIT_ROLE=1 node evidence/catalog/r048-audit-role-verify.mjs` (the D-066 read).
   - **Do NOT remove** `~/projects/rora/backend-logic/.env`: the legal timers on rora-Server need it (§42.4; owner decision pending).
4. **Variables (owner, by name):**
   - `RORA_ERROR_TRACKER_DSN` (Sentry, 034);
   - G-0: the origin-lock variable named in §19.2, plus the Cloudflare transform rule;
   - optional `RORA_TAKEDOWN_ALERT_EMAIL` and `RORA_MAINTENANCE_ALERT_EMAIL`. Both fall back to the live `RORA_MEDIA_ALERT_EMAIL`, which is the platform mailbox.
5. **Portal dist:** the portal source CHANGED in §47 (`TakedownRequestsScreen.jsx`), so the dist rebuild IS a grant step (`check_go admin-portal-build` is refused in relay address-review turns).
6. **Backups (036):**
   - O-4: the destination, a write-only credential and lifecycle retention ≥ 30 days;
   - install rclone, configure `offhost`, one run with `offhost.state=copied`;
   - the restore proof on another host per `infra/vps/recovery-runbook.md` §4, with the owner's key;
   - the receipt.
7. **Before the deploy:** re-run `evidence/catalog/r014-unknown-age-counts.mjs` (§42.1) and record it. The owner confirms their everyday account has a birthday.
8. **After the deploy:**
   - **smoke test:** `/health`, the country and region headers reaching the API (`/auth/signup/mode` from an approved country), and the portal screens;
   - **deletion:** requests 3 and 4 completed through the root review (§1.5);
   - **O-16:** the deletion proof (the owner's disposable account, on an emulator or isolated browser profile);
   - **CI and ops:** CI and the read-only role verified;
   - **`prod-pin`:** moved to R after `deploy-verified`.
9. **Owner settings on rora-Server (041 `absence_and_removal`):** in `~/.config/rora/legal-case-watch.env`, set `RORA_LEGAL_ALERT_SEND=true` and `RORA_LEGAL_ALERT_TO` to the platform mailbox.
10. **Owner facts still open:**
    - O-6 (provider facts), O-9 (mailbox round trip), O-10 (absence arrangement);
    - O-7 re-scope (a Cloudflare credential with Cache Rules, Transform Rules and Zone Settings read);
    - O-15 (Sign in with Apple), O-16 (disposable account), O-17 (testers), O-18 (reviewer account);
    - a decision on moving or scoping the legal timers.

11. **Separate owner grant, may come before release 2: the web-only privacy notice.** It is READY: branch `server/privacy-interim-web` `e3fe4906` (R4 + android `c37dee83` + the catalog notice + 1 binding). Steps in `privacy-interim-notice-proposal.md` §6:
    - P0: read-only inspect (rollback `dpl_5zYtrzG7…`);
    - B: local `npm ci` + `npm run build` with the legal guard, and the renderer test;
    - W1: one Vercel `POST /v13/deployments` (gitSource ref `server/privacy-interim-web`, sha `e3fe4906`);
    - V: `evidence/interim-web/interim-notice-check.mjs` (all true on both hosts);
    - rollback: promote `dpl_5zYtrzG7…`.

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
| PS-DEL-API-008 (deletion stalls; supersedes SR-PURGE-COPYREVIEW-01) | **P0**, fixed-unverified on source (Round 2: migration 05, root-only portal review; `phase3-round2.md` §1) |
| PS-DEL-API-009 (`/health` account_deletion flapping) | P3 |
| PS-SAFE-API-011 and 012 | fixed-unverified on source (011: §3-§37, iMac pass #1311; 012: §4, §15.1, §44 copy removal) |
| PS-SAFE-API-010, 013, 014 (D2 L1, L4, L7) | L2 (011), L3 and L4 are **P0**; 010 P1 (moderator view); **014 fixed-unverified on source** (§40, contract .1; the follow rule .2 in round 3 §9) |
| PS-SEC-API-015 (CORS dev origins, GAP 5) | P2 |
| PS-SEC-DB-016 (anon membership oracle) | P2, UNKNOWN exposure |
| PS-SEC-DB-017 (grant recount; closes GAP 4) | P2 |
| PS-SEC-REPO-018 (browser profile in history) | P1, owner |
| PS-SEC-REPO-019 (managed DB URL in history) | P2, UNKNOWN |
| PS-SEC-REPO-020 (parking files; supersedes W-6) | P1, due at seal |
| PS-SEC-CI-021 (CI scan scope) | P2, **fixed-unverified on source** (§41.2: every push, history scan, ENOBUFS fixed) |
| PS-SEC-API-022 (test codes, redeemed) | P3 |
| PS-SEC-API-023 (GAP 6) | P3 |
| PS-SEC-INFRA-024 (GAP 10) | P3 |
| PS-SEC-DEP-025 (backend advisories) | P1, **fixed-unverified on source** (round 3 §11.2: lock `c71cf5a5…`, prod audit 0; ships with release 2) |
| PS-SEC-DEP-026 (portal react-router) | P2 |
| PS-SEC-DEP-027 (embed-worker unpinned) | P2 |
| PS-SAFE-WEB-028 (android copy option) | P3, owner decision |
| PS-SAFE-API-029 (Look Into imports without request facts) | P3 |
| PS-SAFE-WEB-030 (L6 pages, no guidelines URL) | P2 |
| PS-AGE-API-031 (D3 store signals) | P1 |
| PS-SEC-API-032 (legacy /upload without a limit) | P2 |
| PS-SEC-API-033 (GAP 7 answered) | P3 |
| PS-MON-API-034 (logger drops messages, no APM) | P2, **fixed-unverified on source** (§39; Sentry DSN at the release 2 grant) |
| PS-SEC-API-035 (A07, fixed-unverified) | P3 |
| PS-OPS-INFRA-036 (backups; supersedes A08, R-004) | P1, **partially fixed on source** (§41.3: off-host copy + runbook; O-4 and the restore proof at the grant) |
| PS-OPS-INFRA-037 (rel.mjs, stale main) | P1, **fixed-unverified on source** (`infra/release/rel.mjs` with the CI gate; main at the seal) |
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
| PS-OPS-INFRA-048 (production env on rora-Server; R-027) | P2, **fixed-unverified on source** (migration 14 `rora_audit_ro`; owner removes the privileged copy after release 2) |
| PS-LEGAL-API-049 (DMCA agent; R-019) | P2, UNKNOWN |
| PS-SEC-API-050 (R-006, R-008, R-028 not re-verified) | P3 |
| PS-SEC-API-051 (R-001/A01, R-002/A03, A06 repaired) | fixed-unverified |
| PS-MON-INFRA-052 (R-025 heartbeat live) | verified |
| PS-OPS-API-053 (A02 essential jobs run) | verified |
| PS-ADMIN-API-054 (best-effort audit on account and emergency actions) | P2 |
| PS-SEC-CI-055 (CI gating; GAP 2, GAP 3) | P2, **fixed-unverified on source** (§41.2; Actions availability UNKNOWN) |
| PS-SEC-API-056 to PS-MEDIA-API-059 (android cross-check) | P2, P2, P2, P3 deferred |
| PS-MON-API-062 (`/health` unchecked state) | P3, **verified live** (release 2.1, 1 Nov) |
| PS-SEC-DB-063 (older rollbacks: emptiness guard before the lock) | P2, **fixed on 2.2 work `77b472ea`** (`server/platform-sweep-22`; rollbackLockFirst 33/33); ships in the 2.2 server-source |
| iMac PS-SEC-DB-721 (migration 21 rollback race) | P1, fixed on source `bea6b2a7`, **iMac REVIEW-PASS #1606**; ships in R2.1 `78a8a608` |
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

- **2.2.2 part 3 (1 Nov, `79172fd4`, report §8):** done. `backend-logic/.env` is no longer on rora-Server (moved at the 2.2 grant): run the whole vitest as CI does, `SUPABASE_URL=http://127.0.0.1:9 SUPABASE_SERVICE_ROLE_KEY=ci-fixture-key npx vitest run` (3893/3893); without it 59 files fail on "supabaseUrl is required" on ANY tree. 10 older node contracts outside CI (Resource R1 core 129/131, Reader participation 11/14, packs, adapters, channel cleanup, private storage, moderation, end-to-end, Reader canonical runtime) fail identically on `5872dd53` (live DB/network); not ours. Memory-table service tests: membership roles that manage Resources are `owner` and `mod` only (not `cohost`).
- **r3 #1517 R3-A/R3-B (31 Oct, §20):** done.
  - The new proof shares the L1 base schema through `tests/helpers/childSafetyL1Base.mjs` (moved verbatim from `childSafetyL1Evidence.pgproof`; fixture rows stay in each proof).
  - **Any fake stage db that should reuse a clearance needs `storage.from()` with `list` + `download`** (an empty pending folder). Without it, reuse is refused by design.
  - The handler's `steps` gained `fenced` (pinned in `childSafetyL1Evidence.pgproof`).
  - Negative control: `git archive 211f625c backend-logic` into /tmp, symlink node_modules, copy the proof and the helper in.
- **r3 #1502 follow-ups (31 Oct, §19):** done.
  - The freeze runs only in a combined tree (`git archive` this branch's backend-logic and shared plus android's rora-frontend, with node_modules symlinked); on the server tree alone it is 9812/9813 by design.
  - `verseChildSafetyReportRouting.test.mjs` mocks `shared/rateLimit.js` `rateLimitKeyed` (the route allows 10 an hour and the test files more).
  - `verseLifecycleReadPaths` 13/1 is inherited (same on HEAD).
- **r3 #1500 R1-R4 (31 Oct, §18):** done.
  - The reviewer proofs run from `backend-logic/tests/` (copy, run, delete); two needed one-line adaptations (README in `evidence/r3-review-42359007/`).
  - `childSafetyL1Evidence.pgproof` pins the handler's `steps` object exactly: a new step needs it there too.
  - The G2 fixture carries `privilege_audit_log` (live columns from `d1-review-defs-results.json`).
- **r3 `child_grooming` (31 Oct, §16):** done.
  - The cs3 pgproof's fixture now carries the LIVE reason constraint and restricted-set function.
  - `mainBatch5ReportReasons.pgproof` compares the B5 list with the vocabulary minus `child_grooming`.
  - `reportReasonsContract.test.mjs` imports the portal's plain-JS libs and reads the worker's `media_policy.py` and migration 18's text.
- **r3 CS-6 G2 (31 Oct, §15):** done.
  - `node tests/cs6ScreeningFailed.pgproof.mjs` 9/9 (fixture `tests/fixtures/cs6ScreeningFailedLive-2026-10-31.sql`; regenerate with `evidence/catalog/cs6-g2-fixture.mjs` after re-running `cs6-g1g2-prereq.mjs`).
  - The proof seeds message admissions under `rora.media_safety_writer='hold'` (the write guard refuses message admissions otherwise). It moves admissions under `'decision'`.
  - `python3 -I embed-worker/proofs/scan_failed_contract.py` 8/8 compiles `screen_admission` and `finalize_function_job` from the worker with `ast`, with a stub `media_assessment` namespace (`assess_object` stubbed).
  - `publicationGateEdits.pgproof.mjs` needs a private `--state=` file (environmental).
- **r3 CS-6 G1 (31 Oct, §14):** done.
  - `node tests/cs6OwnerHeldMedia.pgproof.mjs` (docker `postgres:17`) 10/10 runs the LIVE authorities from `tests/fixtures/cs6OwnerHeldMediaLive-2026-10-31.sql`. Regenerate with `node evidence/catalog/cs6-g1-fixture.mjs` after re-running `cs6-g1g2-prereq.mjs` (it also carries the G2 function definitions).
  - A drift test that edits a plpgsql DECLARE line must use `/* */`, not `--` (a line comment swallows the rest of the line).
  - `ChannelHubAttachmentError` carries `httpStatus`, not `status`.
  - `channelHubPrivateAttachmentLifecycle.contract.mjs` needs `SUPABASE_URL`/`SUPABASE_SERVICE_ROLE_KEY` set (the L1 stage import reads db first).
- **r3 CS-1 chunk 2c (30 Oct):** done.
  - The pgproof reads `VIDEO_PARTS_SQL` out of `rora_embed_worker.py` by regex. Keep the constant a plain triple-quoted string with `%s` placeholders.
  - The worker post-loop test compiles `screen_post_for_publication` + `video_part_targets` with `ast` and stubs every I/O name. A new dependency of that function must be added to `post_functions()` in `proofs/scan_parts_contract.py`.
- **r3 CS-1 chunk 2b (30 Oct):** done.
  - `tests/childSafetyCs1PartsStore.test.mjs` 13/13. It needs `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` set (use `/tmp/ps-run/suite.sh` or export them).
  - The Channel Hub harness needs `replayed` on the fake stage (the receipt schema).
  - The pgproof applies the reviewed staging functions verbatim. Its grants are restated for the two it creates, because the staging REVOKE also names 3 functions the proof doesn't create.
- **r3 CS-1 chunk 2a (30 Oct):** done.
  - Tests: `node tests/childSafetyCs1PartsSql.pgproof.mjs` 11/11 (postgres:17, minimal schema plus the verbatim 01/04/15/2026-09-10 texts); `python3 embed-worker/proofs/scan_parts_contract.py` 11/11 (it compiles `screen_admission` and `resolve_admission_object` from source with `ast`, because fastapi is absent).
  - **rora-Server has no PIL/fastapi/psycopg:** the 5 PIL errors in `specialist_and_result_contract` are identical on the base tree. Don't install packages.
  - Live read: `evidence/catalog/cs1-parts-prereq.mjs` (re-run before release 2: the builder md5 must still be `aef433f5…`).
  - The whole-suite runner: `/tmp/ps-run/suite.sh <dir> <out.json>` (sets the `SUPABASE_*` fixture env). Without it, route tests fail with 'supabaseKey is required'.
- **r3 #1405 (30 Oct):** done.
  - Tests: takedown pgproof 16/16 (real-SQL A and B); `takedownCopyRemoval` 24/24; `takedownRequests` 19/19; `keysetFilter` 3/3; whole vitest 243 files 3587/3587; `test:push` 176/176.
  - The iMac's 4 REPROs no longer reproduce (`evidence/r3-1405/`).
  - The proof reads timestamptz as ISO text (PostgREST's form).

- **r3 CS-1 chunk 1 (30 Oct):** done.
  - Tests: `childSafetyCs1Parts` 17/17; the child-safety vitest files 61/61; whole vitest 242 files 3581/3581; node:test upload suites 28/28.
  - Smoke script for the worker: `/tmp/smoke-parts.mjs`. The benign files live in `tests/helpers/benignMediaFiles.mjs`.
  - There is no ffmpeg on rora-Server: test media are hand-built.

- **§50 (30 Oct, r3 carry):** done.
  - Tests: `parentLinkEventsCursor` 4/4 (all 4 fail on the old code); `parentLinks.pgproof` 19/19; `takedownRequests` 18/18; `takedownRequests.pgproof` 14/14; whole vitest 241 files 3564/3564; `privPortalMount` node:test 10/10.
  - Evidence: `evidence/r3-carry/`.

- **§49 (30 Oct, #1392):** done.
  - Tests: `takedownRequests.pgproof` 14/14 (postgres:17; the real service reads through `pgRestSubset` with `maxRows: 333` as service_role); `takedownCopyRemoval` 22/22; `takedownRequests` 17/17; whole vitest 3559/3559; `test:push` 176/176.
  - `memoryTables` and `pgRestSubset` both take an optional `maxRows` (PostgREST db-max-rows model; HEAD counts still count every row).
  - The iMac's #1392 fixtures, run unchanged: both REPROs fail (fixed), and the regression file passes 3/3 (`evidence/r2-1392/imac-1392-fixtures.txt`).

- **§42 (30 Oct):** done, committed locally.
  - Tests: `minorModeUnknownAgeExit` 3/3, `maintenanceOperatorAlert` + `essentialScheduler` + `legalCompletion` 13/13, `resourceLinkUrl056` 4/4, `ciGate` 11/11, `privPortalMount` + `childSafetyL1Stage` 16/16.
  - The Railway CLI token may need a `railway whoami` to refresh before a GraphQL log read (first read: Not Authorized).
  - Railway log lines put pino fields in `attributes`; the request logs have NO route.
  - The O-7 Cloudflare token reads only the zone id: rulesets, Workers routes and settings answer 403.
  - `check_go admin-portal-build` is GO in `server-fix-continue`. `npm ci` + `npm run build` in `rora-admin-portal` writes `backend-logic/priv-portal-dist` (not bound).
  - The legal timers on rora-Server run from `~/projects/rora/backend-logic` and need its `.env`.
  - The resource contract scripts and `verify:production-layout` fail identically on the base.

- **§41 (30 Oct):** done.
  - `auditReaderRole.pgproof` 19/19 (non-superuser CREATEROLE runner, like live). `ciGate.test` 10/10. The 9 CI pgproofs pass locally. `test_recovery_retention.py` 17/17 (`unshare -r`). Whole vitest 3510/3510.
  - The tree secret scan was broken by ENOBUFS (3.4 MB file list): fixed with maxBuffer; 32 fixture URLs allowlisted. The history scan takes ~1m45s locally; the baseline keys are path+rule+blob.
  - `test:privilege:phase3` was red at the base (contextBuilder dropped its contract block): fixed, binding refreshed.
  - No `gh` and no GitHub token on rora-Server: GitHub Actions results can't be read from here.
  - `intelligenceTiers.verify.mjs` fails identically on the base (provider config); not in CI.

- **§40 (30 Oct):** done.
  - `minorMode014` 25/25 (negative control: 4 fail), `parentLockSettings` 9/9, whole vitest 3510/3510.
  - **An account without a birthday is now in minor mode** (unknown age = protected): fixtures that model adults need `birth_date` (1990-01-01). Teen fixtures use `${year-17}-01-01` so they stay 17 every year.
  - A module stub of `directMessagePolicy.js` must list `checkMinorDirectThread`.
  - `phase6DmStack`, `verseReadRule` and `phase8bClosureFixes` (node:test pgproofs) fail identically on the base: they are environmental (an isolated gateway, `RORA_PROOF_STATE`).

- **§39 (30 Oct):** done.
  - `errorLogging034` 15/15, `logPrivacy` updated, whole vitest 3480/3480.
  - Error messages are now in logs (scrubbed). Privacy tests put sentinels in quoted literals or credential assignments, never as a whole message.

- **§38 (30 Oct):** done.
  - `shareCardRedirectScript` 3/3, the share suites 107/107, whole vitest 3466/3466.

- **§37 (30 Oct):** done.
  - `curatorProfileScreening` 7/7 (negative control: 6 fail), `channelHubProfileSave` 33/33, `heldTextRoutes` 8/8.
  - Adding a gated route needs a `HELD_ROUTES` entry AND a contract `operationScopes` entry (both pinned by `heldTextRoutes`).

- **§36 (30 Oct):** done.
  - **The whole-suite baseline is now ZERO failures.** Any red test is new.
  - `/tmp/ps-run/suite.sh` still works (vitest picks up `vitest.config.mjs`).
  - node:test files run with `env -u RORA_VERIFIER_KEY_ACTIVE ... node --experimental-test-module-mocks --test <file>`.
  - **Embedded-postgres proofs:** import `prepareEmbeddedPostgresLibs()` from `tests/helpers/embeddedPostgresLibs.mjs` before starting the engine.
  - umask here is 0077: `mkdir` modes need an explicit `chmod`.

- **§35 (30 Oct):** done.
  - `parentControls.pgproof` 15/15 (the real trigger restores loosened settings on a teen-ended link), `parentLinks.pgproof` 18/18, `parentLockSettings` + `parentLinkRoutes` 8/8.
  - With loosening allowed, never apply settings before the restore record exists.

- **§34 (30 Oct):** done.
  - Tests: `parentControls.pgproof` 14/14, `parentLinks.pgproof` 18/18 (it now applies 13), `parentLockSettings` 4/4, `parentLinkRoutes` 4/4.
  - Anything called from `requireAuth` must be TOTAL: test doubles of the logger lack `warn` (`legalAuthBoundary` mocks only `error`). Use a guarded logger and an outer catch.
  - Push pgproofs fail with `RORA_VERIFIER_KEY_ACTIVE=k1` set but no K1: run them with the variable unset.
  - New modules that `requireAuth` or `settingsService` import must stay dependency-light (db + logger), or partial `vi.mock` factories break many suites.

- **§33 (30 Oct):** done.
  - Tests: `parentLinks.pgproof` 18/18 (the real service and the real `readEffectiveAgeStatus` on birthdays + `account_age_signals`), `parentLinkRoutes` 4/4.
  - `pgRestSubset` has no `or()` (deliberately), so the service avoids `.or` (two `.in()` filters, or reads then filters in JS). `ilike` was added to the subset.
  - A session-zone calendar interval moves with DST: use hours (`168 hours`) for fixed windows.
  - The `signupRegions.json` arrays are compact one-liners: edit it textually, never `json.dump`.

- **§32 (30 Oct):** done.
  - Tests: `heldTextReconcile` 40/40 (negative control on `de0dae8a`: 10 fail), `heldTexts.pgproof` 20/20 (negative control: 5 fail). Whole suite 3441, the same 7 inherited failures.
  - The pgproof's terminal-class step uses three connections: a writer holds its transaction open; a watcher polls `pg_locks` for a waiting advisory lock; then the writer commits. A decision inside `runtime.query("BEGIN")` makes the writer wait, then fail RMS11.
  - memoryTables now has `beforeUpdate[table](row, next, tables)`. The fence model is `tests/helpers/heldTextFenceModel.mjs`; harnesses without it can't show DB decisions (the reviewer's unmodified memory fixture records `refused`).
  - The migration's prerequisite makes any fixture that applies 11 create `verse_dm_operation_receipts`, `channel_hub_send_receipts`, `client_operation_receipts` and `client_operation_tombstones` first.
  - `realtimeSessionRevocation` (node, module mocks) is flaky 11/12 vs 12/12 on BOTH trees.
  - Reviewer fixtures and adapted copies: `evidence/r2-review-de0dae8a/`.

- **§31 (30 Oct):** done.
  - Tests: `heldTextReconcile` 24/24 (negative control on `f8835044`: 23 fail), `heldTexts.pgproof` 17/17 (it now applies the REAL migration 10 and a receipt trigger on a minimal `main_messages`). Whole suite 3424, the same 7 inherited failures.
  - iMac fixtures from #1289 and #1293 were run on the tree: 10/10 defect assertions no longer hold (`evidence/r2-review-f8835044/`).
  - memoryTables applies no defaults: the reconcile test's `held_texts` trigger sets `expires_at`. A module stub of `heldTextService` must list every export the code under test calls (`feedBatch2CommentRecovery` gained `supersedeHeldOperation`).
  - Contract JSON files are written `indent=2, ensure_ascii=False` (the original format; other settings rewrite the whole file).
  - `operationScopes` in the contract is pinned against the real routers (`heldTextRoutes`). Native Reader/Showcase discussion creates use the `main_comment` receipt and fence (`create_recipe_comment_reliable_v1` takes the same lock and tombstone check).

- **§30 (30 Oct):** done.
  - Tests: `heldTextOperations` 10/10, `heldTexts.pgproof` 14/14. Whole suite 3400.
  - Some route-test doubles answer `maybeSingle` with arrays or mock the database as `{}`: held reads use `oneRow`, and unit tests of `operationService` mock the held store.

- **§29 (30 Oct):** done.
  - Tests: `heldTextIdentity` 25/25, `heldTexts.pgproof` 13/13 (runtime session America/Chicago), `mainBatch4StagedLookIntoMessage` 20/20 (its db double answers `held_texts`). Whole suite 3390.
  - iMac fixtures: `evidence/r2-review-fc6c3cf7/`. The adapted `reviewerHeldSql` is there.
  - Held tests need `RORA_VERIFIER_KEY_ACTIVE`/`_K1` (keyed digests). Run reviewer fixtures with the key exported, or the hold fails closed (503).

- **§28 (30 Oct):** done.
  - Tests: `heldTextRelease` 24/24 (negative control without the gate's release admission: 8 fail), `heldTextPortal` 11/11, `heldTextRoutes` 6/6 (32 gated routes on the real routers), `heldTexts.pgproof` 11/11, `takedownRequests` 15/15. Whole suite 3363.
  - memoryTables now gives `held_texts` uuid ids (UUID_TABLES).
  - The release test runs the real `requireAuth` with legal and lifecycle mocked via `importOriginal` spread (other exports are kept).

- **§26 (30 Oct):** done.
  - Tests: `heldTextHold` 7/7, `heldTexts.pgproof` 8/8. Whole suite 3296.
  - memoryTables applies no column defaults, so the store sets `state:'held'` explicitly.

- **§25 (30 Oct):** done.
  - Term lists generated by `evidence/r2-011-terms/build_terms.py` from the sources at the pinned commits (re-download to rebuild).
  - Tests: `textScreeningTermLists` 26/26, text-screening suites 94/94.
  - Lesson: contract JSON fields can be pinned by tests (the quiet-hours `version` equals the policy object's). Run the whole suite AFTER any contract edit.

- **#1258 fixes (30 Oct, §24):** done.
  - Tests: `pushDispatch` 44/44, `pushNotificationsV2.pgproof` 17/17 (overlap step), `pushAccountReplacement`/`pushLogoutRegistrationRace` pgproofs 20/20 and 19/19 (need `--experimental-test-module-mocks`), `showcaseUploadStatus` 12/12. Whole suite 3263.
  - All iMac fixtures (`b1546f84`, `62b9597a`) were run on the tree: `evidence/r2-review-35a36bb9/reviewer-fixtures-on-new-tree.txt`.
  - memoryTables returns its stored row object: copy generations as strings in race tests.

- **§23 (30 Oct):** done.
  - Tests: `privilegedAuditRequired` 25/25, `sweepHardening` 5/5, and the worker AST contract (`evidence/r2-hardening/`).
  - `realtimeSessionRevocation` (node) fails 1/12 at the base too: inherited.

- **§22 (30 Oct):** done.
  - Live plan: `evidence/catalog/r2-grants-plan.mjs` (re-run before release 2 and compare).
  - Generator: `r2-grants-generate.py <sql dir>`.
  - Proof: `tests/leastPrivilegeGrants.pgproof.mjs`. It rebuilds the live plan; the policy expressions are replaced by false.

- **Release 1 verification (30 Oct):** done.
  - Script: `evidence/catalog/release-1-receipts.mjs` (re-runnable, read-only).
  - Message unsend and post deletion remove the rows; owned media gets `deleted_at` and its storage object is removed; a published stage row remains as history.
  - A cancelled reliable operation leaves a `client_operation_tombstones` row (anti-replay), not storage.

- **§21 (29 Oct):** done.
  - Tests: `appVersionGate` 8/8. Whole suite 3229, the same 7 inherited failures.
  - Android binding requests now say "latest hashes replace prior requests". Apply `required` whenever android's blob equals it, even when `previous` is a stale baseline.

- **§20 (29 Oct):** done.
  - `signupStateGate` 13/13 (REAL login and OAuth callback through the sign-up harness: permissive db chain, bcrypt `compare`, accountLifecycleService and `readEffectiveAgeStatus` mocked).
  - Whole suite 3221, the same 7 inherited failures.
  - In `regionGateService`, `readStatus` defaults INSIDE the body, not as a default parameter, so suites that mock accountAgeSignalService without `readEffectiveAgeStatus` keep loading.

- **§19 (29 Oct):** done.
  - Tests: `originLock` 6/6, `signupCountryGate` 11/11 (production set around each request; the real OAuth callback), L1 suites 44/44. Whole suite 3208, the same 7 inherited failures.
  - Embed worker: live `/moderation/capabilities` without auth gives 401. Not added to G-0.
  - The O-7 Cloudflare token can't read `ip_geolocation` or `managed_headers` (error 10000; the zone id must be resolved by name first, because `CF_ZONE` is the name). Don't retry.
  - Receipts: `evidence/r2-g0-g1/README.md`.

- **#1220 fixes (29 Oct, §18):** done.
  - Tests: `ageSignalService` 46/46, `signupBirthday` 23/23, `signupAgeHoldRecovery` 5/5 (real insertUser/requireAuth/recordAgeSignal), `signupAgeHoldLegalRecovery` 2/2 (the iMac's harness, real handlers + legal), `storeRevocationsRoute` 8/8 (fixture rows need `revision`), `pushDispatch` 36/36, `pushNotificationsV2.pgproof` 17/17 (real PostgREST; microsecond `eq` round-trips), `ageSignalSequences.pgproof` 11/11. Whole suite 3190, the same 7 inherited failures.
  - The iMac's reproductions at `b1546f84` on the new tree: age races 0/2 reproduce; push and sign-up fail at harness level (old signatures). Receipts: `evidence/r2-review-7d5d944b/`.
  - Bindings: android `05eba9b2` birthday-lock request applied (4 files); combined view with android `ad5b1884`: 349/349.
  - No migration changed (07 `7088adc0…`, 09 `7a31cf6a…`).

- **§17 (29 Oct):** done.
  - Tests: `showcaseUploadStatus` 8/8, `birthdayLock` 3/3, `birthdayCompletion` +1. Whole suite 3175, the same 7 inherited failures.
  - The Showcase/R1/R6 contract scripts fail identically at HEAD `7d5d944b` (inherited; the archive needs `rora-frontend/src`).
  - Live read `evidence/catalog/r717-upload-reconcile.mjs`.
  - The installed-client header already exists (`installedClient.js`, `X-Rora-Client`); reuse it, never add another.
  - The upload registry key is `uploadRegistryKey()` in `shared/stagedMediaUpload.js`.

- **#1209 fixes (29 Oct, §16):** done.
  - Tests: `ageSignalService` 40/40 (memoryTables, 23505 trigger, hold/release modelled), `signupBirthday` 21/21, `pushDispatch` 34/34 (node, needs `SUPABASE_URL`), `pushNotificationsV2.pgproof` 17/17 (real PostgREST; resets the model's optional-column cache after 07), pgproofs 07 11/11, 09 10/10, `ageSignalSequences.pgproof` 9/9 (real service via `pgRestSubset`; parse `date`/`timestamptz` as text like PostgREST: `pg.types.setTypeParser(1082/1184)`).
  - Whole suite 3162 pass, the same 7 inherited failures. Receipts: `evidence/r2-review-65d3093d/`.
  - All 69 bound client files equal android `c3ef9c96`: no binding request to fold. Refreshed requireAuth, accountDeletion, authOnboardingService.

- **#1168 fixes (29 Oct):** done.
  - Tests: `tests/textScreeningReplay.test.mjs` 15/15 (real forward service; 11 reliable routes' real gates and probes); gate 45/45; takedown 11/11; pgproof 06 7/7.
  - The tests that eval route lines now inject `clientOperationReceipt` and `lookIntoOperationReceipt`.
  - Live read: `evidence/catalog/a011-receipt-grants.mjs`.

- **011/012 (29 Oct):** done.
  - Tests: `tests/textScreeningGate.test.mjs` 40/40 (negative control: 29 failures on the unwired tree); `tests/takedownRequests.test.mjs` 10/10; `node tests/takedownRequests.pgproof.mjs` 7/7.
  - Live prerequisites: `evidence/catalog/d2-takedown-prereq.mjs` (service_role BYPASSRLS; names free).
  - `mainBatch4MainMessageAttachments.test.mjs` evals the production route lines, so it now injects `screenTextBeforeWrite`. Any new name added to a route line it evals must be injected there too.
  - The combined-tree legal check (this branch plus android's 7 files) shows only the 4 inherited issues.

- **008 (29 Oct, Round 2):** done.
  - Live captures: `evidence/catalog/d1-review-defs.mjs`, `d1-review-controls.mjs` and `d1-review-cost.mjs`, with results.
  - The fixture generator `d1-review-fixture.py` writes `tests/fixtures/accountDeletionReviewLive-2026-10-29.sql`.
  - Proofs: `node tests/accountDeletionReview.pgproof.mjs` (11/11, docker `postgres:17`) and `npx vitest run tests/accountDeletionReview.test.mjs` (15/15).
  - Whole suite: 2983/2990, the same 7 inherited failures.
  - The legal bindings for `privilegePolicyGate.js` and `privilegeRouter.js` are refreshed.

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
