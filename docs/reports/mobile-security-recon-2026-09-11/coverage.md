# Coverage — what was examined, sampled, executed and omitted

Recon of `main @ d92adaf2` (backend deployed `9bf90273`, frontend at HEAD) between 2026-09-11T00:44Z and 06:45Z. Read-only against production; no code, data, migrations, flags, DNS/CDN rules or documents were changed. The only production writes were login/logout session rows for the established E2E account (user 28).

## 1. Subsystem and route-family inventory (the denominator)

| Family | Mount | Handlers | Auth posture | Examined | Sampled live |
|---|---|---|---|---|---|
| Main domain (`roraArch/mainController.js`) | `/rora/main` | 211 | 184 `requireAuth`; 27 public (login/signup/reset/2FA verify/legal catalog/public profile/OAuth start+callback/appeal submit/calls webhook/`/test`/`/me`) | route table extracted (`tmp/main-routes.txt`); auth, account, settings, blocks, reports, lifecycle, messaging, feed, profile handlers read | login, me, legal status, sessions, deletion status, public profile, csrf, logout |
| Public moderation (`moderationController.js`) | `/rora/main/moderation` | 4 (`report`, `bug-report`, `feedback`, `appeal`) | `requireAuth` + limits | read | anon report → 401 |
| Verse core (`verseArch/verseController.js`) | `/verses` | 107 | 98 `requireAuth`; public: `preview/:slug` (optionalAuth), `join/:token` GET, `internal/aesthetics/name` (bearer), 3 inline | route table (`tmp/verse-routes.txt`); entry, preview, invites, config, chat/DM/feed context, settings read | resolve, feed, showcase, reader, resources, invites, admin overview, config PATCH, moderation reports on 2 invite-only Verses |
| Verse sub-routers (26 mounted) | `/verses` | ~300 (reader 22, showcase 19, resources 17, hearth 25, cadence 14, prompt engine 14, moderation 8, GA 5, service outlet 4, resource packs 4, design studio 4, channel-hub profile 4, lifecycle 3, config core 3, context 3, attachments 3, support 4, signals 2, media features 2, telemetry 2, roles 2, translation 1, wall 1, reliable send 1, dock 1) | all `requireAuth` except showcase public wall/work/image (optionalAuth + public limiter) | guard patterns read for reader, showcase, resources, attachments, moderation, translation/generate | showcase runtime, reader works, resources, moderation reports |
| Realtime gateway (`realtimeArch`) | `/rora/realtime/v1` | 3 (stream, subscriptions, health) | `requireAuth` + flag + per-user limits | routes, topic authorizers, sweep, limits read | health (anon 401 / session 200 enabled), subscribe 409 |
| Share (`shareArch`) | `/s`, `/api/share` | public | OG HTML escaping read | resolve post ×3 (2×200, 1×404), URL host audit |
| Media gateway (`mediaArch`) | `/media/v1/o`, `/media/owned`, `/media/delivery-status` | 4 | per-request authorisation | router, ownedMedia, reference, storage stream, cdnPurge, runtime read | 12 header/variant/tamper probes |
| Uploads (`middlewares/multer.js`) | 6 upload configs | — | MIME allowlists | read | not exercised (no synthetic upload) |
| Admin portal + privilege API (`moderationArch/privilege`, `controlPlaneArch`, `verseSupportArch`) | `/p/<token>` | 105 + 49 + 3 + 2 + 2 | own session + TOTP + step-up | auth service, cookie, risk levels, mount read | none (no admin session created) |
| Internal identities | `/internal/control-plane/observer` (5), `/internal/connectors` (bridge) | bearer tokens | read | none |
| Waitlist | `/waitlist` | 1 | public, own limiter | skimmed | none |
| Worker (FastAPI) | Railway | 7 endpoints | bearer except 3 | read | health, debug ×2, embed/text auth probes |
| Schedulers in `server.js` listen callback | — | 9 (lifecycle, media cleanup, variant workers ×2, realtime bus, moderation review, interpretation, automation, observer, heartbeat, probe) | env/flag gated | gates read; lifecycle gate traced to the legal release check | `/health.workers` + DB timestamps |
| Frontend routes (`rora-frontend/src/main.jsx`) | rorasocial.com | 24 route entries | `Protect` wrapper | route tree, axios client, persistence, browser API and CSS inventories | 24 phone-profile page loads |

Totals: 689 backend route handlers counted (`rg` over routers), 211 + 107 tabulated line-by-line, 26 sub-router files sampled, 3 controllers read in depth (main auth/account/lifecycle, verse entry/preview/invite/config, media gateway).

## 2. Role × resource permission matrix (observed)

Legend: ✓ allowed · ✗ denied · △ allowed with a caveat · ? not verified. Service identities (observer, automation, connector bridge, worker) reach only their own routers behind separate bearer tokens and cannot act as users.

| Resource / verb | anonymous | outsider (signed in) | invited/pending | member | mod (0 rows exist) | owner | platform admin | kicked/banned | pending-deletion account |
|---|---|---|---|---|---|---|---|---|---|
| Verse preview (`/verses/preview/:slug`) | △ **full payload for invite_only/unlisted (R-001)** | △ same | △ | ✓ | ✓ | ✓ | ✓ | △ | ✗ (403 pending) |
| Resolve slug → id | ✗ 401 | ✓ id only | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ id only | ✗ |
| Enter Verse (`POST /enter/:id`) | ✗ | ✗ 403 invite_only / ✓ public+unlisted (creates subaccount) | ✗ until accepted | ✓ | ✓ | ✓ | ✓ (as user) | ✗ (membership not active) | ✗ |
| Verse feed/posts/chat/DM/boards/activity | ✗ | ✗ 404 no subaccount (live) | ✗ | ✓ | ✓ | ✓ | ✓ as member only | ✗ | ✗ |
| Resources list/get/content | ✗ | △ 200 empty list (live); content evaluator visitor→public-only when Verse allows | ✗ | ✓ | ✓ manage | ✓ manage | ? | ✗ | ✗ |
| Invites create/list/revoke | ✗ | ✗ 403 (live) | ✗ | ✗ (resolveInviteAuthority) | ? | ✓ | ? | ✗ | ✗ |
| Invite accept (`POST /join/:token`) | ✗ 401 | ✓ any holder of the token (**R-008**) | ✓ | ✓ idempotent | ✓ | ✓ | ✓ | ✓ if token valid (creates new membership) ? | ✗ |
| Owner config PATCH / design visuals / admin overview / audit | ✗ | ✗ 403 (live) | ✗ | ✗ | ✗ | ✓ (canonical lane allowlists keys) | via control plane only | ✗ | ✗ |
| Verse moderation reports (create/list/patch) | ✗ | ✗ 403 (live) | ✗ | create ✓ / list ✗ | list/patch ✓ | ✓ | platform queue | ✗ | ✗ |
| Ownership transfer / archive | ✗ | ✗ | ✗ | ✗ | ✗ | ✓ (password-free, limited 10/min) | ✓ via operations | ✗ | transfer only via deletion plan |
| Platform containment override | — | — | — | — | — | ✗ cannot lift | ✓ | — | — |
| Main posts create/edit/delete | ✗ | own only | — | — | — | — | ✓ | ✗ (ban) | ✗ |
| Main feed read | ✗ | ✓ public + own; **blocked authors not filtered (R-002)** | — | — | — | — | ✓ | ✗ | ✗ |
| Main DMs/groups/LookInto | ✗ | participants only; blocks + restrict enforced | — | — | — | — | — | ✗ | ✗ |
| Verse DMs/chat | ✗ | members only; **blocks not enforced (R-002)** | — | ✓ | ✓ | ✓ | — | ✗ | ✗ |
| Profile (public routes) | ✓ public projection (private profiles **? R-028**) | ✓ | — | — | — | — | ✓ | — | hidden |
| Reports (7 subject types) | ✗ 401 | ✓ 10/5min | — | — | — | — | queue | ✗ | ✗ |
| Blocks/restrict | ✗ | ✓ own list | — | — | — | — | — | — | ✗ |
| Account deletion / recovery | ✗ | ✓ password + 30-day hold; restore explicit | — | — | — | — | reviewed erasure op | — | ✓ recovery routes only |
| Sessions list/revoke | ✗ | ✓ own (matched on sess.user.id) | — | — | — | — | — | — | ✗ |
| Admin portal | ✗ 404 (no token path) | ✗ | — | — | — | — | password + TOTP (+ IP allowlist for root/admin) | — | — |
| Realtime topics | ✗ | self-scoped only; thread/verse topics re-authorised every 60 s | — | ✓ | ✓ | ✓ | — | dropped on sweep | ✗ (lifecycle check in routes) |
| Public media (`/media/v1/o`) | ✓ public objects only (per request) | ✓ + session-authorised private | — | — | — | — | — | — | hidden via media_account_unavailable |

Database layer: 221/222 tables under RLS; the browser holds no Supabase URL/key and PostgREST is tailnet-only, so RLS is defence in depth. Privileged backend clients bypass RLS; the server checks above are therefore the authority.

## 3. Rora-specific lifecycle results

| Journey | Result | Evidence |
|---|---|---|
| Eligible signup/login and return login | Login/return verified live; signup traced in code (3 steps, email code, birthday + legal acceptance server-side, eligibility decision serialised per session) — not executed (would create an account) | session-probe.json; authOnboardingService.js:380-660 |
| Ineligible/missing birthday | Server: `requireAuth` blocks all non-recovery routes with `birthday_required`; under-16 self-declaration → `holdAccount` + eligibility review (403) — code only | requireAuth.js:80-104; signupEligibilityService.js |
| Expired/revoked session | Logout → `/me` 401 live; revocation = row delete (sessionModel) | session-probe.json |
| Public vs private Verse access | Non-member denied on 8 routes live; preview leak (R-001) | session-probe.json; private/preview-anon.json |
| Join/invite/removal | Code traced: token 32 bytes, expiry ≤30 d, atomic use count, containment gate; kicked = membership status not active → subaccount unresolvable | verseService.js:18506-18800; verseModel.js fetchSubAccountUser |
| Owner/member/mod/admin same sensitive action | Owner-only config PATCH verified as non-owner (403); owner path read; admin path via control-plane operations (not exercised) | session-probe.json |
| Public post + fresh upload, retry, replacement, warm cache, removal | Delivery/caching/tamper verified live on an existing public post; upload/retry/replacement/removal rely on the 2026-09-10 live receipts (now deployed) + live purge counters; **not re-run with a fixture** | live-probes.md; host-and-db-observations.md |
| Private attachment sender/recipient/outsider | Code: session-authorised streaming after chat authority; raw origin closed (400/404 live for legacy paths); **not exercised with a fixture** | mediaArch, attachmentRoutes.js |
| Cross-Verse resources / shared bytes | Evaluator and `assertSameVerse` read; removal preserves other references (`retained_current_reference` rows exist) — **not exercised** | verseResourceService.js; media_object_cleanup |
| Realtime reconnect after role/membership/session change | Sweep every 60 s re-authorises; lifecycle check on stream open; **reconnect not exercised** | realtimeHub.js:274-320 |
| Report/block/enforcement | Routes and schemas read; 0 real reports/blocks/appeals exist; enforcement gaps R-002; **no synthetic drill run** | reportSchema.js; blockService.js |
| Account deletion/recovery/final cleanup | Request (password, hide, close Verses, revoke other sessions, notices), cancel, recovery screens read; purge manifest 40+ tables read; **scheduler blocked (R-003)**; no isolated lifecycle fixture run | accountDeletionService.js; accountDeletion.js |
| Phone navigation/keyboard/media/offline | 24 emulated page loads, back navigation, large text, reduced motion; **no device, no keyboard/offline test**; native portions untested (no app exists) | phone-walk.json, screens/ |

## 4. Tests executed in this pass (all read-only or emulated)

| Test | Environment | Result |
|---|---|---|
| `npm audit --omit=dev` backend + frontend | workstation, registry | 0 / 0 vulnerabilities |
| `node scripts/security/scan-secrets.mjs` | workstation | 4 placeholder findings (R-013) |
| Production DB metadata queries (policies, grants, functions, buckets, aggregates, function bodies, WAL settings) | tailnet pooler, `application_name=recon-readonly`, statement timeouts | see host-and-db-observations.md |
| Public HTTP probes (health, headers, PWA files, worker, ports, DNS, direct origin) | workstation | live-probes.md |
| Authenticated authorisation probes (established E2E account) | production | session-probe.json |
| Media delivery matrix (HEAD/GET/Range/304/variants/tamper/origin) | production | live-probes.md |
| Phone-profile walkthrough with axe | Chromium 1208 headless, iPhone 14 + Pixel 7 profiles, unthrottled | phone-walk.json + 22 screenshots |
| Data-host inspection | ssh over tailnet, read-only | host-and-db-observations.md |

Existing suites were **not** run (memory pressure + one-heavy-op rule; their scope and last results are recorded in the referenced reports): 370 backend test files (73 contract, 17 pgproof, 6 liveproof, 67 unit-style, 206 other), 158 frontend visual specs, 61 in-source contract tests. Their harnesses need either the production DB (pgproof/liveproof) or a local server; the pgproof/liveproof classes write to production tables and were deliberately not executed.

## 5. Important omissions and unknowns

- Not exercised live: upload families, private attachment access, resource links across Verses, invite acceptance, ownership transfer, deletion lifecycle, report→action→appeal, realtime reconnect, admin operations, OAuth linking, calls (LiveKit not configured locally; production unknown).
- Not readable: Railway environment variable names/values (flags for lifecycle scheduler, media cleanup, realtime, heartbeat inferred from behaviour); Vercel project settings; Cloudflare zone settings (behaviour observed instead); GitHub Actions results.
- Not audited exhaustively: every `supabase.from()` filter for property-level injection; every sub-router handler body (26 files sampled by guard pattern); Design Studio contract validators beyond the paint-token regexes; the admin portal's 105 privilege routes beyond authentication.
- Performance: no throttled network or mid-range device measurement; numbers are Chromium emulation on broadband.
- Backups: OVH-side snapshot configuration not checked (no OVH API access); host shows none.
