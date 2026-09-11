# Rora — security, mobile readiness and system maturity recon

Packet `docs/reports/mobile-security-recon-2026-09-11/` · executed 2026-09-11 00:44–07:00 UTC · brief `docs/parking.md` · source `main @ d92adaf2` (backend deployed `9bf90273`, frontend at HEAD) · reconnaissance only, nothing changed in production.

Companion files: `findings.json` (36 records R-001…R-036), `coverage.md` (inventory, permission matrix, tests, omissions), `store-readiness.md` (Apple/Google matrices), `estimates.csv` (44 tasks), `evidence/` (receipts, screenshots, baseline manifest), `progress.md`. Raw slugs, ids and payloads are in the git-ignored `private/` folder.

## 1. Decision summary (one page)

**Overall verdict.** The web beta is in better shape than most beta social products: authentication, session handling, the Verse boundary, media delivery, admin controls, dependency and secret hygiene are strong and were verified live. It is *not* yet operable with confidence for growth, and it is *not* submittable to either store. Confidence: high on what was probed live (auth, Verse boundary, media delivery, database posture, data host), medium on code-only conclusions (blocks, uploads, jobs), low on anything native (no app exists).

**Is there a demonstrated issue needing attention in the live beta now?** Yes, four:

1. **R-004 No automated backups.** The production database and object storage on the OVH host have no scheduled backup, WAL archiving is off, and the newest copies are two manual dumps from 2026-09-03. Data loss since cutover is unrecoverable today. High.
2. **R-003 Account deletion cannot complete automatically.** The lifecycle scheduler is provably blocked by the legal-release *activation* gate (`activationAllowed:false`), so 30-day purges and retention pruning never run; nothing else schedules them. No request has aged yet. High.
3. **R-001 Invite-only and unlisted Verse previews are public.** The preview route checks for a visibility value (`private`) that does not exist; anonymous callers get the full preview (description, owner identity, hero images, counts) of the 43 invite-only Verses. Entry, feed, chat, resources and admin routes hold. Medium.
4. **R-002 Blocks are not enforced in the Main feed or inside Verse feed/chat/DMs.** Enforced in Main messaging, LookInto and recommendations only. No blocks exist yet. Medium.

Also worth fixing this week: R-005 (Overview cover GIFs requested from the API origin and blocked by CORP), R-010 (Verse creation and a few list routes without limits), R-014 (the in-effect Privacy Policy is silent about the AI transfer that Verse generation performs and still says deletion is manual).

**Is the private-data/Verse permission model sound?** In the examined scope, yes: a non-member was refused on every sensitive Verse route live, per-Verse identity requires an *active* membership row, owner-only mutations are owner-checked, invites are 32-byte tokens with expiry and atomic use counts, resource access is a pure role-derived evaluator, and August's RLS repairs are present in the live policies. Untested: cross-Verse resource links, channel-hub attachment bytes, config-core command allowlists, ownership transfer, private profiles via the public profile API (R-028), and everything the worker and admin operations do.

**Does the media lifecycle permit normal public uploads while protecting restricted content and completing removals?** Yes, on the evidence available: the public gateway authorises every request, references are HMAC-signed (tampering → 404), buckets are private, raw origins are closed, share payloads carry only gateway URLs, browser TTL is 0 with edge TTL 300 s (3600 s versioned), CORP/nosniff are correct, and the purge queue shows generation 298 processed 298 as of 2026-09-11 01:48 UTC. Ordinary uploads need no manual review; five operator-directed exceptions expire 2027-09-10 (R-036). Residual: client-declared MIME types are not sniffed and EXIF is not stripped (R-009).

**Which mobile architecture fits?** **Capacitor wrapping the existing web UI**, with the app origin set to `https://rorasocial.com` so the existing `api.rorasocial.com` session cookie is same-site. The frontend is 192k lines of DOM/CSS-driven UI with nine Verse layouts already tuned for phones (221 `dvh`, 117 safe-area, 127 overscroll uses), no HTML sinks, no tokens in storage, SSE realtime and cookie auth — all reusable as-is. React Native would rebuild every screen (estimated 64–159 engineer-days before packaging) for no security or policy benefit. The PWA path is a useful interim but not a store outcome.

**What must be built or adapted?** A bounded 2–4 day spike (cookie/CSRF/SSE/OAuth inside WKWebView and Android WebView), the Capacitor shell, system-browser OAuth with App Link return, Sign in with Apple, deep links (AASA/assetlinks), push (APNs/FCM) with token lifecycle, resume/reconnect handling, route-level code splitting (today one 3.6 MB JS chunk), a client-version contract, crash/error reporting, phone a11y fixes, packaging and two questionnaires.

**What prevents submission today?** Apple: no binary/Mac toolchain, no Sign in with Apple (4.8), no filtering mechanism (1.2), AI transfer undisclosed (5.1.2), deletion purge blocked (5.1.1(v)). Google: no binary, Child Safety Standards page + contact (Social category), web deletion path prominence, block gaps, and — if the developer account is a post-Nov-2023 personal account — a 12-tester/14-day closed test.

**Realistic work range.** Shared repairs 19–58 engineer-days (likely 34). Capacitor route to submission-ready 30–76 (likely 48) on top; full parity another 9–24. React Native alternative 64–159 before packaging. Calendar: first installable proof ≈ week 3, credible tester beta ≈ week 7–9, submission-ready ≈ week 11–14 (Google's 14-day test runs inside that), full parity +4–6 weeks — assuming one owner working with agents ≈ one engineer-equivalent, a Mac with Xcode 26 obtained by week 2, and enrollments started immediately. Irreducible owner/external items: enrollments and identity verification, Mac and physical devices, 12 testers, App Review rounds, legal wording approvals, backup storage target, DMCA agent, Railway flags.

## 2. Architecture and deployment map

```
 Browser / future app ──HTTPS──► Cloudflare (proxy, media cache) ──► Railway: backend-logic (Express 5, node 22)  ── tsnet bridges ──► Tailnet ──► OVH VPS "rora-data-vps"
        │                          │ (direct origin also reachable)       │  session store (pg), rate limits (Redis @ Railway)          │   self-hosted Supabase: Postgres 17.6 (:6543 pooler),
        │                          │                                       │  SSE realtime bus (Redis pub/sub)                            │   Storage (:8000 via envoy), GoTrue, PostgREST (tailnet only)
        ├─► Vercel: rorasocial.com (SPA), landing., join.                  ├─► Resend (email), Google/Discord OAuth, Giphy, LiveKit (unconfigured), OpenAI/Anthropic (Verse generation)
        │                                                                  ├─► Railway: embed-worker (FastAPI; embeddings, media scan; bearer)
        │                                                                  └─► Admin portal served at /p/<token> (own session, TOTP, IP allowlist)
```

Trust boundaries and privileged actors: (1) the browser holds only a session cookie and a readable CSRF cookie; (2) the backend is the sole authority — it uses the Supabase service role and `pg`, which bypass RLS, so server checks are essential and RLS is defence in depth; (3) the data plane is unreachable from the internet (ufw allows tailscale0 only; public ports closed); (4) three non-browser identities (observer, automation, connector bridge) and the worker use separate bearer tokens on separate routers mounted before cookies/CSRF; (5) the admin portal is a separate account system with TOTP and step-up. Caches intervene only at Cloudflare for `/media/v1/o/` (GET/HEAD) and in-process for account block verdicts (30 s) and session validation (15 s). Jobs that outlive a request: variant-layer poller and drift scan (healthy, 887/887 and 28/29 runs), media cleanup/purge (live), realtime authority sweep (60 s), moderation review, interpretation, automation, observer (gates not readable), account lifecycle (blocked), heartbeat/probe (stale since 2026-09-03).

Source ↔ deployment reconciliation: `/health` reports `deployedSha 9bf90273` (2026-09-10 14:40 -0700); HEAD is five commits later, all frontend/docs, so the backend is effectively current; the served bundle contains class names from those five commits, so the frontend is at HEAD; the September 10 media repair commit `6beda348` is an ancestor of the deployed SHA and its five migrations are in the 29-row `rora_legal_migrations` ledger. Old "pending deployment" notes are closed. Full manifest: `evidence/baseline-manifest.json`.

Flows traced (UI → route → server check → storage → cleanup) are tabulated in `coverage.md §3`; the Verse recipe inventory observed live: predefined `aesthetics` (Mode 1, per-versetype subaccount; `tech`/`car`/`anime` are `coming_soon` in `verseVisuals.js`, which explains the September 10 "availability gate" — intentional, not a defect) and self-Verses on `hybrid_club`, `reader`, `showcase_wall`, `channel_hub`, `collection_atlas`, `discovery_loop` templates (55 active: 43 invite-only, 6 unlisted, 6 public; roles owner 60 / member 48 / mod 0). Creation-time visibility and recipe are owner-mutable through allowlisted config-core commands; recipe identity is frozen in the canonical lane.

## 3. Security assessment

References pinned: OWASP ASVS 5.0.0 (V3, V6, V7, V8, V12, V16), OWASP API Security Top 10 2023, OWASP MASVS 2.x/MASTG for the prospective app.

**Threat model in one paragraph.** Anonymous attackers reach only login/signup/reset/legal/public-profile/share/preview and public media; the preview leak (R-001) is what they get. A malicious normal account is bounded by per-request eligibility/ban gates, rate limits on most writes (gaps in R-010), and the Verse boundary; the abuse it can still do is post-block contact (R-002) and unbounded Verse creation. A compromised account keeps a 30-day rolling session but every other session is revocable and password change/reset/deletion revoke; ban propagation ≤30 s. A malicious Verse owner cannot lift platform containment, cannot inject HTML/JS (no sinks; paint tokens reject `url()`), cannot widen resource access (evaluator narrows only) and cannot write recipe identity. An abusive uploader is limited by MIME allowlists, size caps, private buckets and nosniff delivery; EXIF and mislabelled bytes remain (R-009). A compromised service credential would reach its own router only; the worker token, if unset, fails open (R-012 note). Untrusted external content is fetched server-side only from fixed providers (Giphy, Openverse/Pexels adapters, worker) — no user-supplied URL fetching, so no SSRF surface was found.

**B. Authentication, sessions, eligibility — strong (R-030).** Session regeneration on login, device stamping, rolling 30-day httpOnly/Secure/SameSite=None cookie aligned with idle timeout, timing-safe double-submit CSRF (exempt only for bearer/webhook/OAuth-callback/waitlist/portal paths), CORS allowlist with credentials (two dev origins are always allowed — harmless but tidy up), email-code 2FA with hashed single-use codes and attempt caps, generic password reset that revokes all sessions, password change requiring the current password, deletion requiring the password, OAuth `state` on the strategy, connect intent only from the session, no auto-link on email match, redirect targets allowlisted. Every authenticated request re-checks eligibility review, pending deletion, legal acceptance, birthday validity and bans. The 16+ boundary is server-enforced on signup (both flows), on OAuth completion, and retroactively: 38 of 40 accounts lack a birthday and are forced through completion; an under-16 declaration holds the account for review rather than silently passing. Deviations: enumeration by design (R-006), per-request fan-out and fail-closed coupling (R-007), unbounded sessions (R-026).

**C. Verse and resource authorization — sound where tested (R-031), one leak (R-001), one semantic gap (R-008).** Live non-member results on two invite-only Verses: feed 404, showcase 404, reader 404, resources empty, invites 403, admin 403, config PATCH 403, moderation 403. Mass assignment: the canonical lane rejects unknown keys before merge; the legacy lane deep-merges `builder_config` but classifies patches through `mutationSafety`; visibility/slug twins are mirrored atomically. Hidden-in-UI is not hidden-in-API for previews (R-001). Containment (`restricted`/`quarantined`) is a platform-owned table enforced by class at every declared surface with a contract test that fails if a call site disappears. Database layer: 221/222 tables under RLS, two `USING(true)` policies by design, no anon-admitting policy qual, app functions callable by PUBLIC run as the caller; the gateway is tailnet-only and the bundle carries no Supabase key.

**D. Uploads, delivery, CDN, removal — strong (R-032), two design notes (R-009, R-011).** Lifecycle per the September 10 repair (staging → bytes → alias registration → finalize on parent commit → 24 h expiry cleanup with 5-minute leases) is deployed; the cleanup and cache-invalidation queues show recent completions. Delivery facts measured live are in `evidence/live-probes.md`. Removal: prefix purge (query variants and old signing keys covered), browser TTL 0, edge 300/3600 s; a warmed edge copy can outlive removal by at most the edge TTL until the purge runs. Not re-tested with a fixture this pass.

**E. Rendering — strong (R-033).** No HTML sinks in four apps; links carry `rel="noopener noreferrer"`; presentation tokens reject `url()`/`expression`/`@import`; share OG HTML escapes; API CSP is strict. The SPA itself has no CSP header (add one before a WebView shell). A WebView shell would inherit no known XSS; the main-frame navigation risk comes from `window.open` (14 sites) and external links, which Capacitor should route to the system browser.

**F. Realtime, queues, AI, abuse — mixed.** Realtime gateway is live in production (63 connections opened/closed, 130 subscriptions granted), authorises per topic, re-authorises every 60 s, drops on backpressure, caps 8 connections/user and 5000 total; stream requests appear as "failed" in browser logs only because navigation aborts long-lived SSE. Jobs: variant workers healthy; media cleanup live; account lifecycle blocked (R-003); heartbeat stale (R-025); moderation media scan never fed (R-015). AI: Verse generation sends the identity and description to the routed model (OpenAI/Anthropic adapters, model policy table), limited to 10/hour/user, owner-gated afterwards; interpretation/automation run through the control-plane engine with policy and risk levels, so a model output cannot become an unrestricted command — traced at the registry level only. Abuse: limits exist on nearly every sensitive route; gaps and uncapped `limit` parameters in R-010.

**G. Administration, infrastructure, supply chain — strong controls, one critical omission.** Admin: TOTP mandatory, IP allowlist, lockout, audit, 8-hour strict cookie, step-up on the three highest risk levels, emergency lockdown with recovery allowlist (R-034). Secrets: none in tracked source (scanner hits are placeholders, R-013); `.env` backups on the workstation (R-027). Dependencies: 0 advisories. Network: data host tailnet-only with ufw; API origin bypassable (R-011). Release: push-to-main deploys backend and three frontends; `/health` exposes the SHA; migrations are applied by hand with a hash ledger (29 entries); the legal release guard binds source fingerprints and can fail a Vercel build. **Backups: none automated (R-004).** Restore was proven once during the August migration (`infra/vps/restore-database.sh`, row counts identical), never since.

## 4. System maturity (rubric 0–4; confidence separate; weakest dimension named)

| Subsystem | Level | Confidence | Weakest consequential dimension |
|---|---|---|---|
| Auth / sessions / eligibility | 3 Repeatable | high | Availability coupling on the per-request gate (R-007) |
| Verse lifecycle / permissions | 2 Functional (→3 after R-001) | high on entry/feed/admin, medium on sub-recipes | Preview vocabulary drift; no live proof for transfer/archive/cross-Verse resources |
| Posts / feed / search / discovery | 2 Functional | medium | Block filtering absent in feed reads; uncapped page sizes |
| Messaging / realtime | 2 Functional (Main DMs 3) | medium | Verse DM/chat ignore blocks; reconnect/resync not exercised |
| Media / CDN / removal | 3 Repeatable | high | Fixture-based removal proof not repeated this pass; MIME sniffing |
| Resources / ChannelHub | 2 Functional | medium | No live exercise of links, attachments, cross-Verse references |
| Moderation / admin | 2 Functional (controls 3) | medium | Zero real cases processed; no automated filtering |
| Legal / account lifecycle | 1 Fragile | high | Purge scheduler blocked; policy text mismatches |
| Worker / background jobs | 2 Functional | medium | Scheduler gates unobservable; heartbeat stale; scan pipeline idle |
| Deployment / versioning | 2 Functional | medium | Manual migrations; no client-version contract; rollback undocumented |
| Recovery / backups | 1 Fragile | high | No automated backup; RPO 8 days and growing |

Growth notes (labelled scenarios, no stress test): at 100 active users the current single Railway instance and 11 GB data host are far from limits (feed p50 ≈ 25 ms after the plan-cache fix; auth gate adds 4–5 reads/request). At 1,000, the auth-gate fan-out and uncapped lists become the first pressure point; Redis-backed limits and Supavisor transaction pooling are already in place. At 10,000, public media egress through Cloudflare is the main cost lever (private media streams through the backend). RTO/RPO are unknown until R-004 is fixed.

## 5. Mobile route comparison and recommendation

| Route | Reuse | Decisive evidence | Risks |
|---|---|---|---|
| **Capacitor + existing web UI (recommended)** | ~95% of screens and logic unchanged; backend unchanged except deep-link return, push tokens, client-version contract, Sign in with Apple | 747 JS/JSX files of DOM/CSS UI with phone contracts already implemented (phone shell ≤599.98 px, sheets, safe areas, `dvh`, reduced motion 72 uses); cookie+CSRF auth works cross-site in a WebView when the app origin is `https://rorasocial.com` (same-site with `api.rorasocial.com`); SSE works in WebViews; no localStorage tokens; zero HTML sinks | Apple 4.2 perception (mitigate with native features); startup cost of one 3.6 MB chunk (split); WKWebView cookie/OAuth behaviour must be proven by the spike; `window.open` sites need routing |
| React Native / Expo | API client, contracts (`shared/`, registries, catalogs) reusable; every screen and all nine Verse layouts rebuilt | Same security posture, no policy advantage; 64–159 engineer-days before packaging | Two UIs to keep in sync; Design Studio/Command Panel would lag for months |
| PWA install | Immediate, no store | Add manifest + service worker (R-020) | Not a store outcome; iOS push/badging limits; no App Review path |

Verses inside one app are configured content: manifests in `verses.compiled_payload` rendered by React blocks shipped in the bundle; no code is downloaded or executed, so Apple 2.5.2/4.7 are not triggered and one binary serves every Verse.

What would change the recommendation: the spike shows WKWebView cannot hold the API session cookie reliably, or measured startup on a mid-range Android device after code splitting exceeds ~3 s, or Apple rejects on 4.2 after native features are added.

Native integration items (status · evidence · effort class): auth in system browser + App Link return — adaptation (R-021, M); token/cookie storage — reusable (cookie only; logout wipes; verify WebView cookie persistence in the spike, S); deep links for `/join/:token`, `/s/*`, email links — new (AASA/assetlinks + router, M); photos/camera/files — reusable via `<input type=file accept=image>` (27 file inputs) + optional Camera plugin (S); share/download — adaptation (`navigator.share` used in 2 files; `?dl=1` downloads need the Filesystem/Share plugin, S); push — new (APNs/FCM, backend token table, revoke on logout/deletion, L; distinct from today's in-app inbox); sleep/resume/network loss — adaptation (SSE reconnect on `resume`, retry toasts exist, draft persistence: only `main.messages.openThreadId` in sessionStorage, M); API compatibility — new (R-022, S); app identity/signing/entitlements — new (owner enrollments; no Mac locally, M); certificate pinning/attestation — not needed for first beta (no specific threat; backend authorization is sound for unofficial clients).

Usability/performance observed (Chromium emulation, unthrottled broadband, not a device): cold login FCP 1.05 s with 3.1 MB transferred; warm pages 0.2–0.3 s FCP; feed 38–40 requests, Android profile 1.5 MB of images; no horizontal overflow on any of 24 pages; axe 0 violations on 7 of 8 audited pages (verses hub: 3 serious ARIA attribute issues); 5 of 13 interactive targets under 24 px on login; Android back from the Verses hub returns to the feed; 200% text and reduced motion render without overflow. Native cold start, battery, keyboard and screen-reader behaviour remain future validation work.

Scopes: **smallest credible mobile beta** — account (signup, login incl. Apple/Google/Discord, 2FA, reset), legal pages and consent, feed, Verse hub/preview/join/enter, Verse runtime for all recipes as they render today, posting with media, Main and Verse messaging, report/block, settings (sessions, deletion), share, push, deep links. **Full parity** adds Command Panel, Design Studio, Verse creation/generation, connectors, calls (unconfigured today), admin tools stay on the web (hide their entry points in the app rather than ship broken controls).

## 6. Store verdicts (detail in `store-readiness.md`)

Apple — not submittable: R-016 Sign in with Apple, R-015 filtering, R-014 AI disclosure, R-003 deletion completion, plus toolchain (Xcode 26 since 2026-04-28), Capacitor privacy manifest, reviewer fixture, App Privacy answers, age rating. Google — not submittable: R-017 child-safety page and contact, R-018 deletion web path, R-002 block enforcement, Data safety, target API 36, personal-account closed test (12 testers × 14 days) if applicable, identity verification. Both: no binary exists.

## 7. Phased work

- **Phase 0 — before further web-beta growth (≈2 weeks):** R-004 backups + restore drill; R-003 lifecycle scheduler gate + visibility; R-001 preview guard; R-002 block enforcement; R-005 Overview assets; R-010 limits; R-014 AI disclosure and deletion wording; R-013/R-012/R-025 hygiene; one moderation drill (R-029).
- **Phase 1 — mobile foundation (≈3 weeks):** spike T-20; Capacitor shell; code splitting; client-version contract; native OAuth + deep links; SPA CSP; a11y fixes; upload sniffing/EXIF.
- **Phase 2 — tester beta (≈3–4 weeks):** push; resume/reconnect; crash/error intake; Sign in with Apple; device QA; TestFlight/internal testing; Google closed test starts.
- **Phase 3 — submission (≈2–3 weeks + review):** child-safety page/contact; deletion web page; filtering baseline; questionnaires, ratings, screenshots, reviewer fixture; packaging; App Review rounds.
- **Later:** full parity items, origin protection, session caps, enumeration policy, RN not pursued.

## 8. Estimates (bottom-up in `estimates.csv`)

| Bucket | Low | Likely | High |
|---|---|---|---|
| Shared backend/security/legal repairs (T-01…T-16) | 19.25 | 34 | 57.5 |
| Capacitor: proof + beta + submission (T-20…T-34) | 29.5 | 47.5 | 76 |
| Capacitor: full parity extras (T-50, T-51) | 9 | 15 | 24 |
| React Native alternative (T-40…T-44, replaces the Capacitor bucket) | 64 | 103 | 159 |

Engineer-days assume one owner working with agents as roughly one engineer-equivalent and include verification. Calendar is dominated by external steps that code speed does not compress: enrollments and identity checks (days), Mac/Xcode access, physical devices, the 14-day closed test, App Review rounds (1–3 days each), and legal approvals. The single largest uncertainty is the WebView session/OAuth behaviour; the 2–4 day spike (T-20) resolves it before the shell is built.

## 9. What is already strong

Session and credential handling; the per-request eligibility/legal/ban gate; the Verse containment register with source-level contract tests; the media gateway design (per-request authorization, signed references, private buckets, CDN-safe headers, prefix purge with a durable queue); the admin control plane (two factors, IP allowlist, risk-tiered step-up, engine-only mutations, emergency lockdown); a data plane that is invisible from the internet; clean dependencies and tracked source; a legal catalog with hashed documents and a DB-side current pointer; an extensive contract/pgproof/liveproof test culture (370 backend test files) and honest prior reports that this recon could verify rather than repeat.

## 10. Owner summary

Rora's web beta protects accounts, conversations, Verse boundaries, media and admin powers well, with high confidence on the paths probed live. Four things need attention now: set up real backups, unblock the deletion/retention scheduler, stop serving invite-only Verse previews to strangers, and make blocks reach feeds and Verse chat. Recommended mobile route: Capacitor around the existing web app with a same-site app origin, proven by a short spike first. Likely effort: ~34 engineer-days of shared repairs plus ~48 for a submission-ready Capacitor app (~15 more for full parity), roughly 11–14 calendar weeks to submission with your enrollments, a Mac, devices, testers and legal sign-offs on the critical path. Examined: 318 routes line-by-line and 26 sub-routers by pattern, the database and host posture, 24 phone-emulated pages and 40+ live probes. Unverified: uploads, private attachments, cross-Verse resources, deletion end-to-end, moderation drills, admin operations, Railway variables, OVH snapshots, and everything native.
