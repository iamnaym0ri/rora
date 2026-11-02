# Release 2.2.2 deploy verification (read-only)

- **Task:** `server-verify-deploy`, exec `server-mvyt44e9-262jl`, PLATFORM-SWEEP r3, 2 Nov 2026 (05:20–05:40Z).
- **Inputs:**
  - release-source #1757, **R2.2.2 `a69e98682a25c5ad6f5e21218ba994c8e9228e5b`** (proposal `release-proposal-2-2-2.md` @ R2.2.2, sha256 `9574352b…`);
  - the owner's `backend-live` #1758;
  - the grant receipt **`c0ec4b4a`** on `server/platform-sweep-22-r` (`evidence/release-2-2-2-application.md`, the owner's 2.2.2 grant session, 04:23–04:58Z). It is docs-only on top of R2.2.2: 58 files, all under `docs/`.
- **Evidence:** `evidence/release-2-2-2-verify/`:
  - `probes.txt` (every probe and its result), `health.json`, `railway-api.json`, `railway-worker.json`;
  - `catalog-verify.mjs` with `catalog-verify-results.json` and `run.txt`;
  - `residue-read.mjs` / `residue-read.txt`, `residue-read2.mjs` / `residue-read2.txt`;
  - `page-hash.py` with `page-hashes.json`.
- **Method (read-only only):**
  - passive HTTP GETs through Cloudflare, plus direct to the Railway edge for G-0;
  - `railway deployment list` and `railway logs`;
  - `vercel inspect` (the cached CLI);
  - `git ls-remote`;
  - `systemctl show` on the data host as the unprivileged `ubuntu` user over the tailnet (no root, no `status.json`);
  - **three READ ONLY transactions as the audit role `rora_audit_ro`** (`RORA_SWEEP_REQUIRE_AUDIT_ROLE=1`, so there is no privileged fallback; `current_user` = `rora_audit_ro`, `transaction_read_only` on, PostgreSQL 17.6). They read catalog facts, privilege inquiries, and counts through `sweep_audit.row_count` / `value_counts` (whole tables, or a time window). No row was read and no value was printed.
  - No write, deploy, variable read or email.

## Verdict: DEPLOY-VERIFIED (review-pass `deploy-verified`, bound to R2.2.2)

Every check in the coordinator's list matches. There is one audit mismatch in the receipt's residue list (§2: documentation only), and one new P3 source finding (§3), which the coordinator asked about. Neither is a deployment mismatch.

## 1. Checks

| Check (coordinator's list) | Result | Evidence |
|---|---|---|
| `/health` | 200 `status: ok`, **`deployedSha` = `a69e9868`**, **19/19 workers ok**. `essential.media_recheck` 24/24, `drift` 3/3, `essential.account_deletion` 24/25 (the one failed run is the known copy-review wait; its status is ok) | `health.json`, `probes.txt` |
| knownContent | **`ready`**: Arachnid Shield enabled; PhotoDNA `not_configured` (by design); evidence key, evidence store and alert route present. Holds: `not_ready` 0, `matcher_error` 0. Window: 8 scans, success rate 1, p95 322 ms | `health.json` |
| API | the only SUCCESS deployment is **`3cd52db2-d3d7-4741-ad88-9c9680db3c9c`** on `a69e9868` (`prod-pin`, with image). `d4c9b717` is SKIPPED at 05:09:40Z: the owner's `prod-pin` move ("No changes to watched files") | `railway-api.json`, `probes.txt` |
| Embed worker | the only active deployment is **`8cba9d56-433e-4431-b69b-ceab29cd781c`** on `e298456f` (R2.2.1), **unchanged**, as the proposal says (§3.5) | `railway-worker.json` |
| `prod-pin` / `main` | **`prod-pin` = `a69e9868`** (the owner's move); `main` = `b4642c05` (unchanged); `server/platform-sweep-22` = `85990d77`, `-22-r` = `c0ec4b4a` (the receipt), `server/platform-sweep-r` = `5549b386`: all unchanged | `probes.txt` |
| API logs | `3cd52db2`, 04:34:14Z–05:22:14Z: 1,170 lines, **1,169 INFO, 0 ERROR, 0 WARN** (1 non-level line). 0 lines for `media_upload_already_used`, `reader_work_file`, `RMS01`, `composer_stage`, `42501`, `media_withhold_unknown` or `source_mismatch`. 2 INFO `copy_review_required` lines (the known deletion copy-review wait, requests 3/4) | `probes.txt` |
| Worker logs | `8cba9d56`: 125 lines (115 since 04:30Z), **0 `[ERROR]`/`[WARN]`/Traceback**. 5 `Media admission decided` (the smoke's file and media checks) | `probes.txt` |
| Web | **`dpl_BkGhTMSNtLjex8VdPnVpJymb5bp9`**, production, Ready, on rorasocial.com, app. and www. (`vercel inspect`). `vercel inspect` shows no git source, so the R2.2.2 source rests on the receipt's Vercel API read (`gitSource.sha` = `a69e9868`, ref `server/platform-sweep-22-r`) plus this content check: **`/privacy`, `/terms`, `/child-safety`, `/community-guidelines`, `/contact` and `/delete-account` as served are byte-identical to my local build of R2.2.2**, once the bundle file name (set by build-time env values) is normalised | `probes.txt` |
| `/privacy` hashes | on all three hosts (13,727 bytes; www. answers 307 to the apex), the paragraph hashes equal the catalog: **`safety-checks-interim` `254dba5b…`**, **`release-2-interim` `a555c602…`**, **`backups-interim` `4d97ea25…`**. Each catalog hash recomputes from its own paragraphs: **unchanged** from R2.2.1 | `page-hashes.json` |
| Migrations 26 + 27: objects | **26: 50/50; 27: 50/50**, of **576/576** catalog checks. The expected objects are parsed from the files exported from R2.2.2 (0 unparsed statements):<br>- **26:** `composer_stage_consumers` exists with RLS on; **no privilege for anon, authenticated, service_role or rora_media_worker**; PUBLIC lacks every privilege (ACL); PK `stage_id`, FK to `media_upload_stages(id)` **ON DELETE CASCADE**, the `parent_table` (`rora_posts`, `verse_chat_messages`) and `parent_id` (64) CHECKs; `composer_stage_single_parent_v1` SECURITY DEFINER, `search_path=pg_catalog, public`, EXECUTE postgres only; `composer_stage_single_parent` AFTER INSERT OR UPDATE row, enabled, on both tables.<br>- **27:** the six functions SECURITY DEFINER, `search_path=pg_catalog, public`, EXECUTE postgres only (no PUBLIC, anon, authenticated or service_role); `rora_posts_reader_work_files` AFTER INSERT OR UPDATE **OF metadata** row, enabled, fires after `rora_posts_publication_hold` (name order, both AFTER INSERT row); `reader_work_file_verdict` AFTER INSERT OR UPDATE **OF state** row on `media_admissions`, enabled; **`reader_work_file_release_guard` BEFORE UPDATE row on `moderation_subject_state`, enabled**; the rollback-only closing guard (`reader_work_file_stage_closed` / `_v1`) absent | `catalog-verify-results.json`, `run.txt` |
| Migrations 26 + 27: D-066 | The audit role cannot `SET ROLE service_role`, by design. The runtime reads are the receipt's: as `service_role`, 26's table gives 42501 (designed) and 27's definers give 42501, while `service_role` sees the 3 triggers. **Plus the backend's own writes:** the 2.2.2 API (`service_role`) recorded **3 consumption rows** through 26's definer (S2, S3's winner, S4), and 27's rules drove S5/S6 (stage, consume, hold, guard, release; receipt §6). Live counts now: **`composer_stage_consumers` 3** (all since 26) | same; receipt §3, §6 |
| Migrations 22–25 | **unchanged: 476/476** (22 89, 23 66, 24 262, 25 59), the same checks as the 2.2.1 verification | same |
| Re-check | **ON. Cycle 1 complete** (one cycle started and one completed since the switch; **511** items checked since 20:05:47Z; 0 since the completion at 00:24:23Z, the next cycle waits for the minimum interval). `media_recheck_mode_log` 1 entry. **Withholds 0, withhold events 0** (whole table and since the switch). `essential.media_recheck` 24/24 runs on `3cd52db2` | `catalog-verify-results.json`, `health.json` |
| Off-site copy (036) | Data host, unprivileged: `rora-recovery.service` **Result=success**, run 04:18:06–04:19:16Z, exit 0; the timer is active, next run 3 Nov 04:15:17Z. This equals the receipt's restore point `rora-recovery-20261102T041828Z.cms`, whose `offhost.state = copied` / verified by download at 04:19:16Z is carried from the receipt (`status.json` is root-only and was not read). R2 was not read | `probes.txt`; receipt §2 |
| `/auth/providers` | Google, Discord, **Apple `true`** | `probes.txt` |
| G-0 | direct to the Railway edge (69.46.46.98): `legal/catalog`, `app/version-policy`, `auth/signup/mode` and `auth/providers` all **403 `origin_not_allowed`**; `/health` direct 200 (exempt). Through Cloudflare: all 200 | `probes.txt` |
| Version floor | ios and android: `minimumVersion: null`, `updateRequired: false` | `probes.txt` |
| Country gate | `/auth/signup/mode` through Cloudflare: `{mode: public, available: true}` (the visitor-country header reaches the API; no header value read or logged) | `probes.txt` |
| Legal | `current` **unchanged** (`terms:2026-03-12:0fd2e027…`, `privacy:2026-09-05:067c5d43…`): nothing activated. `upcoming` = the v2 pair, `effectiveDate` **2026-12-02**, 31 days notice, published 31 Oct 15:47:40Z, notified 15:49:18Z. Interim notices: `safety-checks-interim`, `release-2-interim`, `backups-interim`. `release.json` at R2.2.2: **`activationAllowed=false`**, 352 bindings | `probes.txt` |
| Rollback chain (receipt) | **step 1:** 27's rollback (`ebfd23ae…`) BEFORE the API rollback. **Step 2:** API → **`e5fde932`** (REMOVED, with image, R2.2.1), then `f2b5aab7` (REMOVED, with image, R2.2), then `98264d5f` (REMOVED, with image, R2.1). **Step 3:** web → **`dpl_3NQNSjGc6T4wBfoS8GbD7g2G4h3g`** (production, Ready). **Step 4:** 26's rollback (`688677d8…`). `446995f5`, `79b56524` and `4d2327da` do not appear in the list. **Once the phones have 2.2.2, an API rollback is the owner's decision** | `railway-api.json`, `probes.txt` |

## 2. Smoke residue vs the receipt's expected list (audit mismatch: the list is incomplete; documentation only)

Read-only counts since migration 26 (04:29:00Z; `residue-read*.txt`):

| Item | Count | In the receipt's list? |
|---|---|---|
| `composer_stage_consumers` | 3 | yes ("3 consumption rows") |
| prescreen jobs since 26 | 3 (of 6 in the table: the other 3 predate 2.2.2) | yes ("3 prescreen jobs") |
| room receipts since 26 | 1 (2 in the table: 1 from the 2.2 smoke) | yes ("1 room receipt") |
| `media_upload_stages` since 26 | **5, all `published`** | **3 of 5** listed ("3 published composer stages"). The other 2 are the storage stages of S5/S6's two Reader files |
| `verse_resources` since 26 | **2** (the two Reader files: stage A discarded, the work's file deleted, receipt §6 S11) | **not listed** (the receipt says "Verse 229 holds 0 posts and 0 active resources", which is consistent) |
| `moderation_subject_state` since 26 | **4, all `visible`** (the state rows of posts 3496, 3497, work 3499 and message `b425180b…`, whose subjects are deleted) | **not listed** (the same pattern as the 2.1 residue of post 3490) |
| `rora_posts` / `verse_chat_messages` since 26 | **0 / 0** | yes ("0 of these remain") |
| withholds / events | 0 / 0 | yes |

**What it means:** nothing visible remains. Every extra item is inert bookkeeping that belongs to the test account mr.test (50) and is purged with that account:
- a state row with no subject behind it;
- a discarded or deleted resource row;
- a `published` stage row (the cleaner only claims `reserved`/`stored`/`cleanup`, so the receipt's "(cleaner)" note on the 3 composer stages is also imprecise).

**Proposed:** amend the receipt's residue list (docs only) to name these 2 + 2 + 4 rows. No product or production action.

## 3. The S6 question: `review.stage: "human"` on a Reader work held for its files (source, R2.2.2)

**Where it comes from:** `publicationGate.js` `holdStageOf`.
- It returns `automated` only for `AUTOMATED_HOLD_REASONS` (`uncertain_result`, `provider_unavailable`, `unsupported_format`), which mirror the worker's SQL auto-release.
- `awaiting_attached_file` (migration 27's files hold, released by 27's rule rather than by the worker) is not on that list, so it is `human`.
- That flows into `publicationReviewFromState` / `describeAdmissionView` (`readFilter.js:340`: `awaiting_review`, stage `human`) in the author's create response and author reads.

| Surface | Reached as a review state? | Evidence (R2.2.2) |
|---|---|---|
| **Authors (every 2.2.2 client: web, Android, iPhone)** | **No.** No client code reads `review.stage` for posts. `useReaderRuntime.js:681` turns a Reader create into `createResponseOutcome()`, which is always `VISIBLE` (`editOutcome.js`: "Accepted saves are normal author-visible posts for every hold and stage"). `postMediaView` sets `unavailable` only for removed or refused, and `VersePostNotice` is rendered only when unavailable (`feedBlock.jsx:1013`, `postFocusBlock.jsx:1833`). **#286 holds:** the author sees a normal post | source |
| **Moderators (the admin portal)** | **Yes.** `GET /queue/pending` (`repository.listByDecisionState`) lists every `pending_review` state row, so the work is queued while its file is checking. The portal's `admissionStageOf` (`rora-admin-portal/src/lib/mediaSafety.js:73`) uses the same three automated reasons. So the item shows **"awaiting_attached_file · Awaiting human review"** (`QueueScreen.jsx:84`; `HOLD_REASON_LABEL` has no entry for the reason, so the raw code is shown). Its action panel says **"Awaiting human review — a person decides this item."** (`QueueActionPanel.jsx:147`). That is not true: the work's own decision belongs to 27's rule, and the person's decision, if one is needed, is on the FILE in Held media | source |

**Safety is unaffected:**
- A moderator's Clear while the file is still checking is refused by 27's guard (409 `reader_work_file_release_required`, "decide the file first", proven live in S6).
- When the file clears, the rule releases the work and the item leaves the queue (S6: about 6 s).
- A refused file removes the work.

**Registered: PS-FUNC-ADMIN-069 (P3, open), in `findings.json`.**
- Criterion: owner rule #286 (1 Nov) and the moderation contract §4.3 stage semantics; OWASP ASVS 5.0.0 L2 is not engaged (no authorization or data effect).
- Proposed fix (server; next fix round, both projections together):
  - treat a pure files hold (`holdReason` `awaiting_attached_file`, no reason codes, no person, no operational error) as stage `automated` / admission `checking` in `holdStageOf`'s callers (`readFilter.describeAdmissionView`, `publicationReviewForHeldBlock`), without adding it to the worker auto-release list;
  - in the portal, give it a "Waiting for its attached file's check" label that points to the file's Held-media item, and keep it out of the person's pending count, or mark it as not actionable.
- MAIN UI unaffected (no client change needed).

## Not re-read here, and why (none is a mismatch)

- **`offhost.state` and the R2 bucket.** These are root-only on the data host, or need the data host's credentials. The unprivileged service result and timing match the receipt.
- **`gitSource.sha` of the web deployment.** It is not exposed by `vercel inspect`. The content match with my R2.2.2 build and the receipt's Vercel API read cover it.
- **The withhold envelope and the re-check mode value.** These need service_role. They are covered by counts and by `essential.media_recheck` runs.

## Register (proposed states)

| ID | State |
|---|---|
| PS-FUNC-API-065, #286, PS-FUNC-API-066, PS-FUNC-API-728, PS-FUNC-API-729 | **live on R2.2.2**: catalog verified here, smoke S2–S6 in the receipt. To be closed at `release-verified` after the phones (Look Into presend, a staged post shown as posted, R221-A2) |
| PS-FUNC-DB-730, PS-FUNC-WEB-068 | fixed-unverified (rollback never run; no lost response manufactured) |
| PS-FUNC-ADMIN-069 | **new, P3, open** (§3) |
| CS-6 item 5 / PS-U.05 | **cycle 1 complete** (511 checked, 0 withholds); the coordinator decides whether PS-U.05 closes on this result |
| PS-OPS-INFRA-036 | the daily off-site copy is running (04:18Z success); **the restore proof on another host is still open** |

## Next

- Both phones build R2.2.2 in place under `phones-available`, with:
  - **Look Into presend live** (#290: attach in an existing conversation; the upload starts at pick; the prescreen is reused at Send);
  - a staged Verse post shown as posted with no review notice;
  - R221-A2;
  - a benign generated image only, reversed.
- Then `server-verify-release` bound to R2.2.2.

/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/release-2-2-2-deploy-verification.md
/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-2-verify/
