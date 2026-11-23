# 2.2.19z (server): uptime monitor, the five test triages, the forms nit (23 Nov 2026)

Request #2661 (owner, 23 Nov: "I want an uptime monitor set up in the admin portal"). Branch `server/refine`, not released
(the release comes with android's 2.2.19z part).

| Part | State |
|---|---|
| Migration 68 (`uptime_checks`, `uptime_incidents`) | **Applied to production** 23 Nov 20:26:46Z, verified, live catalog checked, D-066 read through the API's runtime client |
| Checker on the data VPS (`infra/vps/uptime-check.py`, `rora-uptime.timer`) | **Written and tested, NOT installed.** `check_go` refused the install: `vps-uptime-install` is not an allowed side effect of this task. A read-only run of its checks from the VPS passes |
| TEST alert, 10-minute run | **Not done** (needs the install) |
| API database-outage alert | On `server/refine`, ships with the 2.2.19z API |
| Admin portal "Uptime" page + `GET /platform/uptime` | On `server/refine` (portal rebuilt into `priv-portal-dist`), ships with the 2.2.19z API |
| The five "look" tests (#2659 A9) | **All five are stale tests, none is a bug.** Both privacy questions answered below; tests now pin the behaviour |
| Forms nit | **Fixed** on `coord/assess-2219y` (`c306598a7`): no model names |

Commits on `server/refine`: `204eb29f5` (migration 68 + proof), `655a9667f` (checker), `6bf680ef6` (page, route, outage
alert), `2750fbffa` (test triage), then this report.

---

## 1. Uptime monitor

### 1.1 Design, and where it differs from the coordinator's design (and why)

The coordinator's design stands: a systemd timer on rora-data-vps every 60 s, 10 s timeout, four targets, storage in the
production DB, an incident after 2 failed checks in a row that closes on the first pass, Resend email on open and close,
and the API covering the VPS-down case. Changes:

1. **The admin portal has no host of its own.** It is served by the API at a concealed path (`/p/<PRIV_PORTAL_TOKEN>/`,
   `routes.js:46-63`), so "the admin portal's host" is `api.rorasocial.com`. Its check requests the concealed path and
   expects the portal shell (`data-portal-base`). That catches a deploy that loses the portal mount while `/health` is
   fine. The token goes in the same root-only file as the Resend key. The URL is never logged, stored or emailed: rows
   carry only the target key `admin`.
2. **Cloudflare challenges a bare client from the VPS.** From rora-data-vps, `curl https://api.rorasocial.com/health`
   gets `403` with `cf-mitigated: challenge`. With a named user agent it gets `200`. The checker sends
   `RoraUptime/1.0 (+data-vps; https://rorasocial.com)`. A challenge is recorded as its own code (`edge_challenge`), so if
   Cloudflare ever starts challenging the checker, the incident says so rather than looking like an API outage.
3. **"Two failed checks in a row" means at most 5 minutes apart.** A failure before a gap in the checker's own runs (a
   VPS reboot) followed by one failure after it does not open an incident.
4. **Uptime % comes with coverage.** Uptime % = passing checks / checks made; coverage = checks made / minutes in the
   window. A window the checker didn't watch reads "watched 3.5 %", never as 100 % up.
5. **Owed emails are kept in the database** (`uptime_alerts_due_v1`). A failed send is retried on each run for 2 days
   (at most 30 attempts). A "back up" email is sent even when the "down" email never got through, and then says so.
6. **The TEST dry run sends exactly one email** (the "down" one, subject `[TEST] …`, body starting
   `THIS IS A TEST ALERT`). Its close is recorded but not emailed, as the request asks ("one alert … then closes it").
7. **Checks are kept raw for 90 days** (4 targets × 1440/day × 90 ≈ 520k rows, about 50 MB with indexes). The checker
   prunes once an hour, in batches of at most 20,000. Incidents are kept. Neither table holds personal data.

**The blind spot, plainly: if the API and the data VPS are both down at once, no alert is sent.** The checker can't run
without the VPS, and the API can't email about a database it can still reach if it is down itself. The page and both
emails say this.

### 1.2 Migration 68: receipt

Files: `backend-logic/scripts/sql/PLATFORM_SWEEP_2026-11-23_68_uptime_monitor{,.verify,.rollback}.sql`.

- **Tables:** `uptime_checks` (target, checked_at, ok, http_status, latency_ms, error_code, is_test) and `uptime_incidents`
  (target, is_test, started_at = 1st failure, opened_at = 2nd, closed_at = 1st pass, first/last error, failed_checks,
  open/close alert times, alert_attempts).
- **Held by the database:** one check per (target, time); at most one open incident per target (partial unique index); an
  ok check has no error code and a failed one always has one (written as two implications, so neither side can be NULL);
  named CHECKs on every key and code.
- **Functions** (owner `postgres`, SECURITY INVOKER): `uptime_record_check_v1` (insert + move the incident, serialized per
  target with an advisory lock), `uptime_alerts_due_v1`, `uptime_mark_alert_v1`, `uptime_prune_v1`, and
  `uptime_overview_v1` (the page).
- **Grants:** RLS on, no policy, on both tables. `service_role` has SELECT on both tables and EXECUTE on
  `uptime_overview_v1` only. anon/authenticated/PUBLIC have nothing. The writer functions are owner-only (the checker
  runs as `postgres` through `docker exec supabase-db psql -U postgres`).

**Proof on a disposable PostgreSQL 17** (`node tests/uptime2219z.pgproof.mjs`): **12 passed**. Covered: apply, re-apply
refused, verify as service_role, anon/authenticated refused, service_role can't write or call the writers, open on the
2nd failure, close on a pass, duplicates, the 5-minute rule, one open per target, row shape, owed emails (including TEST
and the 30-attempt cap), the overview as service_role, prune at 90 days, and rollback then re-apply. The fixture gives
anon/authenticated/service_role Supabase's default grants, so the REVOKEs are what keeps them out.

**Production** (`check_go production-migration`: go):
- rehearsal in one rolled-back transaction: passed, `migration_68_verify_ok`;
- apply: started 20:26:46.421Z, committed by 20:26:46.472Z, verify `migration_68_verify_ok`;
- **live catalog** (from the data VPS): 8 + 12 columns; constraints `uptime_checks_{pkey,target,http_status,latency,
  error_code,shape}` and `uptime_incidents_{pkey,target,first_error,last_error,failed_checks,alert_attempts,order,
  close_alert}`; indexes `uptime_checks_target_time` (unique), `uptime_checks_checked_at`, `uptime_incidents_one_open`
  (unique, partial), `uptime_incidents_opened_at`; `relrowsecurity` true and 0 policies on both; table ACL
  `{postgres=arwdDxtm, service_role=r}`; function ACLs `{postgres=X}` except `uptime_overview_v1`
  `{postgres=X, service_role=X}`; sequences `{postgres=rwU}`;
- **D-066, through the backend's own runtime client** (`/app/backend-logic/shared/supabaseAdmin.js`, PostgREST as
  service_role, in the live container, 20:27:04Z): `uptime_checks` count 0, `uptime_incidents` count 0,
  `rpc('uptime_overview_v1')` → keys `daily, generatedAt, hourly, incidents, targets`; its insert into `uptime_checks`
  was refused `42501`, and its call of `uptime_record_check_v1` was refused `42501`.

### 1.3 The checker (data VPS): written, tested, not installed

- `infra/vps/uptime-check.py` (Python 3 stdlib; the VPS has 3.14): four targets at once, 10 s each, records them in one
  `psql` call, sends owed emails through `https://api.resend.com/emails`, prunes at minute 7. `--test-incident` runs the
  dry run on target `test-dryrun`: two real failing requests to a closed local port, then a passing one.
- `infra/vps/rora-uptime.service` (root, for the docker socket and the root-only secrets; `ProtectSystem=strict`,
  `NoNewPrivileges`, 128 MB, 50 s) and `rora-uptime.timer` (`OnCalendar=*:*:00 UTC`, `AccuracySec=1s`).
- `infra/vps/install-uptime.sh`: copies, compiles, `systemd-analyze verify`, enables the timer. It never writes the
  secrets file.
- **Tests:** `python3 infra/vps/test_uptime_check.py`: **13 OK**. Covered: classification (health needs 200 + `status
  ok`; `edge_challenge`; body markers; transport codes), SQL literals only from validated values (an injection-shaped
  target is refused), four targets with the token and three without, emails (label and codes only; no key, address,
  token or `/p/` in any subject, body or log), TEST marking, a run recording 4 checks in one statement then sending and
  marking, a failed send counted rather than marked, and prune once an hour.
- **Read-only run of its checks from the VPS** (23 Nov ~20:47Z; the checker's own `fetch`, no DB write, no email, nothing
  installed): api `200` ok 272 ms, app `200` ok 352 ms, site `200` ok 169 ms. The admin target needs the token, so it
  wasn't run.

**Why it isn't installed:** `check_go` for the VPS install answered `go: false`: "action `vps-uptime-install` is not in
task server-task.allowed_side_effects [web-deploy, api-deploy, production-migration, client-build-check,
admin-portal-build, backend-dependency-update]". Installing a root systemd unit on the data host isn't an API or web
deploy, so I did not file it under another name.

**What the install does, once allowed (about 20 minutes):**
1. Write `/etc/rora-uptime/alert.env` (root, 0600) straight from the live API container's environment, piped and never
   printed: `RESEND_API_KEY` (the API's send-only key), `EMAIL_FROM_ADDRESS`, `ALERT_TO` =
   `RORA_MAINTENANCE_ALERT_EMAIL`, else `RORA_MEDIA_ALERT_EMAIL` (the operator address the maintenance alerts already
   use; only the second is set today), and `PRIV_PORTAL_TOKEN`. Nothing is needed from the owner.
2. `sudo ./install-uptime.sh` (enables the timer).
3. `uptime-check.py --test-incident`: one `[TEST]` email to the operator address; the incident closes.
4. Watch 10 minutes: expect 40 checks, 0 non-test incidents; the page's data via the D-066 client.

### 1.4 The VPS-down case: the API's database-outage alert

`backend-logic/roraArch/services/databaseOutageAlert.js`, started in `server.js` after the automation scheduler
(production only, so a laptop pointed at a dead database can't email the operator):
- every 20 s, the same probe `/health` uses (`supabase.from("rora").select("id").limit(1)`, 5 s cap);
- after **2 minutes** of continuous failure: one email `Rora is DOWN: Database (seen from the API)`. When a probe passes
  again: one `Rora is back UP: … (down about N min)`. A refused send is retried once a minute. If the "down" email never
  got through, no "back up" email is sent;
- route: `RORA_MAINTENANCE_ALERT_EMAIL`, else `RORA_MEDIA_ALERT_EMAIL`, through the existing `sendTransactionalEmail`.
  With the database down, the sender's mode lookup (`system_settings`) fails within the client's bounded 10 s and falls
  back to env `EMAIL_SENDER_MODE`, which is `resend` in production (checked). `emailSender.js` is unchanged;
- in memory, per process. A restart during an outage starts the 2 minutes again. One Railway replica today; with more,
  each replica would email.

Tests: `npx vitest run tests/databaseOutageAlert2219z.test.mjs`: **6 passed**. Covered: under 2 minutes sends nothing;
one DOWN then one UP and no repeats; route order; no route is logged and nothing thrown; retries; no URL, account or
provider text in the message.

### 1.5 Admin portal "Uptime"

- `GET /platform/uptime` (`privilegeRouter.js`, `view_platform_health`, admin and above, no-store), allowlisted
  (`privPortalRouteAllowlist.js`). `roraArch/services/uptimeService.js` reads `uptime_overview_v1` and shapes it. All four
  targets are always listed (state `unknown` until checked), with uptime % and coverage per window and labelled
  incidents. A missing migration answers `503 uptime_migration_missing`, any other read error `503 uptime_unavailable`.
- `rora-admin-portal`: destination **Platform → Uptime** (`/uptime`, AccessGate `view_platform_health`) and
  `UptimeScreen.jsx`. It shows **Now** (state, last check, response or error code, uptime 24 h / 7 d / 30 d with
  "watched x %" under 95 %, 24 h p50/p95), **Response time** (the existing `TimeSeriesChart`; 24 h by hour or 30 d by
  day, one line per target, gaps shaded), **Incidents** (the 50 newest; TEST marked; which emails went) and the blind
  spot, stated. It refreshes every 60 s. `TimeSeriesChart` gained two optional props (`unit`, `labelOf`); their defaults
  keep every existing chart as it was (Growth's 9 visual tests pass).
- Rebuilt into `backend-logic/priv-portal-dist` (`check_go admin-portal-build`: go): `index-ZcdfkV_Y.js`, CSS unchanged.
- Legal bindings: `server.js` and `privilegeRouter.js` re-recorded in `shared/legal/release.json`;
  `assertLegalArtifactIntegrity({verifySources:true})` PASS. `node tests/commandPanelFreeze.contract.mjs` 9813/9813.
- Tests: `tests/uptimeAdminRoute2219z.test.mjs` **5 passed** (admin 200 with the shape; MOD 403 with nothing read; 503
  codes; empty answer). Together with `privilegePortalRouteAllowlist`: 54 passed. `privilegeDevProxyParity`,
  `privilegeListContracts`, `childSafetyL1Chunk2`, `takedownRequests`: 82 passed. `privPortalMount`,
  `privPortalProductionBoundary`, `privPortalRequestClass`, `privilegeRouteContracts`: 88 passed. Playwright
  `tests/visual/uptime.spec.ts` **3 passed** (admin view: rows, states, %, coverage, chart in both periods, incidents
  with TEST, the blind spot; a missing migration is named; a MOD is refused and not offered the page) and
  `growth.spec.ts` 9 passed. Screenshot: `rora-admin-portal/test-results/uptime/uptime-admin.png` (local).

---

## 2. The five "look" test results (#2659 A9): triage

| Test | Verdict | Evidence | Change |
|---|---|---|---|
| `verseInviteDeepLink` (private Verse preview) | **Stale tripwire, intended behaviour, not a leak** | The exact string it looked for went on 1 Sep (`f77e4440b`). The rule now lives in `versePreviewAccess` (owner/member → full; public/unlisted → full; invite_only/private → only a valid Verse-scoped invite, which gets the **name only**) and, for a denied signed-in viewer, the catalog card (`verseCatalogPreview.js`, MAIN-B5 C5-3.04.2, owner round 3: "every Verse can be previewed"). | The tripwire now asserts behaviour: a non-member never gets the full preview, an invite for another Verse admits nothing, the invitation card is the name only, signed out gets nothing, and the catalog card has no stats or content. **19/19** |
| `verseLifecycleReadPaths` (terminal Verses) | **Stale source checks; the exclusion is intact** | `fetchVerseById(verseId, { includeTerminal = false, columns = "*" })` still adds `.not("status","in",TERMINAL_STATUS_IN_LIST)` by default (`verseModel.js:3661-3666`); only the signature gained `columns` (`2210d8129`). Look Into's filter moved to `lookIntoDiscovery.js:63-68` (`63daa339f`). The preview rule moved to the access contract. | Regexes updated. The preview rule is now checked for **every** terminal and birth status × every visibility (denied, even for the owner), dormant = members only, and no catalog card for a non-active Verse. **14/14** |
| `intelligenceExecution` (deadline timeout) | **Stale fixture** | It drove `aesthetic_naming`, which the release containment refuses before any request (`legalInputBoundary.mjs:5-10`), so it got `ai_input_review_required` instead of a timeout. | The timeout test runs on the live `translation` workload (POSSIBLY_PROCESSED, 1 attempt, never repeated). Added: `aesthetic_naming` is refused with 0 requests. **13/13** |
| `anthropicAdapter` (2 request-shape checks) | **Stale comparisons** | Both compared the legacy seam with the adapter for aesthetic naming. The seam now refuses naming and images before any request (`modelProvider.mjs:272`), so there was no seam body. The adapter is only reached through `execute.mjs`, which enforces the same boundary first. | Now: the seam refuses naming and image input and sends nothing; the adapter still builds an image part as the Anthropic block, in order; Haiku effort stripping is compared byte for byte on a live call kind (recipe routed to Haiku). **16/16** |
| `verseB6S2AdminConfigRoutePgProof` D4 (one write on a refusal) | **Test race, not a write by the refusal** | The "write" was an `INSERT` into `verse_owner_audit_events` by **actor 7 (the owner)**: D3's fire-and-forget audit landing inside D4's window. The stranger (8) has no row; the 403 path writes nothing. | `settle()` before D4's mark. R2 compares with its own before-state. **12/13.** R1 still fails in this harness: the identity-text hook fails closed (PS-SAFE-API-011, by design) and the disposable stack has no moderation engine |

**The two privacy questions, answered.**
- *Is `getVersePreview` answering for a private Verse a leak?* **No.** No Verse can be `private` today: creation and the
  owner's privacy setting allow only `invite_only`, `unlisted` and `public` (`translationRoutes.js:379`,
  `controlTaxonomy.js:60`), and production has 0 `private` rows (35 public, 10 invite_only active). For an `invite_only`
  Verse, a signed-in non-member gets the catalog card: the Verse's name, tagline/description (not for catalog-only
  listings), its listed pictures (owner 19 Nov: "invite-only Verse pictures are shown to non-members where the Verse is
  listed") and the author by the anonymity rule, with the button "Request to join". Never content, members, rooms, stats
  or activity. Signed out: nothing. A valid invite: the name only. The owner's "black with the star" rule (19 Nov) is
  about **link previews** of non-public things (`/api/share/preview`, the generic Rora card). That path is separate and
  unchanged.
- *Can a deleted Verse be read anywhere?* **Not through any user or admin route that goes through `fetchVerseById`**.
  Terminal = archived, discarded, deleted. They are excluded by default. The only opt-ins are the lifecycle authority (the
  owner's archive/restore), the outreach-draft closer (closes a draft's Verse, returns nothing), and two operator scripts
  (`certifyVerseLifecycle`, `exportV2GateEvidence`). The preview of a terminal Verse is a 404 (null row → denied → no
  catalog card). Limit of this answer: the backend also has 119 direct `verses` reads in 68 files outside
  `fetchVerseById`. The A3 audit pinned the user-facing ones (feed, Look Into, discovery, routing, entry, Channel Hub, all
  passing above), but I did not re-audit all 119 in this turn.

---

## 3. Forms nit

The live routing, from `intelligence_calls` (30 days to 23 Nov): since the 16 Nov switch, Verse setup ran on
**`claude-opus-5-5`** (framing, recipe, structure) and **`claude-sonnet-5-5`** (overrides), through the routing rules'
`deep`/`balanced` policies. No Haiku 4.5 and no Sonnet 5 (those names are in the API's env `TRANSLATION_MODEL_*` and
`RORA_INTELLIGENCE_MODEL_*`, which the routed Core path does not use for these calls). Since no form answer needs a model,
the names were dropped:
- `docs/store/store-forms-2219y.md:30`: "go to **Anthropic** (Claude). No form answer needs a model name, and the model
  can change with routing."
- `docs/store/assessment-2219y-2026-11-23.md` F1 evidence: the live routing above.

Pushed on `coord/assess-2219y` as **`c306598a7`**. **`069309304`** on top is an **empty duplicate** with the same message.
I re-ran the commit after a `git fetch` (run without the agent socket) reported `publickey`. I didn't force-push to remove
it; the content is `c306598a7`'s.

---

## Tests run (exact)

| Command | Result |
|---|---|
| `node tests/uptime2219z.pgproof.mjs` | 12 passed |
| `python3 infra/vps/test_uptime_check.py` | 13 OK |
| `npx vitest run tests/databaseOutageAlert2219z.test.mjs tests/uptimeAdminRoute2219z.test.mjs tests/privilegePortalRouteAllowlist.test.mjs` | 54 passed |
| `npx vitest run tests/privilegeDevProxyParity.test.mjs tests/privilegeListContracts.test.mjs tests/childSafetyL1Chunk2.test.mjs tests/takedownRequests.test.mjs` | 82 passed |
| `npx vitest run tests/privPortalMount.test.mjs tests/privPortalProductionBoundary.test.mjs tests/privPortalRequestClass.test.mjs tests/privilegeRouteContracts.test.mjs` | 88 passed |
| `npx playwright test tests/visual/uptime.spec.ts tests/visual/growth.spec.ts` | 3 + 9 passed |
| `node tests/verseInviteDeepLink.contract.mjs` | 19/19 |
| `node tests/verseLifecycleReadPaths.mjs` | 14/14 |
| `node tests/intelligenceExecution.contract.mjs` | 13/13 |
| `node tests/anthropicAdapter.contract.mjs` | 16/16 |
| `node tests/verseB6S2AdminConfigRoutePgProof.mjs` | 12/13 (R1: harness, above) |
| `npx vitest run tests/setupDisclosure.test.mjs` | 2 passed |
| `node tests/commandPanelFreeze.contract.mjs` | 9813/9813 |
| `assertLegalArtifactIntegrity({ verifySources: true })` | PASS |

(Vitest and node suites with `SUPABASE_URL=http://127.0.0.1:9 SUPABASE_SERVICE_ROLE_KEY=x`.)

## Unresolved

1. **VPS install, TEST alert and 10-minute run:** blocked on `check_go`, which needs a `vps-uptime-install` side effect
   for this task (or the owner's word). Everything else for it is ready (§1.3).
2. R1 of `verseB6S2AdminConfigRoutePgProof` needs the moderation engine in that harness (a test-harness gap).
3. An observation, not changed: an idempotent replay of an owner config save (D3) writes a second `owner.config.patched`
   audit row although nothing changed. Audit semantics belong to the owner.
4. The 119 direct `verses` reads were not re-audited (§2).
5. Production state this turn: migration 68 only. No API or web deploy; the page and the outage alert go out with the
   2.2.19z release. The temporary Railway SSH key `rora-2219z-ops` was added and removed again, and its container temp
   files were deleted.
