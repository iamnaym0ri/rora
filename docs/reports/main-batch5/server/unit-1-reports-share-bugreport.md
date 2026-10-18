# MAIN-B5 server unit 1: reports, Verse-post sharing, Report bug, Author

**Branch:** `server/main-batch5`, from `ce477fc694f2805db541b2a8eec67dae869cd584`.
**Status:** consumable **server-source**, not the complete backend candidate. Nothing is deployed, migrated or installed. This report claims no review or owner acceptance.

**Implementation commits:**

| Commit | Contract |
|---|---|
| `5a07236d` | C5-6.1, C5-6.2, C5-6.3 |
| `0febc830` | C5-1.5 |
| `1c30c4b2` | C5-9.1, C5-9.2, C5-9.3 |
| `fc9c62c7` | C5-15.8, plus the legal bindings |

The documentation commit follows them. Contracts: [contracts.md](../contracts.md).

## Baseline (read-only, 2026-10-17)

See [baseline.md](baseline.md):
- R3 `410590b8`, R2 `4bc50183` and the base `ce477fc6` have identical `backend-logic`, `shared`, `infra` and `embed-worker` trees.
- Railway deployment `19ff295a` is SUCCESS at commit `4bc50183`.
- `/health` reports `deployedSha=4bc50183b7cde1d2fb3e87f2cfa3934fbae8ae35`.

## Results by requirement

| ID | Result | Evidence |
|---|---|---|
| **B5-06.3** | Implemented, server side. The ten owner reasons are served by `GET /report-reasons`. `hate_speech` and `violent_content` were added. Other requires 4 or more characters on the server. | `mainBatch5Reports.test.mjs` (intake: 5 tests) |
| **B5-06.5** | Implemented. Reports carry their reason category. The admin list is filterable and groupable by reason, with post, Verse, author, reporter and time. Moderators decide remove or keep through `/reports/:id/decide`, using the existing removal path; the decision is recorded on the report and in the audit trail. **Fixed:** the portal allowlist refused UUID report IDs, so Resolve and Escalate never reached the router. | `mainBatch5Reports.test.mjs` (admin: 5 tests); 141 existing privileged-route tests pass; `privPortalMount` 10/10 |
| **B5-06.1** | Server part only. The report route is bounded, awaited work with no hanging path, so the freeze is client-side (android). | Route tests |
| **B5-06.4 / 06.6** | Server contract published: stable error codes, one route for every Main report subject | contracts.md C5-6.2 |
| **B5-01.5** | Implemented, server side. A `failure` object with closed vocabularies and no member content files one categorised bug report, dedupes per account and operation ID, and appears in the admin bug detail. | `mainBatch5BugReport.test.mjs` (6) and `bugReportIntake.test.mjs` (12) |
| **B5-09.5** | Root cause named and fixed on the server. `/feed/share` refused any friend without a seat in the post's Verse. Everyone holds an Aesthetic seat; almost no friend holds a seat in anyone's other Verses (live counts in contracts.md C5-9.1). Friends without a seat now receive their position's card; seat holders who may not read the post are still refused. | `mainBatch5ShareSend.test.mjs` (7); 163 existing share tests pass |
| **B5-09.7 / 09.9 / 09.10** | Implemented, server side: a per-viewer card for each position (member, joinable, locked, unavailable) through the real Verse read rule. A locked card carries nothing but the lock. | `mainBatch5ShareAccess.test.mjs` (positions: 6) |
| **B5-09.4 / 09.8** | Server part implemented. The cause of the empty Reader preview is named in contracts.md C5-9.3. `GET /feed/posts/:id/packet` returns the Joined-feed packet for the viewer's position. | `mainBatch5ShareAccess.test.mjs` (packet: 3); Joined feed 18/18 after the builder extraction |
| **B5-15.8** | Server part implemented: authoritative `isAuthor` on Profile and Joined-feed comment rows | 131 comment tests pass, including the updated Profile shape |
| **B5-R.6** | No Verse-lane commits. Imported, not edited: `verseArch/shared/verseOwnerSurface.js` (an existing export) | `git diff --name-only ce477fc6` |

Overall: 25 Vitest files and **576 tests pass**, with `privPortalMount` 10/10. [Log](evidence/vitest-unit1.log).

## Migration (written, proven, not applied)

`backend-logic/scripts/sql/MAIN_B5_2026-10-17_report_reason_categories.sql` (sha256 `0930a09b8d80b7ea6187c11d5d9cf4da010c9de51dd8662b4f342e05be97431a`) and its rollback (`eac7707dcc00e03600848098afc876a6ead46d7ee439b87538614adf7a944f47`).

- **What it does:** widens `content_reports_reason_code_check` by two codes.
- **Sensitivity:** a moderation table's constraint, under AGENTS.md. It is a widening only: no row is rewritten, and RLS, grants and indexes are untouched.
- **Live catalog read before writing:** one CHECK constrains reason codes; RLS is on. Read in a READ ONLY transaction and rolled back.
- **Disposable PostgreSQL 17.6, 7 checks pass:**
  - the old CHECK refuses both codes;
  - after migration the CHECK is validated and equals `ALL_REASON_CODES`;
  - the new codes are accepted and an unknown code is still refused;
  - existing rows, ACL, RLS and the unique index are unchanged;
  - the migration re-runs to the same end state;
  - the rollback refuses while any row uses a new code, and restores the old CHECK otherwise.

  [Log](evidence/report-reasons-pgproof.log).
- **Order:** migrate, then deploy.

## Legal bindings

- Six changed bound files were refreshed and four new report-path files bound: 346 bindings, `activationAllowed=false`.
- `checkLegalRelease.mjs` reports only the four inherited readiness items. There is no source mismatch, and artifact integrity is ok.

## Test environment notes

These are inherited and identical on the untouched base:
- the privileged suites need `SUPABASE_URL` at import, so they were run with inert placeholders (`http://127.0.0.1:9`);
- `profileVerseLibrary.contract.mjs`, `profileVersePrivacy.contract.mjs`, `verseLifecycleReadPaths.mjs` (13/14) and `mediaMechanicalMigration.contract.mjs` fail on the base for frontend or text reasons unrelated to this unit.

No production write, real report, share, message or bug report was made.

## Changed existing contracts (required by B5)

- **`POST /rora/main/feed/share` for Verse posts:** a friend without a seat now receives the post (C5-9.1) instead of `403 share_recipient_verse_access_denied`.
- **Verse DM cards** gain `access`, and the joinable and locked shapes (C5-9.2).
- **Report errors** gain `code`. Other without details is now a server-side `400`.
- **Bug reports** accept `failure`.
- **Profile comment rows** gain `isAuthor`.

Two existing B3 tests were updated to inject the new position seam, and their assertions are unchanged. The Profile comment key list gained `isAuthor`.

## Open (next server units)

- **C5-1.4:** edit and Profile-create receipts (android's open dependency).
- **5.2** Save · **8.1** title fonts · **9.15 / 9.16 / 10.1** link pages, association files and deep links · **10.3** user search · **11.4** grouped attachments · **12.2–12.4** Library and Aesthetic public · **14.x** Deactivate · **2.2 / 16.7** refresh contracts.
