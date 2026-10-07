# Media-safety release package (DRAFT, filled in during integration)

**Not a release instruction.** The coordinator selects the release window; nothing here deploys. Deployment controls stay in place: Vercel `git.deploymentEnabled:false` in three roots, Railway autodeploy off, APNs development, no landing/waitlist release.

## 1. Source pins (filled in at the release checkpoint)

| Service | Current production | Candidate | Notes |
|---|---|---|---|
| API `rora` | `256b58db6bc7a726b8ef5a2b6b6f4927af62fdf1` | _pending integration commit_ | |
| Dispatcher `push dispatcher` | `256b58db…` | same as API if push code changed | |
| Worker `adorable-analysis` | `1941fe5ef4d6d41136f347e2a6946315b646930c` | _pending_ | Legally bound files: rebuild bindings |
| Website (Vercel `rora`) | `e913970e5d3b1c832f7a988f547eb0faa2b8b3f5` | only if C6 shared JS ships to web | |
| Landing, waitlist | unchanged | **not released** | |

## 2. Migrations (rehearsed locally; applied only in the release window)

All migrations are in `backend-logic/scripts/sql/MEDIA_SAFETY_2026-10-06_<nn>_*.sql`, each with a `.rollback.sql`. Proof: on the restored production schema (no rows) each applies twice, the catalog and D-066 runtime reads are checked, rollback runs in reverse to the exact baseline (function md5s and ACLs) and re-apply matches. Six proof files, **57/57** (`backend-logic/tests/mediaSafety*.pgproof.mjs`).

| # | Migration | Purpose | Owner decision (AGENTS.md) |
|---|---|---|---|
| 01 | media_admissions | Admission ledger plus helpers; RLS on, service_role read-only | — |
| 02 | delivery_order | `visible_at` on `main_messages`, `dm_messages`, `verse_chat_messages`; commit order also stamps `visible_at`; Verse chat gets per-channel commit order; `created_at` is never rewritten | — |
| 03 | delivery_order_backfill | Sets `visible_at = created_at` on existing unheld rows (one transaction; user triggers disabled inside it) | **★ rewrites existing rows** (one new column only). Required: delivery-order paging and previews read `visible_at` |
| 04 | admission_holds | **Database-enforced** hold for any media-bearing message or Channel Hub insert, whatever code wrote it; no push job armed for a held row; inbox events for held subjects dropped; held Channel Hub bytes return nothing; release is the only way to visible | **★ new triggers on moderation, inbox and message tables; changes clear semantics** |
| 05 | unread_visibility | Unread counts, inbox snapshot and read marks by delivery time; held rows excluded; `dm_thread_unread_counts_v1` | — |
| 06 | release_outbox | One outbox row per admission; leased claim, per-effect record, complete and fail | — |
| 07 | release | `media_safety_release_v1`, the only held-to-released path | — |
| 08 | automated_decision | Worker claim, fail, active policy and automated decision writer | — |
| 09 | human_decisions | `media_safety_human_decision_v1`; `decide_reviewed_post_v1` replaced (open admissions released through the release path; restricted posts refused on this path for every tier) | **★ moderation decision and audit semantics** |
| 10 | operation_cancellation | Tombstones plus cancel, serialized with commit and receipt by one advisory lock | — |
| 11 | screening_results | Provider answers and persisted video operations, keyed by owner | — |
| 12 | storage_quicktime | Adds `video/quicktime` to bucket `rora-media`; refuses to run unless 04 is installed | Listed separately: storage configuration |
| 13 | child_safety | `origin`, `resolved_by`, `acknowledged_by` (no backfill); one-open-case index (counts duplicates first, refuses rather than merging; production has 0); disabled reporting outbox | **★ child-safety records, new constraint** |
| 14 | media_worker_role | `rora_media_worker` (no login, no RLS bypass, function-only access) | **★ role and grants.** The login credential is an operator cutover step later |
| 15 | stage_lifetime | `claim_expired_media_uploads_v1` keeps stages an open admission references; slot release publishes the stage before installing | **★ changes the cleanup behaviour of an existing function** (rollback restores the exact original) |

Final rehearsal counts are in §6.

**Rollback notes.**
- Rollbacks for 01, 06, 10, 11 and 13 refuse to discard records unless `SET rora.media_safety_rollback_discard='yes'` is given.
- **Rolling back 04 removes database enforcement**, so do it only with the API in `refuse_new` or `hold_all`.

**Data-retention note (★, owner).** `media_admissions` and `media_screening_results` rows survive account deletion today. Adding them to the account-deletion pipeline is a separate decision; see the MSG workstream's manifest check.

## 3. Configuration (names only)

| Service | Variable | Action |
|---|---|---|
| `adorable-analysis` | `RORA_VIDEO_INTELLIGENCE_SERVICE_ACCOUNT_JSON` | Add (owner key, card step 5) |
| `adorable-analysis` | `GOOGLE_VIDEO_INTELLIGENCE_API_KEY` | Must remain **unset** |
| `adorable-analysis` | `sleepApplication` | Optional later step (WORKER-WAKE-AND-COST.md) |
| `rora` | `RORA_MEDIA_ADMISSION_MODE` | Unset means `enforce`. Rollback values: `hold_all`, `refuse_new` |
| `rora`, `adorable-analysis` | `RORA_MATURE_VERSES_ENABLED` | Must remain **unset/false** |
| `rora` | `RORA_MEDIA_RELEASE_DRAINER` | Optional; unset means on. Set `false` only to stop release delivery (held items stay held) |
| `rora` | `VARIANT_AUTHORITY_AWARE_WRITERS_ENABLED` | Already on in production (`/health`); canonical Verse visuals need it |
| Storage | bucket `rora-media` `allowed_mime_types` adds `video/quicktime` | Applied by migration together with admission, never alone |

## 4. Order of operations in the window

1. Confirm no device measurement is running. Record the baseline (health SHAs, job queue empty or known).
2. Apply migrations 01–15 in order. 01, 10 and 11 must precede the API, because the account-deletion manifest names their tables. 12 (QuickTime) refuses to run without 04. ★ items need the owner's recorded approval. All of 01–15 are required for admission; there is no partial set.
3. Deploy the worker (new adapters; reads new tables/functions; inert until admission rows exist).
4. Deploy API + dispatcher (admission on in `enforce` mode).
5. Add the worker credential (if supplied) and restart the worker only.
6. Smoke test: a benign image DM between test accounts, by the device leads in the window, produces checking → released with exactly one notification. A video DM is held → automatic once Video Intelligence is validated, otherwise "Awaiting review".
7. Website release only if the C6 shared JS is part of the batch.

## 5. Admission-preserving rollback (never publish-first)

| Situation | Action | Effect |
|---|---|---|
| Worker or provider failing | Do nothing to admission. Items stay `checking`, then `awaiting_review` after the bounded window | No exposure; humans can review |
| New admission path misbehaving | Set `RORA_MEDIA_ADMISSION_MODE=hold_all` on `rora` | Every new media item is held for a human; text unaffected |
| Severe issue with media handling | `RORA_MEDIA_ADMISSION_MODE=refuse_new` | New media gets a typed 503 `media_uploads_paused`; text and existing lawful access unaffected |
| Code rollback | Redeploy API `256b58db` / worker `1941fe5e` **only after** setting `refuse_new`-equivalent protection. The old API publishes first, so a code rollback alone is **not** admission-preserving. The ★ migration rollback order is reverse, and leaves held items held (no automatic release) | See §2 receipts |

**Important:** the previous API is publish-first for DMs. A plain code rollback would reintroduce exposure. Safe options:
- keep the new code with `hold_all` / `refuse_new`, or
- if the old API must return, temporarily block media at the edge (route-level refusal of multipart sends) before the old API serves.

Design requirement issued to the DB workstream: the insert-hold triggers hold **any media-bearing message insert, whatever code wrote it** (`db_default` admission). A code rollback to the old API therefore still cannot expose media: its inserts are held, unread excludes them and push is not dispatchable. The old API's content-free doorbell and inbox side effects are gated on subject visibility. _Proof: the DB rehearsal "old-API-shaped insert is held" (see §2)._

## 6. Acceptance matrix (after release; device leads + server)

| # | Case | Who | Evidence |
|---|---|---|---|
| A1 | Recover iPhone operation `779e7900` without data loss or duplicate | iPhone lead + server | Journal before/after; cancel response; no new message under that id |
| A2 | Benign photos from each phone: quick clean release | Both leads + web | Sender label sequence; recipient receives once; one push/unread/inbox |
| A3 | Camera/picker videos (MP4/WebM/QuickTime): automatic once Video Intelligence is validated, otherwise held | Both leads | Admission states; provider timings |
| A4 | Review, refusal and provider failure paths | Server (fault injection in staging) + leads (UI) | State transitions; no exposure |
| A5 | Playback, orientation, seeking/ranges, outsider denial | Both phones + web | 200 / 206 + `Content-Range`; outsider 404 |
| A6 | Later text while media pending; restart, offline, reconnect, retry | Both leads | No lost draft; no duplicates |
| A7 | One recipient notification/inbox/unread only after release | Both leads + server | Push/inbox logs |
| A8 | Message 278 resolved through audited review | Owner/reviewer | Moderation event; recipient state |
| A9 | Newly covered surfaces (profiles, Verse DM, Look Into, Channel Hub, boards, Resources) and unsupported classes | Server + leads | Coverage matrix rows |

Not claimed by this package: Main readiness, store readiness, or broader Verse/Command Panel acceptance.
