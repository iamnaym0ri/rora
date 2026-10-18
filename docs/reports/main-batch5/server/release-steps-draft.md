# MAIN-B5 production steps collected so far (draft for the single release proposal)

This is not the release proposal. The server assembles one proposal on `server/main-batch5-r` at `server-assemble`, and the owner decides it as one bundle. Steps are added here as units land.

## Database (apply before the backend deploy, in this order)

| # | Step | File | Sensitivity | Why first |
|---|---|---|---|---|
| D1 | Widen `content_reports_reason_code_check` with `hate_speech` and `violent_content` (C5-6.1) | `backend-logic/scripts/sql/MAIN_B5_2026-10-17_report_reason_categories.sql`, rollback `….rollback.sql` | Moderation-table constraint (AGENTS.md). Widening only; no row rewritten | Otherwise those two reasons return 503 |
| D2 | Receipted comment edits and Profile creates (C5-1.4): widen `client_operation_receipts_kind_check` with three kinds; add nullable `client_operation_id` and `client_request_hash` to `profile_verse_comments`, with the existing receipt trigger; add the service-role-only functions `mutate_owned_rora_comment_v2` and `mutate_owned_profile_verse_comment_v2` | `backend-logic/scripts/sql/MAIN_B5_2026-10-18_comment_operation_receipts.sql`, rollback `….rollback.sql` | Moderate. Widening; nullable columns (catalog-only, no table rewrite); no FK, so the purge guard is unaffected; no RLS or grant change on existing tables; new functions are `service_role` only | Otherwise keyed edits and Profile creates return `503 reliable_operation_unavailable` |

**Verification (read-only, after each step):**
- D1: `pg_get_constraintdef` lists 15 codes and `convalidated = true`.
- D2:
  - the receipts CHECK has 6 kinds and is validated;
  - the `profile_verse_comments` columns exist;
  - the `record_client_operation` trigger is on `profile_verse_comments`;
  - both v2 functions exist, `service_role` may execute them, and `anon` and `authenticated` may not;
  - RLS and grants on both tables are unchanged.
- **Runtime-identity read (D-066 style):** one `SELECT` of `profile_verse_comments.client_operation_id` through the backend's service role.

## Backend

| # | Step |
|---|---|
| B1 | Deploy the combined R to the Railway API service (project `694d97d3`, service `6c69ae7e`, environment `85b92c97`), after D1 and D2. No environment variable changes: links keep using `FRONTEND_ORIGIN=https://rorasocial.com`. |

**Verification:**
- `/health` `deployedSha` equals R.
- Read-only probes:
  - `GET /rora/main/moderation/report-reasons` returns 10 reasons;
  - the portal's `GET /reports?groupBy=reason` carries `reasonCounts`;
  - `GET /rora/main/feed/posts/<public fixture post>/packet` returns 200 for a signed-in fixture viewer;
  - `GET https://api.rorasocial.com/s/profile/<public username>?card=1` returns Open Graph HTML.

## Website and domain (owner; the same Vercel project serves `rorasocial.com` and `app.rorasocial.com`)

| # | Step |
|---|---|
| W1 | Deploy the website build from R (Git deploys are disabled in `vercel.json`, so this is a deliberate deploy). It carries three changes: the crawler rewrite of `/s/:path*` to the API card (`vercel.json`); `assetlinks.json` with the installed debug signer fingerprint added; and AASA with the `?rora_web=1` exclusion. Nothing else on the website changes server-side. **The same deploy ships the combined R web client to every web user.** |

**Verification** (no redirects; `Content-Type: application/json` for both association files):
- `curl -sI https://rorasocial.com/.well-known/apple-app-site-association` and the same on `app.rorasocial.com`.
- `curl -s https://rorasocial.com/.well-known/assetlinks.json` lists both fingerprints.
- `curl -s -A 'Discordbot/2.0' https://rorasocial.com/s/profile/<public username>` contains `og:title`.
- `curl -s -A 'Mozilla/5.0 … Safari' https://rorasocial.com/s/profile/<public username>` is the SPA.
- `curl -s -A 'Discordbot/2.0' 'https://rorasocial.com/s/profile/<x>?rora_web=1'` is the SPA (no loop).
- **Android, after the R install (android, read-only):** `adb shell pm get-app-links com.rorasocial.app` shows both hosts `verified`.
- **iPhone:** Apple's CDN caches AASA, so expect a delay; verify with a link tap on the device (imac).

**Rollback:** redeploy the previous website deployment from the Vercel dashboard. The association files and rewrite revert with it.

## Rollback (whole release)

- **Backend:** Railway `19ff295a`.
- **Database:** D1 and D2 can stay in place. The old backend never sends the new reason codes, never calls the v2 functions, and inserts Profile comments without operation columns. Each rollback script refuses, and changes nothing, while data uses the new shape.
- **Website:** the previous Vercel deployment.
