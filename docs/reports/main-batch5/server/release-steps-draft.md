# MAIN-B5 production steps collected so far (draft for the single release proposal)

This is not the release proposal. The server assembles one proposal on `server/main-batch5-r` at `server-assemble`, and the owner decides it as one bundle. Steps are added here as units land.

| # | Step | Files | Sensitivity | Order |
|---|---|---|---|---|
| 1 | Widen `content_reports_reason_code_check` with `hate_speech` and `violent_content` | `backend-logic/scripts/sql/MAIN_B5_2026-10-17_report_reason_categories.sql` (rollback `….rollback.sql`) | Moderation table constraint (AGENTS.md); widening only, no row rewritten | **Before** the backend deploy |
| — | Backend deploy of the combined R | — | — | After all SQL |

**Verification to include:**
- `pg_get_constraintdef` lists 15 codes and `convalidated = true`; RLS, grants and indexes are unchanged.
- `/health` `deployedSha` equals R.
- Read-only probes:
  - `GET /rora/main/moderation/report-reasons` returns 10 reasons;
  - the portal `GET /reports?groupBy=reason` carries `reasonCounts`;
  - `GET /rora/main/feed/posts/<known public post>/packet` returns 200 for a fixture viewer.

**Rollback:**
- Railway `19ff295a`. The widened CHECK can stay, because the old backend never sends the new codes.
- The constraint rollback refuses while any report uses a new code.
