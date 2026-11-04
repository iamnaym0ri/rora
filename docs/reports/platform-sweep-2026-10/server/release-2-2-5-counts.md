# Release 2.2.5 — W-04 bounded count reads

PLATFORM-SWEEP r3, `server-fix-continue`, execution `server-mw1fdk8l-qsvoe`.
Base/input `9ef449034be442c59e41f331b8d4dda379b8ef77`, delivered server-work
#1903 (`7f40fd61-f146-44ca-b229-5f6ebc0c7bab`). Source is the commit containing
this report on `server/platform-sweep-22-r`; the handoff supplies its exact SHA.

## Result

W-04 / new PS-FUNC-API-076 remains **open, partially implemented**. This chunk
implements the authorized batch read used for quiet refresh of visible posts.
The next chunk must add fresh counts to successful/replayed like and comment
mutation responses, preserving committed outcomes if a count read fails.
No live, installed, independent-review or owner-acceptance claim is made.

Source investigation found `mainContentModel.toggleLike` updates a cached
counter separately from the like row and reads that cache with a zero fallback.
`createInteraction` increments the cached comment count only for top-level
comments. These are source findings, not correlation of the owner's live request.
The disposable proof demonstrates that caches containing 999 can coexist with
only two actual likes/two top-level comments; the new read returns two, not 999.
Actor-response wiring and the old cache-dependent response remain outstanding.

## API and privacy

`GET /rora/main/content/counts?postIds=101,102` accepts 1–50 unique canonical
positive safe-integer IDs. It uses existing authentication and rate limiting
(60-second window, 120 requests) and returns `Cache-Control: private, no-store`.
The static route precedes `/content/:postId`. Successful shape remains the early
contract: `{items:[{postId,counts:PostCounts|null}],measuredAt}`. IDs are decimal
strings. Counts are nonnegative safe integers with server ISO `measuredAt`.
Invalid query: 400; unauthenticated: 401; unavailable authority/aggregate: 503.
No error, missing count or malformed number becomes a fabricated zero.

`postCountsService` calls the existing Main/Verse `visiblePostReferences` gate
before the aggregate and again afterward. It reloads audience, persona, Verse,
moderation and age authority; a permission revoked during the aggregate removes
the result. The same `counts:null` covers unreadable, removed, private, missing
and withheld references; no reason or existence flag is exposed. This route also
returns null for author-held posts under the existing Main reference rule; it
changes neither the author's post rendering nor scanning invisibility.

A new optional `accessOnly` projection selects identity/audience/metadata fields
instead of bodies/media. Full packet hydration is never called. Existing callers
retain their prior projection. The moderation filter's opt-in `failOnUnavailable`
propagates suppression-store errors for this authoritative read; default list
behavior still withholds rows on the same failure. No permission is relaxed.

Only already-authorized IDs reach one database aggregate. The helper also checks
parent contact/lifecycle/moderation, reader lifecycle, and activity visibility.
The API remains responsible for audience/persona/age authorization; the helper
is service-only and is not a standalone public reader-authority function.
Neither layer caches permission results. As with other multi-query reads, this
is a fresh snapshot and recheck, not a promise that state cannot change after it.

Count semantics, clarified in `walkthrough-2026-11-04.3`:

- `likeCount`: current like rows, excluding blocked or lifecycle-hidden actors.
- `commentCount`: current top-level comment rows, excluding held, removed,
  pending-review, blocked and lifecycle-hidden comments. Replies do not increase
  the existing post-level count. Removed placeholders do not count as comments.
- `shareCount`: the current persisted post share total. External shares have no
  individual event row; this field is not an enumeration of visible sharers.
  This chunk does not repair historical share totals or share-write failures.

Response fields and refresh cadence are unchanged. Clients coalesce visible
IDs into a batch, refresh quietly on invalidation/focus and every 30 seconds
while visible, and discard stale responses. Keep new-route gates disabled on
old R. Native work IDs must resolve to canonical post IDs before this request.
The overall walkthrough contract still marks remaining implementations pending.

## Migration36 and release proposal entry

`PLATFORM_SWEEP_2026-11-04_36_post_counts.sql` creates only
`public.post_counts_for_reader_v1(bigint,bigint[])`. It performs no row rewrite,
backfill, deletion, table/RLS change or table grant. This is a privacy-sensitive
aggregate reader with SECURITY DEFINER and a pinned search path. Only
`service_role` may execute; PUBLIC/anon/authenticated are explicitly revoked.
Its inputs are independently bounded/validated. The migration guards an existing
name by its own marker, and safely reapplies. No new table means D-066's new-table
requirement is not triggered; runtime `service_role` read is nevertheless proved.

Pre-apply live catalog read used **rora_audit_ro** in a transaction with
`READ ONLY` on, with no fallback to backend `.env`. Exact queries/results and
function definitions are in `evidence/release-2-2-5-counts/catalog.{mjs,json}`:
4 named functions, 4 additional dependencies, 71 columns, 21 indexes and
21 constraints. The new helper was absent. Only catalog names/definitions/counts
were read; no personal rows or secrets. Development dependency reads were
superseded by the final complete capture, which contains every query used.

Migration hashes (UTF-8 files):

- Forward: `25bbd14436e6cba59186ebbeba20d25c5051fbfcd9892334e3fe8bdc0f93d95c`.
- Rollback: `001c3298832ab2bbb055f7dfa68e7b0df3b38bcc495026af3e696f2ec4b93437`.

The migration was applied/reapplied and rolled back **only on disposable PG17**.
At the combined 2.2.5 owner-granted direct session, apply reviewed migration36
before deploying the API that calls it, alongside the preceding reviewed31–35
chain. No new variable, external service, user email or portal build is needed.
Record its exact hash and verify the live function body, SECURITY DEFINER,
search path, execute ACL and a READ ONLY `service_role` aggregate over approved
fixture IDs (or a catalog-proven absent ID). Report names/counts only. A missing
helper safely yields503; the combined release must not enable client polling
until the helper and API are both verified.

Rollback: roll the API back first, then run the companion rollback. It revokes
runtime execute but **retains the function and every row**. It checks the same
identity marker. No DROP, destructive step, backup prerequisite, emptiness guard
or table lock is needed because no data/table structure changes. Concurrent
in-flight reads may finish; they cannot write. Forward reapply restores execute.
No rollback or SQL was applied to production in this turn.

## Evidence and limits

| Evidence class / file | Result | Coverage |
|---|---|---|
| I `vitest.txt` | 38/38 across 3 files | Actual service with isolated IO; validation, bounded query, opaque null, revoked access, no stale cache, no fabricated zero; Main/Verse projection parity; strict/default moderation failure behavior |
| I `postgres.txt`, `postCounts.pgproof.mjs` | 16/16 PG17 checks | Actual migration/helper and six captured dependency definitions; runtime role, denied roles/table reads, stale-cache negatives, top-level/reply boundary, block/restrict, all account lifecycle states, comment/parent moderation, Verse retirement/copyright, bad input, dependency failure, foreign-helper guards, concurrent commit, nonempty rollback/reapply |
| C/I `contracts.txt` | 12/12 probes, 44 examples | Existing contract shapes plus version agreement; desired examples are not proof that later package sections are implemented |
| live READ ONLY `catalog.json` | PASS | Catalog and dependency evidence only; not live functionality |
| C `checks.txt` | PASS | Exact input hashes, syntax, route order, legal bindings, deployment guards, changed-path secret scan and whitespace |

PG fixture tables contain only the columns exercised by this reader; this is
not a full production restore. Six contact/lifecycle definitions are replayed
from the catalog. The ban predicate is an isolated fixture dependency, and API
membership/moderation IO is isolated in service fixtures. No production-scale
latency measurement or installed polling proof is claimed. At most 50 post IDs
and one aggregate call are allowed; current rows are counted using post indexes.

Start: clean tracked tree, exact remote input fetched, SSH push dry-run succeeded,
10/10 artifact hashes matched. Inbox read once through1905;1903 already delivered.
Android1902/1605c2745cc68a6fb0d465e17fa913c2d19e2778 carries its preview/creator
work, with no new server contract request. No intermediate legal fold: the final
cumulative client request remains required. Exactly two own bindings refreshed
(readFilter.js/mainController.js); all357 validate, activationAllowed=false.
The full legal readiness guard remains NOT READY for existing unresolved
prerequisites, current/upcoming selection and release evidence, identical
non-binding fields to the base. No source hash mismatch or activation attempt.

W-10 source/wording and W-15 projection carry unchanged; comment GIF routes stay
withdrawn and mixed Hub isolation stays deferred P3/075. Android summary-copy
request remains pending. Next: finish W-04 mutation outcomes, then W-05/06/09/
22/24/26, C-PRIV and P3s, calls and E2EE groundwork OFF last. PS-3.11 remains
in_progress; this source checkpoint does not establish a completed release.

MAIN UI TOUCHED: none. SWEEP-SOCIAL ledger delta: zero; no reversal owed.
Skills used: none (no available skill fits this repository backend task).
No build/install/deploy/env change/user email/social or production write.
Phones, sessions, Photo312/event1917, Video323/event1928 and closed recovery
proof remain untouched. Live and installed state remains R2.2.4.

CONTEXT FILE: `docs/reports/platform-sweep-2026-10/server/context.md` at this
report's commit; the structured handoff binds it to the exact pushed SHA.

/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/release-2-2-5-counts.md
/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-5-counts/
/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/contracts/walkthrough-225-contract.json
/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/context.md
