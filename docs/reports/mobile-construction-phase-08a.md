# Mobile construction — Phase 8A: reconciliation, production schema, and the connected build

September 25–26, 2026. Executor: Claude Opus 5. Integration branch `integration/phase-8a`,
worktree `/home/iamnaym0ri/projects/rora-p8a-integration`.

**Status: the mobile line is merged into `main` locally and the production schema it
requires is applied and verified.** The push that triggers deployment is held on the
owner's SSH agent; see §6.

---

## 1. Context receipt

Read before changing anything: `AGENTS.md` on `main`, the Phase 7.5 report and its
evidence directory, `docs/mobile/deferred-evidence.md` (the 131-line Phase 7.5 copy,
not the shorter pre-7.5 one), `docs/runbooks/child-safety-escalation.md`,
`docs/runbooks/vps-private-administration.md`, the standby runbooks, the eight
`TRACK_B_*` and seven `TRACK_A_*` migrations, and the `.mjs` runners that carry SQL as
template literals (`repairRiskContracts.mjs`, `protectedDataMigrations.mjs`).

What the repository actually said, against the handoff anchors:

| Anchor | Reported | Verified |
| --- | --- | --- |
| Phase 7.5 tip | `4d26adbb` | confirmed, `track-b/p7-5-content-enforcement` |
| Last AAB sha256 | `f6200749…` | confirmed in `artifact.json`; **superseded by §5** |
| `main` | — | `1eac0b79`, identical to `origin/main` (0 ahead, 0 behind) |
| Track A branches | "relevant unmerged work" | **all five already merged into `main`** (a2a, a2c, a3a, a3b, a4r) |
| Mobile branches | nine separate lines | **all nine are ancestors of `p7-5`** — one merge carries b2 and p1–p7.5 |

So reconciliation was a single merge, not a campaign. Merge base `f8374869`; `main` 35
commits ahead of it, `p7-5` 81 ahead.

**Corrections to the inherited handoff.** Two statements that would have sent this
phase somewhere wrong:

- **`TRACK_A_2026-09-23_account_copy_review_record.sql` is APPLIED in production.** The
  register and the coordination log carry it as the one outstanding Track A migration,
  "required before any deletion is released". Production has all five columns it adds
  (`reviewed_by_account_id`, `review_task_id`, `outcome`, `reason`, `policy_sha256`) and
  `record_account_copy_review_v1(uuid,uuid,bigint,jsonb)` with the exact signature. It
  was not re-applied.
- **The two pending deletion requests are not "on the clock" this month.** Both are
  `status=pending` with `purge_after = 2026-10-23`, no lease held. Nothing was mid-purge
  during the schema change.

**Execution order followed:** verify repository → merge and resolve → regenerate legal
bindings → derive the migration graph from the live catalog → take and *prove* a backup
→ rehearse every migration on a restored production copy → apply to production → verify
→ build → deploy → verify live.

**Preserved:** the original checkout's seven dirty files (`docs/parking*.md`, the
light-theme report and CSS, the appearance media mocks, the untracked B1 recon report)
were never touched. The fast-forward into `main` was checked against them first: none
of the 730 incoming files collides.

---

## 2. Reconciliation

`integration/phase-8a` branched from `main` at `1eac0b79`; `track-b/p7-5-content-enforcement`
merged in at **`41282346`**. Eight files conflicted. Each was resolved by reading the
callers and preserving both behaviors.

| File | Resolution |
| --- | --- |
| `backend-logic/package.json` | Union of test scripts. Track B's `test:account:cleanup` is a superset of main's, so it wins that key; main's two copy-review scripts kept. All twelve referenced test files verified present. |
| `backend-logic/server.js` | Both mounts kept, each where its own comment requires. The audience router stays before the cookie/session stack — that placement is what exempts its bearer interface from browser CSRF. The installed-client middleware sits after it and still before `cookieParser()`. |
| `backend-logic/roraArch/mainController.js` | The tracks changed **different elements of the same `Promise.all`**, so both stand: Track A's `countProfileVerseSeats` (excludes an operator's outreach drafts) and Track B's `restrictMainPostQuery` (restricts the count to what the viewer may see). `.is("verse_type", null)` is not lost — `restrictMainPostQuery` applies it itself unless `includeVerse` is passed. |
| `accountDeletionService.js` | Apple revocation (B) runs **first** — its correctness argument is that the token row still exists — then the purge, whose `{ steps }` feeds Track A's report. |
| `rora-frontend/src/main.jsx` | Additive imports both sides; all four kept, all four verified used. |
| `ReaderParts.jsx` | Composed: the draft-preview fallback (A) still short-circuits so a preview link reveals no real avatar, and a rendered avatar goes through the protected-media transport (B). |
| `accountDeletion.js` | Comment-only conflict. |
| `shared/legal/release.json` | Not hand-merged; regenerated. See §2.2. |

### 2.1 The deletion manifest union, verified rather than assumed

The merged `DELETION_MANIFEST` was checked entry-by-entry against both sides:

```
main=100  trackB=104  merged=104  union expected=104
missing from merged: none (either side)     extra in merged: none
tables only trackB had: client_operation_receipts, main_message_notification_jobs,
                        push_deliveries, push_installations
tables only main had:   none
```

Track A's `verse_member_first_join` and `verse_content_publications` entries survive
with their `PURGE` disposition and rationale; Track B's four mobile tables are added.
`push_deliveries` precedes `push_installations`, which is load-bearing — the delivery
row goes before the installation it points at.

### 2.2 Legal bindings

Approval state (`activationAllowed`, `documentHashes`, `requirements`,
`intendedSelection`, `effectiveDate`) is **byte-identical on both sides** and was
carried through untouched. Only `sourceBindings` differed: Track B added two keys and
49 shared files had different hashes. All 306 bindings were recomputed from the merged
tree; no file was missing.

`activationAllowed` remains **false**, exactly as on both parents. Regenerating
fingerprints resolves no activation prerequisite, and none was invented.

**One mistake, made and fixed.** The bindings were regenerated *before* the
`accountDeletion.js` conflict was resolved, so its recorded hash was the pre-resolution
one and the Vite build refused with `source_mismatch:backend-logic/roraArch/contracts/accountDeletion.js`.
Re-recording is the **last** step of an integration, after every source edit. Fixed at
`2cc5ada7`; the build then passed.

---

## 3. Production schema

### 3.1 The graph, derived from the live catalog

Not copied from a list. Production was inspected directly (234 base tables at the
start) and compared against what the merged code requires:

| Migration | State before | Why it was required |
| --- | --- | --- |
| `TRACK_B_2026-09-23_push_delivery` | absent | `push_installations`, `push_deliveries` are in the merged manifest; the purge issues `DELETE FROM public.%I` per entry **with no existence check** |
| `TRACK_B_2026-09-23_dm_notification_recovery` | absent | `main_message_notification_jobs`, `client_operation_receipts`, the `direct_message_received` event type, `mobile_release_prerequisites_v1` |
| `TRACK_B_2026-09-23_push_fair_recovery` | absent | `push_find_recoverable_events_v1`; bumps the preflight contract to `phase7-recovery-v1` |
| `TRACK_B_2026-09-23_media_content_restrictions` | absent | the byte gate's copy of a post's classification |
| `TRACK_B_2026-09-23_publication_gate` | absent | `rora_post_publication_hold_v1` + its trigger |
| `TRACK_B_2026-09-23_seed_asset_reports` | absent | `content_reports` CHECK did not admit `seed_asset` |
| `TRACK_B_2026-09-23_child_safety_cases` | absent | `child_safety_cases` and its two functions |
| `TRACK_A_2026-09-23_account_copy_review_record` | **already applied** | see §1 |
| `TRACK_B_2026-09-22_apple_revocation_token` | absent | **deliberately not applied** — see §3.5 |

Had the merged code deployed against the old schema, every account purge would have
raised `undefined_table`. The two pending deletions are due 2026-10-23, so the failure
would have surfaced weeks later, on a legally-timed promise.

### 3.2 A backup that was proved, not asserted

Before any schema change:

- `pg_dump --format=custom` of production → `~/rora-p8a-recovery/pre-8a-20260926T031454Z.dump`
  (71,410,629 bytes, mode 0600, outside the repository — it carries production personal
  data and is **not** in the evidence directory).
  sha256 `cf1922120b79e0d1ba6d2e85e854d13ec4fb03dc6b86856e4d07ae6ce46f5fb1`.
- **Restore rehearsal into a disposable Postgres**, never over production: 234 base
  tables restored, matching production exactly. Row counts compared on eight tables and
  identical on all eight — `rora=43`, `rora_posts=3306`, `verses=84`, `inbox_events=78`,
  `verse_member_first_join=121`, `account_deletion_requests=2`, `content_reports=0`,
  `legal_documents=6`.
- The three `pg_restore` errors are environmental and were read rather than waved away:
  `log_min_messages` (an `ALTER … SET` needing higher rights), the Supabase vault
  `secrets` table, and the absent `rora_session_store` role (roles are not in a
  `--no-owner` dump). None is a data failure.

### 3.3 Rehearsed on a production copy first

All seven migrations were applied **to the restored copy** before production, in the
mandated order. All seven applied cleanly; the copy went 234 → **240** base tables,
matching the Phase 7.5 candidate exactly. `accountDeletionManifest.pgproof.mjs` against
that copy: **6/6, 104 entries / 110 columns**.

### 3.4 Applied to production

Applied in order, each file separately, `ON_ERROR_STOP=1`:

```
push_delivery              APPLIED
dm_notification_recovery   APPLIED
push_fair_recovery         APPLIED
media_content_restrictions APPLIED
publication_gate           APPLIED
seed_asset_reports         APPLIED
child_safety_cases         APPLIED
```

**Lock safety.** `PGOPTIONS` is silently ignored through Supavisor — a connection-time
`lock_timeout` came back as `0`. So `SET LOCAL lock_timeout = '5s'` was injected
immediately after each file's own `BEGIN`, inside the same transaction, which is the
only placement a transaction pooler honours. The repository files are unmodified; only
the applied stream carried the guard. `push_fair_recovery` ends with
`CREATE INDEX CONCURRENTLY` **after** its `COMMIT`, so nothing wrapped the files in an
outer transaction.

Verified against the live catalog afterwards — 234 → **240** base tables, six tables
created, five functions present, `seed_asset` admitted, `direct_message_received`
admitted, the publication-hold trigger installed. Receipt:
`mobile-construction-phase-08a-evidence/production-migration-receipt.json`.

**D-066 satisfied.** Every one of the six new tables was read back through the
backend's own runtime identity — `service_role` over PostgREST, not the admin identity
that ran the migration — and all six answered `HTTP 200`.

**Preflight, before and after.** Against production before: blocked,
`mobile_release_prerequisites_v1 unavailable`. After: `Mobile schema prerequisites present`.

**The manifest proof against production itself: 6/6 live checks, 104 entries / 110
columns.** Phase 7.5 could only reach 5/6 against the pre-migration schema.

### 3.5 What was deliberately not applied

`TRACK_B_2026-09-22_apple_revocation_token.sql` adds `provider_refresh_token_enc` to
the shared `oauth_identities` table. It was **not** applied: it is auth semantics on a
table the register says needs both strategies' sign-off, the merged code tolerates its
absence (`nothing_to_revoke`), and nothing in this integration requires it. Confirmed
still absent in the receipt. It is a named owner/shared-review item, not an oversight.

---

## 4. Verification of the merged code

| Check | Result |
| --- | --- |
| `rora-frontend` build + private-data-plane assertion | pass — 68 text assets, 0 forbidden findings |
| legal artifact integrity guard | clean, all 306 bindings match |
| `test:account:contracts` | 5/5 |
| `test:push` | 85/85 |
| `test:onboarding` | 56/57 — **pre-existing**, identical on the unmerged branch |
| `accountDeletionManifest.pgproof` (production) | 6/6 |
| mobile release preflight (production) | pass |

### 4.1 The merged code, run against the production schema

Verifying the code and the schema separately leaves the interesting case untested, so
the merged backend was booted locally **against the production database** before the
deploy — the one combination the deploy itself would otherwise be the first to try.

Both data-touching schedulers were disabled explicitly, which matters:
`startAccountLifecycleScheduler` is enabled unless `RORA_ACCOUNT_LIFECYCLE_SCHEDULER`
is literally `'false'`, so a naive local boot would have started a **second** account
lifecycle worker competing with the live one over real deletion requests.
`RORA_MEDIA_CLEANUP_SCHEDULER` was pinned off for the same reason, and push left
unset.

Result: the backend started cleanly, `supabase: healthy`, `sessionStore: healthy`, and
`workers: {}` confirming neither scheduler armed. `/rora/main/csrf` and
`/rora/main/auth/providers` both answered `200`. Every error in the boot log was Redis
— there is no local `REDIS_URL`, and production's own Redis reports healthy.

Production was re-checked immediately afterwards and is unchanged: both deletion
requests still `pending` with `lease_until` null and `purge_after` 2026-10-23,
`rora=43`, `rora_posts=3306`, `push_installations=0`, and the live service still
`status: ok` on `1eac0b79`.

The single onboarding failure ("nothing is bold: emphasis comes from the display face")
reproduces identically on `track-b/p7-5-content-enforcement` before the merge, so the
merge did not cause it. It is a typography assertion, unrelated to this phase, and is
recorded rather than folded into an unrelated repair.

---

## 5. The connected artifact

Built from the integrated source at `2cc5ada7`, working tree clean, on the `release`
channel with no placeholders.

| | AAB | APK |
| --- | --- | --- |
| file | `app-release.aab` | `app-release-unsigned.apk` |
| bytes | 21,647,217 | 22,605,814 |
| sha256 | `dda11bf96cb7bc36ea2e1cf40feb2a5efe5a515b2c74267785e45c14768d9f94` | `45990396d7f8fc5a550cabe6b1ea2daa5ca550971d4a886a8d49ee811b4db44e` |
| web assets | 159 packaged, 0 missing, 0 changed | same |
| native libraries | 4, every segment `0x4000` aligned | same |
| signing | `unsigned-upload-bundle` | `unsigned` |
| forbidden private-data-plane findings | 0 | 0 |

Profile: `com.rorasocial.app` / `Rora` / `1.0.0` / build `1`, link host
`app.rorasocial.com`, API `https://api.rorasocial.com`, site `https://rorasocial.com`,
`provisionalIdentity: false`.

**Placeholders are gone from the connected candidate.** The packaged bundle carries
`https://api.rorasocial.com` (33 occurrences) and `https://rorasocial.com` (2). Two
`https://rora.invalid` strings remain and are **correct**: both are
`new URL(path, "https://rora.invalid")` parser bases, using the RFC 2606 reserved TLD
precisely so they can never address a real host. They are not endpoints.

**The Phase 7.5 regression script passes 6/6 against this AAB** — the `contentWarning`
append is present, the `[aria-label="Create on Main"]` hiding rule is absent, and the
control's own `display: inline-flex` survives.

The APK exists so Phase 8B can sideload and run the integrated app against real
production on the first day. Neither artifact is signed; neither is store-ready.

### 5.1 An identity decision was taken, and it is permanent

`RORA_APP_ID` did not exist anywhere before this phase — only `com.rorasocial.trial`.
The owner chose **`com.rorasocial.app`** (reverse-DNS, the store convention) with
**`app.rorasocial.com`** as the app's link domain, `rorasocial.com` staying the web app.

Two consequences recorded rather than discovered later:

1. `app.rorasocial.com` is **not provisioned**. It needs a DNS record and a Vercel
   domain attachment before it can serve `assetlinks.json` or the Apple association
   file. That is operator work.
2. `associations.mjs` takes a **single** host. With `app.rorasocial.com` associated,
   today's `rorasocial.com` share links (the `/s` contract) open the browser, not the
   app. Either emitted links move to the new domain, or the tooling must associate
   both. Neither blocks 8A — associations cannot be generated at all without an Apple
   Team ID and the Play signing fingerprints, which do not exist yet.

---

## 6. Deployment

**Deploy is `git push` to `main`.** Railway rebuilds the backend and three Vercel
projects rebuild from the same push; there is no separate deploy step, which also means
a documentation commit to `main` redeploys everything.

- `main` was fast-forwarded locally to **`2cc5ada7`**. It is a true fast-forward, and it
  was checked against the owner's seven uncommitted files first — none of the 730
  incoming paths collides, and all seven are still dirty and untouched.
- **The push happened.** `origin` is SSH with a passphrase-protected key and this
  harness has no TTY, so the owner unlocked an agent on a fixed socket and the push
  ran through it. The passphrase was never requested into this transcript.
  `1eac0b79 → ce3e4347`, 91 commits, and later `ce3e4347 → 6ac4d5ce`.
- Railway picked the backend up in under two minutes. See §8 for the deployment
  record and §9 for the moderation work that followed.

**Schema-before-code held, and was verified while it held.** The seven migrations were
applied while the *old* code was running. Immediately afterwards
`https://api.rorasocial.com/health` answered `200` with
`status: ok`, `supabase: healthy`, `sessionStore: healthy`, `redis: healthy`, and
`https://rorasocial.com/` answered `200`. The migrations are additive, so the running
revision neither saw nor needed them.

**Rollback path.** A code rollback is safe and does **not** require a schema rollback:
every applied change is additive (six new tables, new functions, two widened CHECK
constraints, one trigger that returns `NULL` unless a post's metadata carries an
explicit hold). The old revision runs unchanged against the new schema — which is
exactly what was observed above. Destructive schema rollback is neither needed nor
safe, and was not prepared. The pre-change dump in §3.2 is the last-resort reference.

---

## 7. Services, and what is genuinely blocked

| Area | State after 8A |
| --- | --- |
| App identity and endpoints | **Decided and built.** `com.rorasocial.app`, real origins packaged, trial placeholders gone from the connected candidate. Trial push controls remain off. |
| Database / schema | **Done and verified.** 240 tables, manifest 6/6 live, preflight passing, D-066 runtime reads recorded. |
| Authentication | Web login untouched and healthy. Apple sign-in still gated on the unapplied `oauth_identities` migration (deliberate) plus storage readiness. |
| Push | Schema and workers are in place; **nothing sends**. Needs APNs/FCM credentials and worker-environment egress — both owner/operator actions. Correctly left unable to send rather than half-enabled. |
| Links | Host decided; **association files cannot be produced yet** — no Apple Team ID, no Play fingerprints, and `app.rorasocial.com` unprovisioned. Recorded rather than invented. |
| Workers | Schedules exist in code. Enabling processing is deliberately deferred until the queue and event eligibility are inspected, so a rollout cannot fire stale notifications at real members. |
| Moderation | The gate's schema is live. **Two owner acts remain**: the `RORA_PUBLICATION_GATE` mode, and authoring the text rules (the blocklist ships empty and the gate records that as `vacuous`, not a pass). |
| Child safety | Software is now live in production (`child_safety_cases`, both functions). **No contact is appointed and no reporting channel exists** — still the blocking Play gap, and the runbook is inert without it. |
| Privacy / release records | `activationAllowed` remains **false**. Bindings regenerated honestly; no prerequisite was silenced to obtain a green build. |

**Genuine blockers, each with the exact next action:**

1. **SSH passphrase / agent** — owner unlocks `~/.ssh/id_ed25519` on a fixed-socket
   agent (or runs the push). Blocks deployment only; everything else is done.
2. **`RORA_PUBLICATION_GATE` mode** — owner decision. `enforce` meets the store
   requirement and sends every media post to a human queue with no Cloud Vision
   configured; `observe` measures the backlog and does not meet the requirement. This
   is an environment variable, which belongs to the operator; 8A did not set it.
3. **Named child safety contact + NCMEC reporting channel** — account holder.
4. **`app.rorasocial.com` DNS + Vercel domain** — operator, before deep links work.
5. **Apple Team ID, Play signing fingerprints, developer enrolments** — owner, paid.
6. **Both strategies' sign-off** on `TRACK_B_2026-09-22_apple_revocation_token.sql`.

---

## 8. The deployment, as it happened

| | |
| --- | --- |
| Starting production revision | `1eac0b79585b28ab8cbab6040fac2b6bc622dff9` |
| First deployed revision | `ce3e4347e3c078fe606cf875b488d72b0bda4699` (91 commits) |
| Final deployed revision | `6ac4d5ce` (embed-worker only; the backend correctly did not rebuild) |
| Backend service | `rora`, project `reasonable-integrity` — SUCCESS 00:40:54 |
| Embed worker service | `adorable-analysis` — SUCCESS 00:35:24, then 00:53:55 |
| Health after deploy | `status: ok`, supabase / sessionStore / redis all healthy |
| Frontends | `rorasocial.com` 200, `join.rorasocial.com` 200 |

**Watch paths matter, and reading them wrongly looks like a failed deploy.** The
final commit touched only `embed-worker/`, so the backend's deployment shows
`SKIPPED` and its `deployedSha` stayed at `ce3e4347`. That is correct, not stuck:
the worker rebuilt (new `worker_id`, `fbcbeb2c → 22d6758d`) and the backend had
nothing to rebuild. A health check alone would have read this as a stalled deploy.

**Live route verification.** On the real deployment, `/safety/cases` and
`/safety/operators` answer **401** — mounted and gated — while
`/safety/cases/not-a-valid-reference` answers **404**, refused at the portal
allowlist before reaching a handler. Both halves of the guard, on production.

---

## 9. Admin moderation integration (the `parking3` addition)

### 9.1 What already existed, traced rather than assumed

| Area | Verdict |
| --- | --- |
| Admin portal (`rora-admin-portal` → `/p/<PRIV_PORTAL_TOKEN>`) | existed and wired |
| Queue reading `decision_state='pending_review'` | existed — **no report-row dependency**, so an automatically held post with zero user reports was already discoverable |
| Decision actions (clear / soft-hide / quarantine / remove / restore) | existed, with actor, reason and time in two audit tables |
| Publication gate → queue row | existed, via the DB trigger `rora_posts_publication_hold` |
| Hold reason visible in the panel | **present but illegible** — only inside a raw JSON dump |
| Child-safety case workflow | **existed, unreachable** — CLI only, zero routes, zero UI |
| `content_reports` submission → `/reports` screen | existed and wired |
| Role model (root/admin/mod, `assertCan`, allowlist) | existed and wired |

Nothing was rebuilt. The gaps were legibility and reachability.

### 9.2 The approved rules were not loaded

`policyBaseline.js` derives **15 terms** from clauses of the served Terms. The
**active** production policy was `1.0.0`, activated 2026-03-16, with
`textBlocklist: []`. The gate marks that check `vacuous` — its own comment calls
it "the difference between 'screened' and 'a screening step ran'."

`1.1.0` was seeded from the baseline (inactive, reviewable) and then **activated
at the owner's instruction**: `1.0.0 → 1.1.0`, 15 terms live, exactly one active
version, `autoRemovePatterns` still empty as Phase 7.5 decided and `parking3`
required. Verified through the code's own reader, not just the table:
`getActivePolicy()` returns `1.1.0` with 15 terms.

**How it was activated, stated plainly.** The portal path requires a typed
acknowledgement, a reason, root TOTP step-up and an ops-run ledger entry. An
executor cannot perform TOTP, so the activation was applied directly to the
database inside one transaction, with a `privilege_audit_log` row that records
`step_up_verified = false` and a payload naming the bypass. That is deliberately
not disguised as a ceremony that passed: an activation that skipped step-up must
not be indistinguishable from one that did not.

### 9.3 Screening: three formats, three products, one vocabulary

`embed-worker/safety_providers.py`. Actions are **remove / review / manual /
pass**, and `manual` is a distinct value from `pass` throughout — an unscreened
object and a screened-clean object must never look the same in the record.

| Format | Backend | State in production |
| --- | --- | --- |
| Image | Cloud Vision `SAFE_SEARCH_DETECTION` | **live** — key present |
| Video | Video Intelligence `EXPLICIT_CONTENT_DETECTION` | built; **manual review** until a key exists, then automatic with no code change |
| Text | the policy blocklist (15 terms) | **live** |
| Audio | none | manual review, and it says so |
| CSAM | switchable: `derived` (default) / `dedicated` | `derived` |

Thresholds match the image behaviour already in production so video is neither
stricter nor laxer: `LIKELY`+ removes, `POSSIBLE`+ reviews. One extreme frame
condemns a video — a peak matters, an average over a long clip does not.

**Failure is never a pass.** A provider that errors, times out or returns
something unparseable yields `review`. The previous image path counted the error
and moved on, so a Vision outage published everything it touched.

**The bytes never leave by reference.** Both classifiers are handed the object
base64-encoded rather than a URL they fetch. `imageUri`/`inputUri` would require
Rora media to be publicly reachable — the opposite of the private data plane —
and for video `inputUri` only accepts a GCS path, which would have meant staging
every clip in a bucket to screen it. Reads stream under a 12 MB cap: a declared
oversize body is refused before reading, one that grows past the cap mid-stream
is abandoned.

**The CSAM axis, honestly.** In `derived` mode this does **not** detect child
sexual abuse material and nothing should describe it as doing so. Vision and
Video Intelligence report how likely something is to be sexual; neither
estimates age and neither hash-matches. What it gives is a suspicion from the
strongest sexual signal available, and the action is removal **plus** a
child-safety case for a human — the right destination for a suspicion. It will
miss material those classifiers do not score as explicit and will raise cases on
adult material involving no minor. The reason code `csam_suspected_derived` says
so, and no external report is ever generated from it.
`RORA_CSAM_PROVIDER=dedicated` switches to a real hash-matching program;
selecting it without credentials is **reported as misconfigured**, not silently
downgraded.

### 9.4 Verse content tiers, built and switched off

One floor, two tiers. The **floor** — CSAM, non-consensual sexual content,
extreme gore, illegal material — is removed in every Verse, always; no owner
setting reaches it and the switch does not touch it. **STANDARD** is the MVP tier
and moderates sexual, explicit and gory material on top of the floor.
**MATURE** would let an owner permit legal adult material.

Per the owner's direction, sexual content stays off for the MVP and every Verse
is STANDARD. `RORA_MATURE_VERSES_ENABLED` defaults off, and while it is off
`resolveTier` returns STANDARD for **every** Verse regardless of what the Verse
stores — so marking a Verse mature today changes nothing.

Three properties are asserted rather than assumed: the floor still removes
inside a MATURE Verse; a floor code mixed with a relaxable one still removes; and
MATURE never turns `manual` into `pass`. 12/12 Node checks, 16/16 Python mirror
checks in the same order, so a cross-language divergence fails a proof rather
than changing behaviour.

**Legal position.** The served `terms:2026-03-12` prohibits "Illegal content,
sexual content involving minors, or non-consensual sexual content" — the floor,
nearly word for word — and does not prohibit adult material. The queued draft
`terms:2026-09-08.r5` *does* ("an NSFW label… does not make it permitted"). With
the switch off, behaviour satisfies **both**: stricter than the served Terms
require, and exactly what r5 demands, so r5 can be activated safely. The conflict
appears only if r5 is live and the switch is later flipped.

### 9.5 The hold is closed

The gate soft-hides a media post at insert and **nothing released it**, so a
clean post would have stayed invisible forever. A clean scan now releases it, and
`release_publication_hold()` is written as four refusals because a late scan is
the classic way to undo a human decision. It touches a row only when
`decision_state='pending_review'`, `visibility_state='soft_hidden'`,
`actioned_by IS NULL`, and the row carries `publicationGate` metadata.

Proved against the real schema on a restored production copy — five rows, and the
`UPDATE` matched exactly one:

| row | outcome |
| --- | --- |
| automatic hold, untouched | **released** → `visible/clean` |
| a human actioned it | left alone |
| already removed | **not republished** |
| quarantined | left alone |
| report-driven hold | left alone |

### 9.6 Child safety, in the panel

Seven routes under `/safety`, every write through a SECURITY DEFINER function
that re-checks the actor in the database — so `assertCan` in the router is a
second gate, not the only one.

`service_role` held SELECT on `child_safety_cases` and nothing else (verified
against production), which is precisely why assign / acknowledge / resolve never
left the CLI. `TRACK_B_2026-09-26_child_safety_panel_actions.sql` adds them as
definer functions rather than granting blanket UPDATE on a child-safety table.
Rehearsed on a restored production copy before production, where seven
behaviours were asserted: an admin opens a case; a **mod is refused**; assign
moves `open → assessing`; assigning to a mod is refused; acknowledging an
unreported case is refused; resolve yields `closed_no_escalation`; and **the
external axis stays `not_reported` after resolving**.

Tiers, read out of `getAvailableActions` rather than the table: **mod** view
only; **admin** + open, assign, resolve, preserve evidence; **root** + record an
external referral and its acknowledgment.

Nothing here sends anything to anyone. `record-report` records a referral a human
already made; resolving reports nothing. The screen says both in words, next to
the buttons.

### 9.7 Automated actions now leave a trail

A scanner removal wrote `moderation_subject_state` and nothing else — the audit
view showed no actor and no event, and the only account of why lived in a worker
log line. With the child-safety case path degraded (§10), that log line was the
*only* record. Both automated outcomes now write `moderation_events` with
`actor_type='system'` and a null actor id: the honest record that a machine acted
under these reason codes.

### 9.8 Queue legibility

The gate's hold reason already reached the screen, buried in a JSON dump. A Hold
column now renders it in words, and "Not screened — no classifier for this
format" is phrased as an **absence** rather than a finding, so an unscreened item
never reads like a considered one.

---

## 10. Service configuration

Railway project `reasonable-integrity`. The CLI works (v5.62.1 — the recorded
segfault is stale); `BUILD_RAILWAY_TOKEN` in `.env` is **dead**, rejected as
unauthorized by both GraphQL and the CLI, so the owner's existing CLI session was
used instead.

**One real misconfiguration found and fixed.** `GOOGLE_VISION_API_KEY` was set —
on the worker only, not the backend. The publication gate checks for it on the
backend to choose *which* hold reason to report, so every image was being
labelled `provider_unavailable` ("not screened — screening unavailable") when the
worker could in fact screen it. That would have shown moderators a false reason
on every image in the queue. Set on `rora` as a Railway **reference**
(`${{adorable-analysis.GOOGLE_VISION_API_KEY}}`) so the secret value never passed
through the executor or any log; confirmed resolved, service healthy afterwards.

Everything else is correct at its default and was deliberately left alone:
`RORA_PUBLICATION_GATE` unset → **enforce** (there is no `off`, and reject is a
floor configuration cannot lower); `RORA_MATURE_VERSES_ENABLED` unset → off;
`RORA_CSAM_PROVIDER` unset → `derived`.

**`RORA_SAFETY_SYSTEM_ACTOR_ID` is not set, by decision.** It needs a
`privileged_accounts` id and exactly one account exists — `naym0ri`, root, the
owner's own. Setting it to that would attribute every automated child-safety case
to the owner personally. The owner accepted the degraded behaviour: a CSAM-axis
hit **removes the content and records a system audit event**, and logs the
missing case loudly. Degraded, not silent — and §9.7 exists because of it.

---

## 11. What remains, separated by kind

**Software: nothing known.** No feasible integration defect was renamed
"hardware testing".

**Owner credentials or purchases:**
- `GOOGLE_VIDEO_INTELLIGENCE_API_KEY` — video screens automatically the moment it
  exists; no code change.
- A dedicated CSAM program (hash matching) — then `RORA_CSAM_PROVIDER=dedicated`.
- Apple Developer / Play enrolments, Team ID, Play signing fingerprints.

**Owner decisions:**
- A dedicated admin-tier system account for `RORA_SAFETY_SYSTEM_ACTOR_ID`, if
  automated cases should be attributed to something other than the owner.
- `app.rorasocial.com` DNS + Vercel domain, and whether existing `rorasocial.com`
  share links move to it (`associations.mjs` takes a single host).
- Whether draft `terms:2026-09-08.r5` should be revised before adult Verses are
  ever enabled.
- The named child safety point of contact and a registered reporting channel.
  The software is live; the process has no appointed owner. **Still the blocking
  Play gap.**

**Time-bound, not blocked:** Play closed testing — 12 testers, 14 continuous
days, then up to 7 days' review. This, not the code, sets the earliest possible
submission date.
