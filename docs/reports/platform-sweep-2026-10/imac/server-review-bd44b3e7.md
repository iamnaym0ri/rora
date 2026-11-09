# Server review: round 2.2.9 viewer post routes

**REVIEW PASS** on `bd44b3e76fe75e3ae2eb1d429fcb806795952c93`,
`server/platform-sweep-229` (also `server/platform-sweep-229-r`). Independently
reviewed only the delta from its parent, R2.2.8
`dd94c0f1dc834523c0decbea4075178ecac20318`, for **PS-FUNC-API-501**.
Task `imac-review-server`; execution `imac-mw8usauf-7p7hs`; source #2330;
causation `a7afc040-79b0-41e8-80e7-0477d2273732`. Both references fetched from
origin. Earlier accepted work carries at its original scope.

The correction separates viewer lookup from the existing author-only lookup.
Another member can like/unlike, comment, view and save an accessible member or
@rora Pexels post. Restricted posts remain unavailable. No blocking delta
finding. This accepts the source correction; it does not certify a deployment
or close the live release finding.

## Source checks (C)

`getVersePostById` validates a positive safe integer and reads only
`rora_posts.scope='verse'`. `loadPostForViewer` applies the existing lifecycle
filter before returning it. The affected viewer handlers retain contact,
self-Verse membership and private-account checks, and now apply the reader
rule before the affected mutations and save reads. Private-account refusals
retain 403 where specified; Only-me, held, removed, blocked and hidden subjects
return 404 without writes. The watch route retains its age/content guard.

Compared exact function bodies against R: `getVersePost`, `updateVersePost`,
`deleteOwnedVersePost`, `getAestheticPost`, `updateAestheticPost`,
`deleteAestheticPost`, the author-held/text-operation projections and
`resolvePostPrivateAccess` are unchanged. Post updates and deletions retain
their author identity and owned-operation paths. Comment mutations still pass
the authenticated user, post and comment IDs to `mutateOwnedComment`.

The unchanged comment routes retain authentication, rate limits, validation
and `screenTextBeforeWrite`; moderation hooks remain in place. Handler fixtures
do not independently prove those HTTP middleware or existing SQL implementations.
The source comparison, prior accepted evidence and whole-suite CI cover their
unchanged status.

There is **no SQL or migration change**, no `get_verse_post` definition change,
and no RLS/grant change. A new disposable-PG17 migration proof is therefore not
applicable. Prior 2.2.8 migration proofs carry; none was applied in this review.
Frontend/native, portal, worker, release gate, SQL and client-contract trees
are identical to R. Only the two changed backend source bindings differ in
`release.json`; both equal the actual SHA-256 values. There are 357 bindings,
`activationAllowed=false`, and no other manifest field changed.

## Focused verification (I / local fixtures)

Exact source exported into ignored `.b6-builds/server-review-bd44b3e7/`.
The backend lock blob is unchanged (`805cf0e3cab8be324dad8f14941f05dd515b3f43`);
the existing matching dependency cache was reused. No dependency install or
product edit. Local Vitest results:

| Test set | Result |
|---|---:|
| `viewerPostRoutes229.test.mjs` | 12/12 |
| `heldPostReads.test.mjs` | 78/78 |
| `pexelsAsPosts228.test.mjs` | 24/24 |
| Reviewer file (the 12 viewer tests plus six independent controls) | 18/18 |

The corrected `get_verse_post` doubles enforce author identity and Verse scope,
returning an all-NULL row for other viewers. The supplied tests exercise member
and @rora posts, unlike, own-comment edit/delete, foreign-comment denial, board
save/unsave, reads and views, plus the access denials above.

The six additional controls verify Main-scope exclusion; failure of the post
read, lifecycle RPC or moderation read stopping every tested mutation without
writes; visible-but-pending-review denial; and the watch age guard on the newly
reachable other-author row (minor denied mature, adult allowed mature, prohibited
denied). All six pass. Expected injected-error logs are fixture evidence.
No real user action, external material, production read or production write.

Reproduce from the exported backend with the pinned Node binary and its Vitest:
`node node_modules/vitest/vitest.mjs run tests/viewerPostRoutes229.test.mjs tests/heldPostReads.test.mjs tests/pexelsAsPosts228.test.mjs`.
For the reviewer controls, copy the exact viewer file to
`tests/reviewerViewer229.test.mjs`, append `reviewer-extra.test.inc`, and run that
one file. Evidence includes both run logs and the added cases. The server's
reported negative control was not rerun; it is not counted as independent proof.

## Exact hosted CI (C / hosted)

All **10 required jobs are green** on the exact source, without an exception.
Latest push runs on `server/platform-sweep-229-r`:

- Baseline Checks: `42570517702`, all four required jobs green.
- Secret Scan: `42570517801`, both required jobs green.
- Backend Suites: `42570517701`, all four required jobs green; actual backend
  job log reports **4861/4861 tests, 312/312 files**.

The unchanged `infra/release/ciGate.mjs` evaluates the captured runs/jobs to
`ok:true`, no reasons. The nonrequired Public Schema Exposure Gate is skipped
and is not included in the ten. No workflow rerun or guard change was made.

## Outcome and limits

501 is independently accepted at source, pending 2.2.9 assembly, the owner's
API-only release grant and live verification. R2.2.8 remains without a
deploy-verified receipt per #2328; no phone installation is authorized by this
review. Android has no client or contract change to make for this correction.
PS-3.11 remains in_progress. No new register finding; server owns 501.

No product change, build, install, phone action, deployment, production variable,
SQL or user email. Direct 497 work (#2301) was not repeated. Five inherited
untracked paths preserved. MAIN UI TOUCHED: none. Skills used: none.
Documentation publication is [skip ci] on guarded `ios/platform-sweep`.

Report: /Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/server-review-bd44b3e7.md
Evidence: /Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/evidence/server-review-bd44b3e7/
