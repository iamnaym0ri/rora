# Release 2.2.13: install reconciliation, release verification and readiness snapshot

`server-verify-release` / `server-mwa4mynu-vtp8b`, on both install receipts (android #2390, iMac #2391), with the
coordinator's note (owner results, 10 Nov).
- **Release commit R:** **`c1e0562f607591bb36cc0bd63363f01a8894f86e`** (release-source #2382). Live under the owner's grant
  (receipt `cf5dfde9`); deploy-verified (#2385, `release-2-2-13-verification.md` at `659da416`).

**Verdict: RELEASE-VERIFIED.** Both installs bind to R and preservation holds. Live `/health` = R.
- **The owner's results** (10 Nov, `phone-tests-2213.md`, held by the coordinator; not on a remote branch here): tests
  complete on both phones; "some small defects here and there", not itemized. The owner judges 2.2.13 stable and accepts
  it as the beta base.
- **Recorded as owner-accepted-stable with unitemized minor defects.** No per-line pass is claimed beyond what the owner
  stated.
- Read-only throughout: no device work, social action, build, deploy, variable, SQL write or email.

## 1. Install receipts

| Phone | Binding to R | Artifact | Preservation |
|---|---|---|---|
| A16 (android #2390) | `release` = R; frontend tree `6fd85b54…`; the new entry `index-DzlDWcR1.js` contains r11 and matches the installed app | debug APK sha256 `0e647eb4…4d13`, 25,116,760 bytes; installed = built; 1 in-place install; same development certificate `2883ac87…1556`; packaged manifest: `CallService` `exported=false`, `foregroundServiceType` microphone, `FOREGROUND_SERVICE_MICROPHONE` present. Receipt `install-receipt.json` at `b9e5e328`, sha256 **`dcf3ebd7…9f3d`**: matches the message's artifact hash (re-hashed here) | Account 30. 5 snapshots, all rows byte-equal; drafts 5 → 5, actions 1 → 1, 0 mutations; working = durable; no manual storage change |
| iPhone (iMac #2391) | Exact R, tree `d8c6b93f…`; tracked product source clean | ZIP sha256 `79af2339…dd70`; 1 in-place install (receipt 6772); installed entry `index-D3A-Gvur.js`, 5/5 hashes; `UIBackgroundModes` audio | Account 28 on Main; all 16 rows preserved across 4 snapshots. The receipt commit `b13eacdf` is local to the iMac (not pushed), so the message's evidence lines are carried |

**Live:** `/health` 200 ok, `deployedSha` = R. 19 workers; only `essential.account_deletion` is non-ok (review-pending).
Known content `ready`, with the alert route present.

## 2. Register

| ID | Before | After | Proof |
|---|---|---|---|
| PS-REL-2213 | fixed-unverified | **verified** | live (#2385) + installed on both phones (#2390, #2391) + the owner accepts 2.2.13 as stable (unitemized minor defects) |
| PS-FUNC-APP-118 (video blank, no camera prompt) | open | **verified** | The owner stated "video both ways" on the 2.2.12 builds (10 Nov). The same call code ships in R, which both phones now run |
| PS-FUNC-APP-121 (iPhone joined muted) | open | **fixed-unverified** | The 2.2.11 mic-only preflight (`4a00f9e2`) is in R. The owner's call acceptance does not itemize the iPhone's mic state, so the owner's word is needed to close it |
| PS-FUNC-API-501 | verified | verified | carried (installed proof from 2.2.9) |

## 3. Readiness snapshot (for the owner's beta and store evaluation; names and counts, read-only, 10 Nov ~03:55Z)

**(1) Registers** (open / fixed-unverified):
- server 25 / 82, android 12 / 55, imac 10 / 41 (after this turn's register updates).
- Open by severity: P0 4, P1 9, P2 24, P3 10.
- **Store and legal blockers (P0):**
  - imac 703: Apple sign-in is unavailable while Google and Discord are offered (App Store);
  - android 410: the Play closed test needs the app registration;
  - server 041: 10 of 14 legal requirements are false (needed for activation);
  - server 013: the CSAM-handling register entry is stale now that automated NCMEC reporting is live; it needs re-triage.
- **What a beta user would notice:**
  - call edge cases: imac 751/754/764/765, server 121;
  - image upload timeouts on slow links: imac 717/722;
  - the Android deletion entry under the navigation area: 404;
  - Reader attachment and focus glitches: 474/473/750;
  - `www` app links: 078/741;
  - a posting progress island, a feature request: 119.

**(2) Operations:**
- **Backups:** the newest verified recovery point is `rora-recovery-20261109T041932Z.cms` (289 MB). Its off-site copy was
  verified by download (7 off-site points; the operator read it 10 Nov 02:14Z). It is about 24 h old on a daily 04:15 UTC
  timer. The data host is not readable from a relay turn.
- **Monitoring:**
  - `/health` (19 workers);
  - the Sentry error tracker (`RORA_ERROR_TRACKER_DSN` present since release 2);
  - alert emails (child safety, media, takedown, maintenance, the NCMEC hand-off) to `rora-contact@rorasocial.com`.
- **No external uptime monitor in source or infra.** Railway's healthcheck and restart policy are service settings, and
  whether Railway's crash emails reach the owner is UNKNOWN (owner settings).
- **API, about the last 24 h** (04:11Z 9 Nov to 03:51Z 10 Nov, four deployments): **50,435 requests, 0 5xx**; 976 4xx,
  271 3xx (`http24h.json`).

**(3) Beta-scale limits:**
- **Measured (audit role):**
  - 42 accounts, 1 created in the last 30 days;
  - 70 Verses;
  - database 773 MB, Postgres 17.6;
  - **max_connections 100, with 43 in use at near-idle** (self-hosted Supabase on the OVH host; its CPU, RAM and disk are
    UNKNOWN).
- **Plans are UNKNOWN (owner consoles):** Railway (API), Vercel (web), LiveKit (calls via `LIVEKIT_URL`) and Resend (all
  auth email: sign-up and password reset).
- **Likely first limit:** the email sender, if Resend is on its free tier (100 emails a day, 3,000 a month): about 100
  sign-ups or resets a day.
- **Then database connections** (57 free at idle) under concurrent load, and LiveKit minutes if the beta is call-heavy.

**(4) Store-facing facts:**
- **Account deletion:**
  - in the app: Settings → "Deactivate or Delete Account";
  - on the web: `/delete-account` (Settings on web or app, or email), with a 30-day recovery period.
- **Live (200) on rorasocial.com:** `/privacy`, `/terms`, `/contact`, `/child-safety`, `/delete-account`,
  `/community-guidelines`, `/takedown-request`, `/legal/upcoming`.
- **Support email:** `rora-contact@rorasocial.com`.
- **Reviewer demo account:** none known, and none created by the sweep. The owner creates one at store registration.

**(5) Legal:**
- **`activationAllowed=false` means:** users today accept terms 2026-03-12 and privacy 2026-09-05, plus the interim notices
  (safety checks, release 2, backups, GIFs, deletion, Cloudflare). Terms r10 and privacy r11 are published as upcoming:
  effective 2 Dec, noticed 31 Oct, with no new clock. A beta can run on the current documents.
- **Before 2 Dec:**
  - 10 release requirements (`contact_and_market_scope`, `origin_and_cdn`, `retained_copies`, `deployed_scheduling`,
    `provider_configuration`, `mailbox_delivery`, `absence_and_removal`, `age_and_regions`, `advance_notice`,
    `admin_data_handling`);
  - the release evidence;
  - then the owner's activation grant at the seal.

Evidence:
- `evidence/release-2-2-13-release/readiness.json` (audit-role queries, recorded);
- `evidence/release-2-2-13-release/http24h.json` (route patterns and counts only);
- `evidence/release-2-2-13-release/health.json`.

MAIN UI TOUCHED: none (verification). SWEEP-SOCIAL delta 0. Skills used: none.
