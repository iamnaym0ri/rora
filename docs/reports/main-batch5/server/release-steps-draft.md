# MAIN-B5 production steps collected so far (draft for the single release proposal)

This is not the release proposal. The server assembles one proposal on `server/main-batch5-r` at `server-assemble`, and the owner decides it as one bundle. Steps are added here as units land.

## Database (D1–D3 before the backend deploy, in this order; D4 is the owner's sensitive decision, safe in any order)

| # | Step | File | Sensitivity | Why first |
|---|---|---|---|---|
| D1 | Widen `content_reports_reason_code_check` with `hate_speech` and `violent_content` (C5-6.1) | `backend-logic/scripts/sql/MAIN_B5_2026-10-17_report_reason_categories.sql`, rollback `….rollback.sql` | Moderation-table constraint (AGENTS.md). Widening only; no row rewritten. **Locking (corrected, review R5):** transaction 1 holds an ACCESS EXCLUSIVE lock on `content_reports` for the catalog-only DROP/ADD NOT VALID (milliseconds; reads and writes wait, bounded by `lock_timeout` 5 s). Transaction 2 validates under SHARE UPDATE EXCLUSIVE, which blocks nobody. | Otherwise those two reasons return 503 |
| D2 | Receipted comment edits and Profile creates (C5-1.4): widen `client_operation_receipts_kind_check` with three kinds; add nullable `client_operation_id` and `client_request_hash` to `profile_verse_comments`, with the existing receipt trigger; add the service-role-only functions `mutate_owned_rora_comment_v2` and `mutate_owned_profile_verse_comment_v2` | `backend-logic/scripts/sql/MAIN_B5_2026-10-18_comment_operation_receipts.sql`, rollback `….rollback.sql` | Moderate. Widening; nullable columns (catalog-only, no table rewrite); no FK, so the purge guard is unaffected; no RLS or grant change on existing tables; new functions are `service_role` only | Otherwise keyed edits and Profile creates return `503 reliable_operation_unavailable` |
| D3 | One failure bug report per account and operation (C5-1.5, review R1): the unique partial index `bug_reports_failure_operation_uidx` | `backend-logic/scripts/sql/MAIN_B5_2026-10-18_bug_report_failure_dedup.sql`, rollback drops only the index | Low to moderate. New index; a preflight refuses if duplicates exist; no row changed. A SHARE lock on `bug_reports` until COMMIT (4 rows live) | Otherwise concurrent "Report bug" taps can file two reports |
| D4 | **Aesthetic becomes public** (C5-12, B5-12.2): verse 1 `visibility` from `invite_only` to `public`, with B4's identity preconditions | `backend-logic/scripts/sql/MAIN_B5_2026-10-18_aesthetic_public.sql`, rollback `….rollback.sql` | **SENSITIVE.** It rewrites an existing row and changes access semantics, reversing MAIN-B4 step 5 for Aesthetic only. Effect with the B5 backend: Aesthetic posts follow the public-Verse rule, non-members may join, the Library shows it as Public, and new users are joined to it again. The media authority for verse 1 is recomputed by the existing triggers. **The owner decides.** | Any order is safe: without D4, the B5 code keeps B4's behaviour for Aesthetic. Apply it with or after B1. |

**Verification (read-only, after each step):**
- D1: `pg_get_constraintdef` lists 15 codes and `convalidated = true`.
- D2:
  - the receipts CHECK has 6 kinds and is validated;
  - the `profile_verse_comments` columns exist;
  - the `record_client_operation` trigger is on `profile_verse_comments`;
  - both v2 functions exist, `service_role` may execute them, and `anon` and `authenticated` may not;
  - RLS and grants on both tables are unchanged.
- D3: `pg_index` shows `bug_reports_failure_operation_uidx` valid and unique; zero duplicate groups.
- D4: verse 1 `visibility = 'public'`; verses 2–4 and the other first-generation rows still `invite_only`; `builder_config` unchanged. Read-only probes:
  - `GET /verses/discover?section=public` includes `aesthetics` with `join_mode: "public"`;
  - `?section=predefined` returns `anime`, `car`, `tech`.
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
- **Database:** D1, D2 and D3 can stay in place. D4 is reverted only if the owner reverses B5-12.2 (rollback script, guarded). If the backend rolls back to R2 while D4 stays, Aesthetic is readable as a public Verse, but B4's code still lists and admits it as first generation (Invite-only shelf; joins need an existing seat). The old backend never sends the new reason codes, never calls the v2 functions, and inserts Profile comments without operation columns. Each rollback script refuses, and changes nothing, while data uses the new shape.
- **Website:** the previous Vercel deployment.
