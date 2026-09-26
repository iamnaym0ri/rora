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
- **The push is held.** `origin` is SSH, `~/.ssh/id_ed25519` is passphrase-protected,
  and this harness has no TTY, so `ssh` cannot prompt and every push fails instantly
  with `Permission denied (publickey)`. The owner is unlocking an agent on a fixed
  socket; the passphrase was deliberately never requested into this transcript.
- Currently deployed revision, read from the live service:
  `deployedSha 1eac0b79585b28ab8cbab6040fac2b6bc622dff9` — the pre-merge `main`.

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
