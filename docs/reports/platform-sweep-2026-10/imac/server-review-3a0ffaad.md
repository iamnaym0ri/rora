# Server review — 2.2.2 binding fold and carried 729 verdict

**CHANGES-REQUIRED** on `3a0ffaad2f5df0b82ad53ea7aca84083d0c91b9d`.
Task imac-review-server, execution `imac-mvyk6z7o-dlieo`; input #1721 /
`2b671991-1212-467e-be45-458e9cb92367`. Start check: #1723 was published on
e9bbc8a4; this binding-only successor had no verdict. Both exact server and
Android commits were fetched from origin. Reviewed only `e9bbc8a4..3a0ffaad`.

The binding fold passes. The diff contains only `shared/legal/release.json`
and the server's source report (2 files, 17 insertions, 2 deletions). Exactly:

| Binding | SHA256, equal to its blob at Android 02be939bdfc7a51f3d761b716bbe527c28ba7174 |
|---|---|
| refreshed `rora-frontend/src/platform/composerStages.js` | `9692dd8c3cd78ee47fdf8ce657e0b51202bf2c35d32a7630fbbc43f491d74d66` |
| added `rora-frontend/src/blocks/features/reader/readerWorkFileStage.js` | `13fbec63d7b433b45c29badf7e9faabc126c3e02b7dd333d2c7a40c3057f8076` |

352 bindings (was351); no removed binding; all non-binding legal fields identical;
`activationAllowed=false`. Both supplied artifact hashes match. Backend, frontend
and admin-portal tree IDs are identical to e9bbc8a4. No product, test, migration
or contract change. Identity evidence is in `evidence/server-review-3a0ffaad/`.

## Carried defect — only PS-FUNC-API-729 (P1, open)

The #1723 verdict and its proof apply **unchanged**. A moderator Clear through
`decide_reviewed_post_v1` makes a parent Reader work visible while its claimed
Resource admission is still `checking`. A parent release/restore through any
path must remain fenced until every claimed file clears. The real reviewed-post
RPC proof on disposable PostgreSQL used a valid synthetic moderator/session and
current review version: parent visible, file checking, audit written. Its
all-clear control passed. The source is byte-identical here, so no rerun or new
finding is needed.

See [the preceding review](server-review-e9bbc8a4.md) and
[evidence](evidence/server-review-e9bbc8a4/reviewer-sql.txt), published at
`0756ef1df55c123f7eb39cf078995907d6f37588`. That proof passed29 steps and failed
only the expected pending-parent visibility assertion. File bytes stayed denied.
Normal create visibility and automatic file-verdict coupling are accepted and
carry. Server report§9.6 still acknowledges the early moderator-release path.

**Required next action:** server corrects only this release bypass on the latest
source, serializes against verdict changes, and proves pending/human-review
refusal, all-clear success and refusal propagation. No owner action is needed.
730 stays **fixed-unverified**, with its accepted data-preserving rollback,
lock-first proof and pre-API rollback order. All other accepted facets carry.

## Exact-head CI and boundaries

CI read on3a0ffaad: whole backend **3900/3900**,270 files; security Node, worker,
syntax, admin, protected-data and both secret-scan jobs pass. The only failures
are the expected server-only Android fold: Legal Artifact Integrity names
`verseNav.jsx` and exactly the three absent staging modules; both frontend jobs
stop at the `POST_CREATED` intent freeze **before Vite**. Public-schema jobs are
skipped. No Vite pass or blanket-green claim. Combined assembly still requires
all required jobs green. Run/job identities and selected logs are in `ci.json`.
Prior local fixture/disposable evidence carries by product identity; no tests
were needlessly repeated. A full combined build was not run in this short review.

PS-3.11/PS-3.26 remain in progress; no new finding. No product edits, build,
install, phone use, production access, migration apply, deploy, environment
change or email. Five inherited untracked entries preserved. Skills used: none;
GitHub connector read-only. MAIN UI TOUCHED: none.

/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/server-review-3a0ffaad.md
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/evidence/server-review-3a0ffaad/
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/context.md
