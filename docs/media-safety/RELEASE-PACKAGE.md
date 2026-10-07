# Media-safety release package (final, 2026-10-07)

**Not a release instruction.** The coordinator selects the release window; nothing here deploys. Deployment controls stay in place: Vercel `git.deploymentEnabled:false` in three roots, Railway autodeploy off, APNs development, no landing/waitlist release.

## 1. Source pins

**Released 2026-10-07, 22:23–22:37Z.**
- API `cbf30cc4`, dispatcher `9214ec71`, worker `c5a9faa0`, website `dpl_H1ZQw9r6Ko7zJHc9CN4foKKh89pi`.
- All at `ae7211531cbbd0205b60b13a9c6245eec07c8f5f`.
- Receipt: `docs/reports/media-safety-release-2026-10-07.md`.

The table below is the pre-release plan.

The candidate for API, dispatcher and worker is `server/media-safety-implementation` at the head current at the release checkpoint. Runtime code has not changed since `3f37318c`; later commits add only the release driver, its proof and documents. Record the full SHA in the release receipt.

| Service | Current production | Candidate | Notes |
|---|---|---|---|
| API `rora` | `256b58db6bc7a726b8ef5a2b6b6f4927af62fdf1` | `server/media-safety-implementation` head | Manual deploy of the pinned commit; autodeploy stays off |
| Dispatcher `push dispatcher` | `256b58db…` | same commit as the API | Push arming changed (held rows arm no job; release re-arms once) |
| Worker `adorable-analysis` | `1941fe5ef4d6d41136f347e2a6946315b646930c` | same branch head | Legal bindings already rebuilt (`ff7fb46f`); `releaseGuard` passes |
| Website (Vercel `rora`) | `e913970e5d3b1c832f7a988f547eb0faa2b8b3f5` | `server/c6-integration` `301af7af` (C6 + the admission client), once Android fast-forwards its branch to it | Only with the phones' build of that commit; see DEVICE-HANDOFF §1 |
| Landing, waitlist | unchanged | **not released** | |

## 2. Migrations (rehearsed locally; applied only in the release window)

All migrations are in `backend-logic/scripts/sql/MEDIA_SAFETY_2026-10-06_<nn>_*.sql`, each with a `.rollback.sql`. Proof: on the restored production schema (no rows) each applies twice, the catalog and D-066 runtime reads are checked, rollback runs in reverse to the exact baseline (function md5s and ACLs) and re-apply matches. Six proof files, **68/68** (`backend-logic/tests/mediaSafety*.pgproof.mjs`), plus the release-driver rehearsal **9/9** (`mediaSafetyRelease.pgproof.mjs`, §2a).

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

**Owner approval (recorded 2026-10-07).** The owner wrote: "I approve of anything that needs to be approved to streamline thing and speed up development". This covers:
- every ★ item above (03, 04, 09, 12, 13, 14, 15);
- the account-deletion classification below.

The approval is to apply in the coordinator-selected window. **Nothing is applied before that window.** Applying 04 ahead of the new API and worker would hold every photo and video the current API accepts, with no automatic release path; the deployed worker cannot clear an admission. The device leads would see stuck sends.

**Rollback notes.**
- Rollbacks for 01, 06, 10, 11 and 13 refuse to discard records unless `SET rora.media_safety_rollback_discard='yes'` is given.
- **Rolling back 04 removes database enforcement**, so do it only with the API in `refuse_new` or `hold_all`.

**Account deletion (approved and rehearsed).** The new API's manifest (`roraArch/contracts/accountDeletion.js`) handles the new tables as follows:
- `media_admissions` is detached (`owner_user_id` set to NULL; the decision record stays, like `moderation_subject_state`);
- `client_operation_tombstones` and `media_screening_results` are purged.

The purge function (`purge_account_database_v2`, security definer) runs those statements. None of the new tables has a foreign key to `public.rora`, so its unclassified-reference check is unaffected. Rehearsal check 9 runs the whole manifest on the migrated schema exactly as the purge does: the ledger is detached with its state kept, and the other two are emptied.

Order matters. The manifest names 01, 10 and 11's tables, so the API must not serve before those exist. Until the API ships, the old manifest leaves those rows in place (nothing fails).

## 2a. Release driver (`backend-logic/scripts/mediaSafetyRelease.mjs`)

Run from `backend-logic/` with its `.env`:
- `DATABASE_URL` through the `:6543` pooler;
- `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`, for the PostgREST runtime reads.

The driver prints no secret.

```
node scripts/mediaSafetyRelease.mjs plan   --receipt <dir>/plan.json                                    # default; read-only
node scripts/mediaSafetyRelease.mjs apply  --confirm MEDIA_SAFETY_2026-10-06 --receipt <dir>/apply.json  # applies only what is absent, in order
node scripts/mediaSafetyRelease.mjs verify --receipt <dir>/verify.json                                  # catalog + D-066 runtime reads
node scripts/mediaSafetyRelease.mjs rollback --confirm MEDIA_SAFETY_2026-10-06 [--to N] [--discard-records] [--allow-enforcement-removal]
```

**How it runs.** Each file is one transaction sent as one query, so it is pooler-safe. The driver stops at the first failure, and a failed file leaves nothing behind. An out-of-order state is refused before anything runs. After a change, the driver asks PostgREST to reload its schema cache.

**Rollback guards.** Rollback refuses up front in two cases:
- it would discard records (needs `--discard-records`, the owner's call);
- its range removes 04's enforcement (needs `--allow-enforcement-removal`, and only after `RORA_MEDIA_ADMISSION_MODE=refuse_new`).

**Rehearsal (2026-10-07, production schema restored: 241 tables, 315 functions, 0 restore errors): 9/9.**
1. Plan writes nothing.
2. Apply without the token is refused.
3. Apply runs all 15 in order; 99/99 verify checks pass.
4. A re-apply is a no-op.
5. The rollback refusals fire before any change.
6. `--to 14` round-trips 15 exactly.
7. An out-of-order state is refused.
8. A full rollback returns the catalog to the baseline exactly (function md5s and ACLs, triggers, columns, constraints, indexes, policies, grants, role, bucket); the held message is not deleted. Re-applying then equals the first apply.
9. The account-deletion manifest check passes (above).

**Production plan, read-only (2026-10-07):**
- all 15 pending, nothing applied;
- no subject with two open child-safety cases (13's precondition);
- bucket `rora-media` present with `image/*,video/mp4,video/webm` (12 adds `video/quicktime`).

Artifact sha256s are in the plan receipt and are printed by every run.

## 3. Configuration (names only)

| Service | Variable | Action |
|---|---|---|
| `adorable-analysis` | `RORA_VIDEO_INTELLIGENCE_SERVICE_ACCOUNT_JSON` | Add in the window with `scripts/setVideoIntelligenceCredential.mjs --key-file <private key file> --confirm adorable-analysis` (no deployment; restart the worker after). The key is validated and was tested live on 2026-10-07 (6.2 s check, decision `release`) |
| `adorable-analysis` | `GOOGLE_VIDEO_INTELLIGENCE_API_KEY` | Must remain **unset** |
| `adorable-analysis` | `RORA_VIDEO_INLINE_POLL_SECONDS`, `RORA_MEDIA_VIDEO_CONCURRENCY` | Leave **unset** (defaults 30 s and 4; see `docs/reports/media-safety-latency-review-2026-10-07.md`). `RORA_VIDEO_INLINE_POLL_SECONDS=0` restores the earlier queue-only polling |
| `adorable-analysis` | `sleepApplication` | Optional later step (WORKER-WAKE-AND-COST.md) |
| `rora` | `RORA_MEDIA_ADMISSION_MODE` | Unset means `enforce`. Rollback values: `hold_all`, `refuse_new` |
| `rora`, `adorable-analysis` | `RORA_MATURE_VERSES_ENABLED` | Must remain **unset/false** |
| `rora` | `RORA_MEDIA_RELEASE_DRAINER` | Optional; unset means on. Set `false` only to stop release delivery (held items stay held) |
| `rora` | `VARIANT_AUTHORITY_AWARE_WRITERS_ENABLED` | Already on in production (`/health`); canonical Verse visuals need it |
| Storage | bucket `rora-media` `allowed_mime_types` adds `video/quicktime` | Applied by migration together with admission, never alone |

## 4. Order of operations in the window

0. **Release merge (prepared, §4a).** Production deploys from `main`. Fast-forward `main` to the prepared `server/media-safety-release` only in the window: `git push origin origin/server/media-safety-release:main`. Autodeploy is off, so this deploys nothing by itself. Never merge the server branch into `main` by hand (§4a explains why).
1. Confirm no device measurement is running. Record the baseline (health SHAs, job queue empty or known).
2. Apply migrations 01–15 with the driver: `plan`, then `apply --confirm MEDIA_SAFETY_2026-10-06`, which ends in `verify`. Keep the three receipts. 01, 10 and 11 must precede the API, because the account-deletion manifest names their tables. 12 (QuickTime) refuses to run without 04. The ★ approval is recorded in §2. All of 01–15 are required for admission; there is no partial set.
3. Deploy the worker (new adapters; it reads the new tables and functions and is inert until admission rows exist). This is a manual deploy of the pinned commit; Railway autodeploy stays off.
4. Deploy API + dispatcher (admission on in `enforce` mode).
5. Add the worker credential with the helper above (`adorable-analysis` only; it starts no deployment), then restart the worker only. Then, where the worker runs, run `python3 tools/verify_video_setup.py --adapter`. It screens one benign synthetic 3-second clip through the worker's own adapter, mapping and decision, and should end in `decision: release` and `result: OK`. Before the window, the same check can run on the server with the key in `~/.config/rora-secrets/video-intelligence-sa.json`: `RORA_VIDEO_INTELLIGENCE_SERVICE_ACCOUNT_FILE=$HOME/.config/rora-secrets/video-intelligence-sa.json python3 -I embed-worker/tools/verify_video_setup.py --adapter`.
6. Smoke test: a benign image DM between test accounts, by the device leads in the window, produces checking → released with exactly one notification. A video DM is held → automatic once Video Intelligence is validated, otherwise "Awaiting review".
7. Website release only if the C6 shared JS is part of the batch.

## 4a. The release merge into `main` (preflight 2026-10-07)

`main` (`e913970e`) and this branch share no recent history. `main` reached the deployed code (`256b58db`) through its own commits, while the server track reached a byte-identical `backend-logic`, `embed-worker`, `shared` and admin portal through others. A plain `git merge` therefore reports **23 conflicts**: backend moderation and messaging files, the portal dist, `shared/legal/release.json`, `attachmentTypes`, and four Phase 8B status documents.

**The trap.** Git also auto-merged one file *without* a conflict into code that cannot run: `backend-logic/roraArch/contracts/messageCursor.js` came out with two `export function beforeMessageCursor` declarations. That is `SyntaxError: Identifier 'beforeMessageCursor' has already been declared`, so the API would not boot.

**The prepared resolution** (`origin/server/media-safety-release`) is a merge commit whose parents are `main` and this branch's head:
- Every server file in `main` equals this branch's base, so each conflict takes this branch's version.
- The four status documents take the server track's later (6 Oct) revisions.
- `messageCursor.js` takes this branch's version.

The result's **tree is identical to this branch's tree**: `main` contributes nothing that this branch lacks. Check before pushing it to `main`:

```
git fetch origin
git merge-base --is-ancestor origin/main origin/server/media-safety-release && echo "main is contained"
test "$(git rev-parse origin/server/media-safety-release^{tree})" = "$(git rev-parse origin/server/media-safety-implementation^{tree})" && echo "tree identical to the tested branch"
```

If `main` moves before the window, regenerate the merge the same way and repeat both checks.

## 5. Admission-preserving rollback (never publish-first)

| Situation | Action | Effect |
|---|---|---|
| Worker or provider failing | Do nothing to admission. Items stay `checking`, then `awaiting_review` after the bounded window | No exposure; humans can review |
| New admission path misbehaving | Set `RORA_MEDIA_ADMISSION_MODE=hold_all` on `rora` | Every new media item is held for a human; text unaffected |
| Severe issue with media handling | `RORA_MEDIA_ADMISSION_MODE=refuse_new` | New media gets a typed 503 `media_uploads_paused`; text and existing lawful access unaffected |
| Code rollback | Redeploy API `256b58db` / worker `1941fe5e` **only after** setting `refuse_new`-equivalent protection. The old API publishes first, so a code rollback alone is **not** admission-preserving. Schema rollback is `mediaSafetyRelease.mjs rollback` (reverse order, refusal guards in §2a); it leaves held items held (no automatic release) | §2a rehearsal |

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
