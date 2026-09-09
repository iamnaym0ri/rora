# Post-deployment — 2026-09-09

Deployment verified, all fourteen transitions applied, the crashed Python worker
repaired and proven, the raw-public bypass closed, and the platform swept.
**The service-change notice is held**, for a reason found during this pass.

Runbook: [deployment-handoff.md](deployment-handoff.md) · Status:
[report.md](report.md) · Consolidation:
[consolidation-2026-09-09.md](consolidation-2026-09-09.md)

## 1. Serving identity

| surface | identity |
| --- | --- |
| GitHub `main` / local `HEAD` | `e71bdb07` (in step) |
| Vercel production | `e71bdb07`, READY |
| Railway `rora` backend | `e71bdb07`, SUCCESS; `/health` reports that `deployedSha` |
| Railway `adorable-analysis` | `e71bdb07`, SUCCESS (was CRASHED) |
| Railway crons ×3 | `e71bdb07`, SUCCESS |
| Database | `postgres@rora-data-vps`, PostgreSQL 17.6 |

## 2. The Python worker

**`adorable-analysis`** (`93baea88-56c5-4451-b0dd-e87c3256c05a`), the CLIP embed
worker behind aesthetic search. It had been serving since 2026-09-03 and went
CRASHED at 21:18Z on the release deployment, restarting ten times in thirteen
seconds until Railway's `ON_FAILURE` limit stopped it.

**Root cause — three faults, all introduced by this release, none a migration.**
`FileNotFoundError: '/shared/legal/release.json'` raised as
`RuntimeError: legal_release_not_ready` from `rora_embed_worker.py:274`.

1. The guard resolved its directory as `parents[1]` of `__file__`. In the
   repository that is the root; in the image, where `embed-worker/` is flattened
   to `/app`, it is `/`.
2. Nothing would have been found regardless: the service builds from
   `/embed-worker`, so the repository's root `shared/` is not in its image.
3. The guard demanded `activationAllowed`, all fourteen requirements and a past
   effective date — deliberately false during the notice period. It would have
   kept aesthetic search down for a month.

**Repair** (`a94fe34e`): the directory is found by searching upward for a real
`catalog.json` rather than counting levels; the selected pair is read from the
database the worker already connects to — the same record the Node runtime uses,
so the two cannot drift; and the guard asks whether the documents in force are
attestable, matching `shared/legal/releaseGuard.mjs`. Failing closed is
preserved, and `RUN_POLLER=0` / `LOAD_MODEL_ON_STARTUP=0` are untouched.

**Verified on the deployed build**, not asserted:

| check | result |
| --- | --- |
| startup | `/health` 200, `ok: true`, `worker_id rora-embed-39c1199f`, `has_db: true` |
| interpreter and dependencies | torch 2.14.0+cpu, open_clip 3.3.0, psycopg 3.3.5, requests 2.34.2, PIL 12.3.0 |
| authentication | unauthenticated `POST /embed/text` → **401** |
| one real job | `POST /embed/text` → **200 in 7.5 s**, 512-dimension embedding, **L2 norm 1.000000** |
| after the job | `model_loaded: true`, device `cpu`, same `worker_id` — no restart mid-job |

It reached the guard through the database path, which is itself the proof the
repair works: there is no `shared/legal` in that image.

## 3. Migrations

Fresh 40 MB custom-format backup (3,661 restorable objects) and a restriction /
erasure authority capture (40 accounts) were taken **before** any schema change,
both `0600` outside Git.

All **fourteen** registered transitions committed in 25 seconds through
`applyLegalMigration.mjs`, one transaction per identity.

| | |
| --- | --- |
| ledger entries | **24** (10 preparation/control + 14 transitions) |
| pending | **0** |
| hash drift | **0** |
| historical inventory in the legal ledger | **0** — still external, not replayed |
| `owned_media_objects` | 441 rows, intact |
| `media_cache_runtime_ready_v1()` | **true** |

The database selects the transition pair — Terms `2026-03-12`, Privacy
`2026-09-05` — with all five documents seeded and the upcoming notice recorded
with null dates, exactly as designed.

**No repair was needed for operations between deployment and migration**: zero
acceptance events, zero eligibility decisions, zero deletion requests and zero
accounts with a birthday were recorded in that window.

## 4. The blanket 503 is gone, verified live

`POST /rora/main/auth/signup/eligibility` with:

| `X-Rora-Privacy-Document` | result |
| --- | --- |
| absent | 409 `legal_version_stale` |
| a stranger's id | 409 `legal_version_stale` |
| the **future** `privacy:2026-09-09.r6` | 409 — the latent defect, correctly refusing a document no client can display |
| the shown `privacy:2026-09-05` | passes the legal boundary, reaching CSRF |

The public catalog serves the database-recorded `upcoming` block. `/legal/upcoming`,
`/terms`, `/privacy`, `/legal/history` and `/contact` return 200 on the apex and
on `www`, and the served production bundle contains the `/legal/upcoming` route
and all four document identifiers.

## 5. Media and the two origin questions

**Current origin — closed.** `rora-media` went `public=true` → `public=false`
through the documented `updateBucket` path. Anonymous raw GET **200 → 400**;
service-role download unaffected (83,760 bytes), so the gateway is untouched.

**Live CDN acceptance**, on a genuinely public object through
`api.rorasocial.com/media/v1/o/`:

| pass | status | edge | age | time |
| --- | --- | --- | --- | --- |
| 1 | 200, 140,362 B | **MISS** | – | 1.107 s |
| 2 | 200, 140,362 B | **HIT** | 2 | 0.266 s |
| 3 | 200, 140,362 B | **HIT** | 4 | 0.309 s |

POP `DFW`, byte-identical throughout, `cache-control: public, max-age=0,
s-maxage=3600, must-revalidate` versioned and `s-maxage=300` unversioned —
exactly the designed policy. Warm passes were served from the edge, so the
origin was not re-read.

**Restricted object:** 404, `cache-control: no-store`, `CF-Cache-Status: BYPASS` —
denied and never shared-cacheable.

**Revocation proven without touching anyone's content:** warmed to `Age: 53`,
prefix purge accepted, and 60 s later the edge returned **MISS with no Age**. An
un-evicted entry would have reached ~113. Purge acceptance alone was not treated
as proof.

**Authority discriminates correctly.** Of 441 registered objects,
`authorize_owned_media_v3` authorizes **128** anonymously — all media on public
posts — and refuses the other 313, including **all 307** contained independent
assets, whose public cache window is null. The `audience` column is the
historical inventory's provenance classification, not the live authority; six
owner-classified objects are correctly refused.

**Retired project `tsghhaohnxlbdsrawsbc`, kept as two separate questions:**

- *Is it an active dependency?* **No.** `ENDPOINT` and `REGION` — the retired S3
  values — have no consumer anywhere in the source and are **not set on any
  deployed service**. No deployed variable's value names the project. Every
  service points `SUPABASE_URL` at the private tailnet bridge. The single source
  reference, `trustedStorageOrigins()`, is compatibility parsing so historical
  URLs in old rows can be recognised and rewritten; it makes no outgoing fetch.
- *Does it still expose files?* **Yes — proven.** A real Rora object key returned
  **HTTP 200, 83,760 bytes, image/jpeg** from
  `tsghhaohnxlbdsrawsbc.supabase.co/storage/v1/object/public/rora-media/…`.
  Closing it needs that project's own administration, which is not in `.env`.
  The self-managed service key must never be sent to it.

## 6. Services

The staged Railway patch had already been applied with the push: the `rora`
service now builds from repository root with
`infra/legal-release/backend.Dockerfile`, watching `/backend-logic/**`,
`/shared/**` and `/infra/legal-release/**`, with `RORA_MEDIA_CLEANUP_SCHEDULER=true`.

All three cron services were aligned to the same packaging with their own
commands and schedules preserved. Both **enabled** jobs were then found to be
blocked by the same activation-gate conflation, before any work — reproduced,
repaired (`31a35002`) and re-run:

- `verse rec worker` — went from throwing to writing **11 day/verse rows**.
- `scrapper` — clears the gate and stops at its own `LICENSED_FETCH_ENABLED`
  check, which is untouched and remains the control over source ingestion.
- `audience daily` — schedule still cleared, purpose still disabled.

The audience read paths were deliberately **not** relaxed: they carry no separate
purpose gate, so their release gate is what pauses the dashboard. The deletion
and erasure paths were also left alone — the database has zero pending or due
deletion requests, so no user right is being withheld.

The deployed media cleanup worker processed invalidation generation 1 with no
error at 21:45:31Z.

## 7. The finding that holds the notice

**Production email was a no-op.** `resolveEmailSenderMode()` reads
`system_settings.email_sender_mode` **first** and only falls back to
`EMAIL_SENDER_MODE`. That row held `log` — a seeded default from 2026-04-21 with
no `updated_by` — so the operator's `EMAIL_SENDER_MODE=resend` on Railway was
never reached. Production's own health check performs the same PostgREST read
and reports healthy, so the row was readable and `log` was the effective mode.

Consequences: signup verification (signup mode is `public`), password reset, and
the `RORA_MEDIA_ALERT_EMAIL` attention route were all silently logging instead
of sending — and the service-change notice would have been recorded as sent
without being delivered.

**Repaired**: `system_settings.email_sender_mode` set to `resend` at 22:17:32Z.
The Resend key is present and valid for sending (it is send-only, so it cannot
read domain status — a 401 on `/domains` is expected and is not a fault).

**Delivery then verified.** One message through the application's own
`sendTransactionalEmail()`, using the production Resend key and from address, was
accepted by the provider and **confirmed by the operator as arriving in the
inbox**. That establishes delivery to that address; it is not evidence about any
other recipient, and acceptance was never treated as receipt. Full record in
[email-sender-repair-2026-09-09.json](email-sender-repair-2026-09-09.json).

**The notice remains held by owner decision.** Body, recipient rule, verified
link and duplicate-send protection are ready. Nothing has been sent and no
delivery has been recorded.

The three flows that depended on the broken sender were then checked live:
signup mode is `public`; signup eligibility with the shown privacy document
returns `{"eligible":true}`; an under-minimum birthday returns 403
`eligibility_review_required` pointing at the contact address for correction;
and a password-reset request returns a non-enumerating 200. Signup verification
and password reset both call `sendVerificationEmail`, so both use the repaired
path.

## 8. Platform sweep

220 tables, 276 MB, 40 accounts (37 email-verified, 0 hidden), 3,292 posts, 68
verses, 108 memberships, 460 storage objects, 74 active sessions. Most recent
post 2026-09-09; telemetry current to the second, with **2,028 process runs in
seven days and zero failures**.

Anomalies found, none an outage:

| finding | assessment |
| --- | --- |
| 2 verse memberships reference accounts that no longer exist | `verse_memberships` has **no foreign key on `user_id`** — only on `verse_id` and `subaccount_id`. Both are `role='member'`, so no ownership is affected. A schema gap, not corruption. |
| 7 `rora-media` objects not in `owned_media_objects` | 2 are Supabase `.emptyFolderPlaceholder` artifacts; the other 5 are real historical images referenced by **zero** posts. Unreachable since the bucket closed, which is the correct fail-closed outcome. |
| 2 `NOT VALID` constraints are actually violated | `intelligence_pricing_revisions` (1 of 1) and `intelligence_routing_revisions` (1 of 2) each hold a row with `status='active'` but no `activated_at`/`activated_by_privileged_account_id`. Active intelligence config without provenance. |
| 4 verses `phase8-*` active with 0 members and no owner | Leftover test fixtures. Verses 1–4 are `is_predefined=true` and legitimately ownerless. |
| 115 moderation subjects `pending_review` | An operational backlog: 7,083 clean, 110 quarantined, 7 removed, 2 actioned. |
| `platform_heartbeats` stale since 2026-09-03 | Explained by `DISABLE_PLATFORM_TELEMETRY_WRITERS=1`. Observations and process runs are unaffected and current. |
| `RORA_SIGNUP_MODE=waitlist_only` but live mode is `public` | Not a mismatch: a database override set 2026-08-21 outranks the env fallback, which is the documented precedence. |

## 9. What remains

- **The retired project's public exposure.** Needs its own administration; the
  precise proven exposure is in section 5.
- **The notice.** Held pending confirmation that the repaired sender delivers.
  The body, recipients rule, links and duplicate-send protection are ready.
- **Deeper media matrix**: last-reference cleanup and a worker restart drill
  still want a designated test fixture with its own uploaded media.
- **Release requirements**: 4 of 14 verified. This pass produced real evidence
  for `origin_and_cdn` and `deployed_scheduling`, which are reconciled
  separately rather than claimed here.
- **Future activation** of Terms r5 / Privacy r6 remains 30 days after the
  notice, gated by `check:legalActivation`. No date exists yet, by design.
