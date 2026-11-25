# Store all-clear (read-only) and the store-forms refresh to 2.2.19z.7 (server, 25 Nov 2026)

Request #2821 (owner, through the coordinator). The owner starts the Play and App Store consoles on this verdict.

**Verdict: GO.** Nothing found blocks store work. The non-blocking observations are in §3.

Everything in Part 1 was read-only, between 04:14Z and 04:25Z on 25 Nov:
- no deploy, no environment variable, no database write, no email or push;
- no account was used (28 and 30 untouched).

Reads went through:
- the data VPS: `psql` under `default_transaction_read_only=on`, and systemd state;
- Railway's GraphQL API and HTTP logs, plus `railway logs`;
- Vercel's API;
- the public `/health` and `/rora/main/legal/catalog`.

Only the local CLI logins of Railway and Vercel were refreshed (`whoami`).

## 1. Part 1: production, one line each

| Check | Result |
|---|---|
| API | `/health` ok, `deployedSha` `cef38ab04…` = `prod-pin` `cef38ab04`; deployment `83f4ba38` SUCCESS, still the latest; no Railway service moved since 2.2.19z.7 (read before and after) |
| Website | production `dpl_FkKWxQdModWKrawFH26YjSy7EAkE`, aliased on rorasocial.com, www and app; all three serve `assets/index-CCiykoBM.js` |
| 5xx since 2.2.19z.6 | **0** of 4,884 requests on `83f4ba38` (its whole life, from 00:01:08Z; 2xx 3,822, 3xx 1,038, 4xx 24). Railway HTTP logs, paged |
| Errors since 2.2.19z.6 | API logs (8,162 lines, 00:01Z–04:16Z): **1 error**, `essential.action_receipts` `essential_job_failed` at 02:11:02Z, a single run (it succeeded on the next run; no `error_code` and no `first_failed_at` now). `platform_client_errors` seen since 23:57Z: **0**. **Sentry: not readable from rora-Server** (no Sentry API token here); see §3 |
| 2 Dec legal job | **armed: 14 of 14, `activationAllowed: true`**, effective date 2026-12-02. `essential.legal_activation` runs every minute (last 04:14:04Z, no error, `{"activated":0}`). Inspection (`inspectScheduledActivation` on the deployed `shared/legal` files, identical to `cef38ab04`, and the live notice row): now not due, **no issues**; at 2026-12-02T00:00Z due, selecting terms r13 + privacy r20, **no issues**. Served today: terms 2026-03-12, privacy 2026-09-05 (correct until 2 Dec) |
| Push, 24 h | **no deliveries at all** in 24 h: iOS production 0 delivered / 0 failed; iOS sandbox 0 / 0; Android 0 / 0. Live installs: iOS 1 (sandbox, the owner's dev build; last seen 04:11Z), Android 1; **0 iOS production installs** (none exist before TestFlight/App Store). **No new APNs errors**: the only error ever is `BadEnvironmentKeyInToken` at 24 Nov 01:47Z (the old key, before #2782) |
| Uptime monitor | VPS `rora-uptime.timer` every minute; last checks 04:15:01Z on admin, api, app, media-queue and site, each 1,440 checks in 24 h. Failures in 24 h: **2 single api checks** (503 at 24 Nov 16:22:01Z and 20:04:01Z, both before 2.2.19z.6; neither opened an incident). **Open incidents: 0** |
| Embed worker | `adorable-analysis` `b81b0a3b` **SLEEPING** (by design). Queues: `moderation_media_jobs` 398 done + 104 skipped, **0 pending**; `verse_embedding_jobs` 244 done; `verse_seed_embedding_jobs` 4,880 done. Nothing stuck |
| Backups | **today's run** `rora-recovery.service` 04:18:30–04:20:05Z, `Result=success`. Local set: 7 points, 19 Nov 04:20Z → 25 Nov 04:19Z. Off-host set: `listed`, 8 objects, oldest 18 Nov 04:15Z |
| VPS listing publisher | listing published **04:20:03Z** by that run (the first timer-driven run since the 2.2.19z.5 install); `review_required` false |
| Deletion auto-verifier | **7 pending, outcome `waiting`**; next checks 6 Dec (2), 12 Dec (3), 15 Dec (2); **0 overdue**, 0 exceptions; `essential.account_deletion` runs every minute, no error |
| Admin queues (count, oldest open) | moderation: content reports **0 open** (3 resolved), Verse moderation reports **0**; takedowns **0 open** (1 decided, "removed"); held text **0**; child-safety submissions **0**; bug reports **0 open** (4 resolved) |
| Essential jobs | all 18 succeeded at 04:14Z, none failing |

## 2. Part 2: the store forms

`coord/assess-2219y` **`f8318adeb`** (on `32a7028d4`, fast-forward, `[skip ci]`), `docs/store/store-forms-2219y.md`:
- **Source of both store builds:** `release/2.2.19z.7` = `8e4a50098` (2.2.19, build 2219), for the AAB and the iOS
  archive.
  - Nothing native changed since `release/2.2.19z`: `git diff 9fb0619a4 8e4a50098` over `ios/`, `android/` and the
    package files is empty.
  - The privacy manifest is still sha256 `2d81a646…`.
- **Legal:** armed, 14 of 14; switches by itself at 2026-12-02 00:00Z.
  - The Basis, §1, §8 item 2, §10 and the §5 sentence about 2 Dec now say so.
  - r20 keeps r18's section ids and its p8 names Anthropic.
  - r20 p15 now states the "Vision gave no answer" rule (the §8 row is resolved from 2 Dec).
- **A6 / U7: PASS on 2.2.19z.7.**
  - The background-audio sentences stay in §3.3, §5 and §9; `voip` isn't needed.
- **APNs production key:** done.
- **B1 (account 30, "Alex"):** resolved. The owner types 30's sign-in in both consoles (U3).
- **The owner checklist:**
  - It lists only the owner's console steps.
  - It marks four agent takeovers: the upload key → the AAB (android); the Play app-signing SHA-256 → `assetlinks.json`
    (server, a website deploy); "upload" → the iMac archive; the Sign in with Apple proof (agents, before Submit for
    Review).
  - U7 and U8 left the owner's list.
- **New section** "What changed in 2.2.19z.3 to 2.2.19z.7". No form answer changes.

## 3. Observations (none blocks)

| Item | State |
|---|---|
| Sentry | Not readable from rora-Server (no API token). The server-side substitutes are clean (§1). The owner can glance at Sentry's Issues page, if wanted |
| 19 old platform incidents still "declared" | 13 critical and 6 high. They are from 1–4 Sep (18) and 2 Nov (1); **none since 2.2.19z.6**. They are housekeeping in the portal's incident view (closing one needs an admin note), not a production fault: every system they name is healthy now (§1) |
| Media cleanup retries after the 2.2.19z.6 deploy | 133 warnings, 00:04Z–00:47Z. The Cloudflare purge pass was catching up after the deploy (`invalidationState revoking`); it caught up at 00:46Z (`generation` = `processed_generation` = 12589). 0 open object clean-ups. Self-resolved |
| No push traffic in 24 h | No push was sent in 24 h, so nothing proves end to end today. The production path was proven on 24 Nov (#2782) |
| `assetlinks.json` | 3 fingerprints for `com.rorasocial.app` today; Play's app-signing fingerprint is added after the owner copies it from the Console (forms A.19) |

## 4. Evidence (rora-Server, not committed)

`~/rora-release-2219z7/prod/`: `http5xx.mjs` + `http5xx.out`, `applogs*.jsonl` (API logs; not committed),
`activation-25nov.json`, `triggers.mjs` + `triggers-*.txt`; `/tmp/z7store/allclear*.sql` and outputs (counts only).
