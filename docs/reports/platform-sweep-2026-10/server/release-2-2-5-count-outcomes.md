# Release 2.2.5 — W-04 committed action counts

PLATFORM-SWEEP r3; `server-fix-continue`; execution `server-mw1gm38z-yarov`.
Base/input `d8b5268f7d1a9431cd769a35f304d41435989e6f`, delivered server-work
#1908 (`fe8357f9-17b4-40dc-9603-4af481eff8b8`). Source is this report's commit
on `server/platform-sweep-22-r`; the structured handoff supplies the exact SHA.

## Result and evidence boundary

**PS-FUNC-API-076 / W-04: fixed-unverified for server scope.** Successful post
like/comment responses and existing receipt recoveries now read current counts.
This completes the actor-response portion after the batch reader at the base.
Client integration, independent review, combined release, live and installed
proof remain outstanding. No owner acceptance or live functionality is claimed.

The source defect was the separate cache update/read in Main and V2 likes:
a missing read became zero and a stale cached value remained authoritative.
A rejected cache-maintenance call could also turn a committed like/comment into
an error. Fixtures now seed a cached count of999 and prove real like rows yield
1 then0. Returned errors and rejected maintenance promises preserve the commit.
Initial like-state read failure instead stops before any write. These are
isolated reproductions, not correlation of the owner's production interaction.

## Implementation and client contract

`postMutationCounts.js` adds the existing `postCountsService.read` result only
after the write or receipt has succeeded. That reader retains all Main/Verse,
moderation, lifecycle and eligibility authority before/after its aggregate.
It is imported lazily because Main reference projection imports native recipe
services; adding a static dependency in both directions would create a cycle.
Counts are never used as write authorization or a prerequisite for a commit.

| Surface | Success result |
|---|---|
| Main post like/unlike, comment create/edit/delete | Existing envelope plus counts; every create/edit receipt branch covered |
| V2 Main/Verse post like/unlike and comment create | Same addition; Main comment adapter retains it; existing edit/delete delegation carries it |
| Legacy Verse post like/unlike, comment create/edit/delete | Existing comment/payload/trace fields plus counts |
| Reader/Showcase discussion create/edit/delete | Native authority resolves the canonical `work.id` before the count read; safe persona projection retained |
| `main_comment` / `main_comment_edit` action status and committed cancellation result | Fresh counts inside existing `result`; recovery performs no mutation |

When available, top-level `counts` is the published PostCounts shape. Existing
`likeCount` and legacy Verse `payload.like_count` agree with `counts.likeCount`.
A failed optional read preserves the successful status, result and existing
receipt flags and adds `counts:null, countsUnavailable:true`. Existing like-count
aliases become **null**, never a fabricated zero or stale cache value. On an
unreadable/missing/withheld post, `counts:null` has no availability flag or reason.
This does not change how the author renders a held post or reveal scanning.

Clients must retain their last known totals on null/unavailable, accept genuine
zero, and quietly refresh the bounded batch reader. Do not resend a committed
mutation to repair its count display. On existing receipt replay/status the
operation identity and result remain the same while the count snapshot is fresh.
Like toggles do not acquire a new idempotency guarantee. Existing error/denial,
unknown, conflict and committed-unavailable branches remain unchanged.

`postCounterCache.js` keeps the legacy display-cache maintenance but catches
both returned errors and transport rejection after commit, logging only the
code and fixed context. It does not retry an increment. Main/V2 like handlers
no longer query that cache for their response. Cache failures can leave old
cached projections stale; W-04 consumers use authoritative response/batch reads.
No existing permission, rate limit, moderation hook or write signature changes.

`walkthrough-2026-11-04.4` documents these null and envelope rules; fields and
batch semantics from.3 remain. Top-level comments count, replies do not; the
share count remains the persisted total, not visible-sharer enumeration.
Verse-card comments and board/Verse totals use different IDs and remain the
separate P3 work. The overall package contract still says implementation pending
for its other sections. Added examples are contract examples, not live proof.

## Verification

All runtime tests use the existing sanitized runner in
`evidence/release-2-2-5-media/run-tests.mjs`, which blocks environment-file reads.
Database, provider and notification edges are isolated; no production credentials
or real users are used. Reproduce the final run with that runner and the nine
`backend-logic/tests/` files listed below. No build/install was required.

| I fixture / final Vitest result | Cases |
|---|---:|
| mainBatch5CommentReceipts.test.mjs — actual HTTP handlers/models, create/edit replay/status, V2 adapter, delete, like/unlike and cache/read failures | 20 |
| feedBatch2NativeAvatar.test.mjs — native Reader/Showcase create/edit/delete/replayed-row projection, canonical identity, denial and failed optional reads | 46 |
| feedBatch2CommentProjection.test.mjs — generic Verse creation/replay, cache rejection, safe persona and counts | 22 |
| heldPostReads.test.mjs — actual Verse handlers, held/removed/private read regressions, legacy mutation outcomes and denied comments | 47 |
| postMutationCounts.test.mjs — actual count reader/response boundary, revoked access, opaque null, aliases, immutability and cache failures | 9 |
| postCounts.test.mjs — validation, bounded current aggregate, privacy recheck and malformed/read failures | 17 |
| feedBatch3CommentMutation.test.mjs | 18 |
| feedBatch1CommentBoundary.test.mjs | 14 |
| feedBatch1NativeOperations.test.mjs | 30 |
| **Total** | **223/223** |

`participation.txt` additionally passes10/10 existing write-authority gate tests
(233 distinct Vitest cases across10 files overall). 38 cases are new.
Native transaction/authority IO is doubled in handler fixtures;
existing receipt-mechanism tests separately exercise actual operation code.
No new claim of atomic database behavior follows from the in-memory rows.
`vitest.txt` is the final complete run; earlier `regressions.txt`, `outcomes.txt`,
`main-outcomes.txt`, `verse-outcomes.txt` are development runs, not additive totals.
`contracts.txt`:12/12 probes,47 synthetic examples. `checks.txt`: exact10 input
hashes, syntax, owned paths, bindings, deployment guards and secret scan.

Migration36 and its SQL/ACL/runtime/disposable proofs at d8b5268f7 carry unchanged:
16/16 PG17 checks, including concurrency and rollback/reapply, plus the previous
live read-only catalog. **No SQL was written/applied and no production read was
performed this turn.** This is not a production latency/scale or phone proof.
Each successful response adds a bounded one-post authority/aggregate read.

## Release and rollback

Carry the migration36 proposal in `release-2-2-5-counts.md` into the combined
2.2.5 owner-granted release: reviewed SQL before API, then runtime/catalog read,
then enable the client route gates. Its unchanged SHA is
`25bbd14436e6cba59186ebbeba20d25c5051fbfcd9892334e3fe8bdc0f93d95c`;
rollback SHA `001c3298832ab2bbb055f7dfa68e7b0df3b38bcc495026af3e696f2ec4b93437`.
No new migration, environment variable, dependency, portal build or email.
On a missing helper, successful mutations remain successful but counts are
unavailable; the batch route returns503. That fail-safe is not release readiness.
Rollback reviewed API/client source first; then the existing data-preserving
migration36 rollback if required. No history rewrite or live action here.

Three own binding hashes refreshed (mainContentService, verseService and
showcaseRuntimeService); all357 validate. Legal catalog and all non-binding
release fields are unchanged; activationAllowed=false. Full readiness remains
NOT READY for the carried prerequisites, selection and evidence issues listed
in `legal-readiness.json`; no source hash issue or guard bypass.

Inbox read once through1909; prior1908 delivered. Android1906 source
`4d968d4da6a3830da78cf87ba818b6d969b8c41f` is a **carried peer receipt**, not a
fresh review: W-14 About setup and W-10 UpcomingPolicy summary adopted. Final
combined release must include its summary and the server correction notices.
No intermediate client binding fold; the final cumulative request remains due.

NEXT: W-05 crawler cards, W-06 association files (including www direct200 JSON
and supplied dev/upload certificates), W-09/22/24/26, C-PRIV/P3s; calls and
E2EE groundwork OFF last. No comment GIF routes or mixed Hub isolation this
release. PS-3.11 remains in_progress; publish server-work, not final server-source.

MAIN UI TOUCHED: none. SWEEP-SOCIAL ledger delta:0; no reversal owed.
Skills used:none. No build/install/deploy/env change/user email/social action
or production write. Phones, sessions, protected records and recovery evidence
remain untouched; live and installed state remainsR2.2.4.
CONTEXT FILE: `docs/reports/platform-sweep-2026-10/server/context.md` at this
report's commit; the handoff binds it to the exact pushed SHA.

/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/release-2-2-5-count-outcomes.md
/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-5-count-outcomes/
/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/contracts/walkthrough-225-contract.json
/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/context.md
