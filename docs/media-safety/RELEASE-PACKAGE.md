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

_Filled in from the DB workstream receipts: order, purpose, ★ flags, rollback file, rehearsal receipt._

## 3. Configuration (names only)

| Service | Variable | Action |
|---|---|---|
| `adorable-analysis` | `RORA_VIDEO_INTELLIGENCE_SERVICE_ACCOUNT_JSON` | Add (owner key, card step 5) |
| `adorable-analysis` | `GOOGLE_VIDEO_INTELLIGENCE_API_KEY` | Must remain **unset** |
| `adorable-analysis` | `sleepApplication` | Optional later step (WORKER-WAKE-AND-COST.md) |
| `rora` | `RORA_MEDIA_ADMISSION_MODE` | Unset means `enforce`. Rollback values: `hold_all`, `refuse_new` |
| `rora`, `adorable-analysis` | `RORA_MATURE_VERSES_ENABLED` | Must remain **unset/false** |
| Storage | bucket `rora-media` `allowed_mime_types` adds `video/quicktime` | Applied by migration together with admission, never alone |

## 4. Order of operations in the window

1. Confirm no device measurement is running. Record the baseline (health SHAs, job queue empty or known).
2. Apply the migrations in rehearsed order (additive first; ★ items only with the owner's recorded approval).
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
