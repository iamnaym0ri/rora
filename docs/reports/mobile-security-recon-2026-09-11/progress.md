# Recon progress — mobile-security-recon-2026-09-11

Brief: `docs/parking.md` (Sept 11, 2026). Packet: this directory. Sensitive receipts: `private/` (git-ignored). Scratch: `tmp/` (git-ignored).

## Baseline (chunk 0) — IN PROGRESS
- Repo `/home/iamnaym0ri/projects/rora`, branch `main`, HEAD `d92adaf2` (2026-09-10 16:51 -0700), 11 dirty paths (docs/parking*.md + report asset dirs), local == last-known origin/main; `git fetch` cannot run (passphrase SSH, no agent).
- Live API `https://api.rorasocial.com/health` 200 at 2026-09-11T00:45:52Z: supabase/sessionStore/redis healthy, `deployedSha 9bf90273…`.
- Machine: 7.9 GB RAM, ~1.7 GB free, swap 1.8/2.0 GB used, load 0.36, disk 892 GB free. Keep one heavy op at a time.

## Chunks
- [ ] 0 Baseline map (apps, services, hosts, versions)
- [ ] 1 Auth / sessions / eligibility
- [ ] 2 Verse + resource authorization matrix
- [ ] 3 Uploads / delivery / CDN / removal
- [ ] 4 Rendering / injection
- [ ] 5 Realtime / queues / worker / abuse limits / AI
- [ ] 6 Admin / infra / supply chain / backups
- [ ] 7 Mobile route + native integration + phone UX
- [ ] 8 Store matrices (Apple / Google)
- [ ] 9 Maturity rubric per subsystem
- [ ] 10 Bounded validation runs
- [ ] 11 Findings, estimates, packet assembly

## Unresolved access
- (none yet)

## Chunk 0 — Baseline DONE (2026-09-11T01:00Z)
- Backend deployed `9bf90273` (2026-09-10 14:40 -0700) includes 6beda348 media repair; HEAD is +5 commits, all frontend/docs → backend effectively at HEAD. Served frontend bundle `index-D8KdJtO4.js` (3.68 MB single chunk + vendor) contains class names introduced in the 5 newest commits → frontend at HEAD. `VITE_RORA_REALTIME:"1"` inlined.
- Hosts: api → Railway (`rora-production-94a0.up.railway.app`, direct origin reachable, Cloudflare proxied); web/landing/join → Vercel; data plane → OVH VPS (`rora-data-vps.tail3e8e6b.ts.net`, tailnet only — public IPv4 ports 22/80/443/53/5432/6543/8000 all closed from the internet at 01:05Z); Redis → `redis.railway.internal`; embed worker → `adorable-analysis-production.up.railway.app` (bearer enforced: 401/403 observed; `/debug/sys` + `/debug/imports` unauthenticated).
- DB (Postgres 17.6): 222 public tables, 221 RLS, 162 policies; only 2 `USING(true)` policies (user_profiles authenticated SELECT; waitlist anon INSERT). Aug findings on verse_invites / chat rooms recursion are FIXED in live policies. anon holds table grants on 84 tables (RLS-gated). 187 functions executable by PUBLIC incl. ~20 app functions (none SECURITY DEFINER except get_app_user_id). Storage: 3 buckets, all private; rora-media 454 objects.
- Accounts: 40 rows, 38 with NULL birth_date, 0 active in last 30d (last_login 2026-06-17), roles: 1 distinct. Sessions: 76. Verses: 55 active (43 invite_only / 6 unlisted / 6 public). Posts 3274 public / 18 private. Memberships owner 60 / member 48 / mod 0.
- Migration ledger `rora_legal_migrations`: 29 rows, latest 2026-09-10T18:15Z (user-media set).
- npm audit (prod deps): backend 0, frontend 0 vulnerabilities (2026-09-11T00:50Z).
- Toolchain: no Xcode/Java/Android SDK/adb/gradle; Playwright 1.58.2 + chromium/webkit present; docker present.
- Access gaps: Vercel token scoped to another team (403); Railway token is not a project token; `git fetch` blocked (passphrase SSH); WebFetch session-limited at 00:55Z (retry policy pages later).
- 9 parallel subsystem agents were killed by a session rate limit at ~00:58Z with no output; recon continues single-threaded.

## Chunks 1–8 — investigation DONE (2026-09-11T06:10Z); packet writing next
- Auth: session rotation on login, rolling 30d cookie (httpOnly/Secure/SameSite=None), double-submit CSRF (timing-safe), per-request eligibility+lifecycle+legal+ban gates in `requireAuth`, email-code 2FA (hashed, single-use, attempt caps), reset revokes all sessions, deletion/password change require password. Login and signup deliberately disclose account existence + linked providers (design decision). Legacy `/register` returns 410.
- Verse boundary (live, test account 28, two invite-only Verses): feed/showcase/reader 404, invites/admin/moderation/config 403 — holds. `GET /verses/preview/:slug` serves invite-only Verses to ANONYMOUS callers (200, 13.7 KB: title/tagline/description/author/hero/stats) because the guard tests `visibility === "private"` while the stored vocabulary is public|unlisted|invite_only.
- Blocks: enforced in Main messaging, LookInto, verse bridge, reader/showcase runtimes, recommendations; NOT consulted by Main feed RPCs, Verse feed/chat/DM (`verseService` has zero blockModel references). 0 block rows today.
- Media: per-request authorization on the public gateway (viewerId null → public else session); live headers `public, max-age=0, s-maxage=300` (`?v=` 3600), CORP cross-origin, nosniff, ETag/304, Range 206, cf MISS→HIT; share API projects media (no raw storage URLs). Multer trusts client MIME (no magic bytes) but SVG/HTML types are not allowlisted and delivery sets Content-Type from the record + nosniff. Purge = Cloudflare prefix purge, `media_cache_invalidation` generation 298 == processed 298 (updated 2026-09-11T01:48Z) → cleanup scheduler is live in prod.
- Jobs: `startAccountLifecycleScheduler` is provably blocked (`assertLegalReleaseReady` fails: activationAllowed=false, terms selection mismatch) → no automatic deletion purge / retention pruning; 0 deletion requests exist yet. Variant poller/drift healthy (887/887, 28/29). Heartbeat table last tick 2026-09-03. Realtime gateway ENABLED in prod (63 connections opened/closed; sweep 60s).
- Admin: portal at concealed `/p/<token>`, password+TOTP mandatory, IP allowlist for root/admin, 8h strict cookie, step-up on 3/7 risk levels, audit on failed logins. 0 live admin sessions.
- Infra: data host reachable only over tailnet (ufw allow tailscale0 only; public 22/8000/6543/5432 closed); 12 healthy containers 10 days; disk 14%; **no automated backups** (timers/cron none; `/opt/rora-data/backups` empty; two manual dumps from 2026-09-03 in `/home/ubuntu/rora-backups`, 57 MB; `archive_mode=off`); unattended-upgrades enabled. Secret scan: 4 placeholder hits only.
- Rendering: zero `dangerouslySetInnerHTML`/innerHTML sinks in the three apps; links `rel="noopener noreferrer"`; CSS paint tokens reject `url(`/`expression`/`@import`; share OG HTML escaped.
- Mobile: no PWA manifest/SW/AASA; one 3.6 MB JS chunk + 1.9 MB CSS, 0 lazy routes; cookie auth; Google/Discord OAuth only; no client version contract; no crash/telemetry SDK. Phone emulation walk (24 pages, Chromium iPhone 14 / Pixel 7 profiles): cold login FCP 1.05 s / 3.1 MB, warm FCP 0.2–0.3 s, axe 0 violations on 7 of 8 audited pages (1 on verses hub), no horizontal overflow, Android back sane.
- Store sources fetched 2026-09-11: Apple guidelines 1.1/1.2/2.1/2.5.2/4.2/4.7/4.8/5.1.1(v)/5.1.2, account deletion, SDK requirements (Capacitor listed), upcoming requirements (Xcode 26 since 2026-04-28), App Privacy details; Google UGC, Child Safety Standards (applies regardless of minors), account deletion, target API (36 from 2026-08-31, extension to 2026-11-01), 16 KB (2027-02-01), personal-account closed test (12 testers/14 days), account verification, Data safety.

## Packet assembled (2026-09-11T07:00Z)
- Written: report.md, findings.json (36), coverage.md, store-readiness.md, estimates.csv (44 tasks), evidence/{baseline-manifest.json, live-probes.md, host-and-db-observations.md, policy-sources.md, legal-current-excerpts.md, session-probe.json, phone-walk.json, screens/ (22 jpg, 2.1 MB)}.
- Verified: docs/ is outside every Vercel root and the backend Docker context; `private/` and `tmp/` are git-ignored; nothing committed or pushed (brief: no automatic commit).
- Cleanup: E2E sessions logged out after each run; no fixtures created; probe scripts kept in tmp/ (ignored) for the repair agent.
- Unresolved access: Railway env values, Vercel settings, GitHub Actions status, OVH snapshot config, Cloudflare zone settings (behaviour observed instead); `git fetch` blocked by passphrase SSH.
