# Release 2.2.5 — whole-Verse content metrics

PLATFORM-SWEEP r3, server-fix-continue `server-mw1n25ds-qce7i`.
Base/input `b461a6c5917fbda6b42e07cc89a05d629d11a248`, server-work #1946
(`40a854bb-8de6-4cb1-b083-83365b5e10c2`). Source is the commit containing this report.

PS-SEC-API-093 and PS-FUNC-API-094 are proposed **fixed-unverified**. This is
source and isolated-fixture evidence. Independent review, combined release,
live/privacy checks and installed validation remain pending. C-PRIV
071/734/735/736/737 is not closed by this work.

## Reproduction and implementation

The exact base sums every post's stored like_count for active members' personas,
without post visibility, moderation, lifecycle or canonical Verse filtering.
Its unpaged reads also truncate at the storage row window, and dropping an
active membership erases otherwise readable content from the metric. Owner
Control Overview catches count errors as zero and labels the result available.

The aggregate now scans canonical Verse post coordinates, then uses the existing
`visiblePostReferences` read authority with strict moderation availability.
Public previews additionally use the existing fresh W-05 public parent guard
before and after the read. Only explicitly public, released, live, anonymously
readable posts contribute. Private/persona-hidden, held, removed, archived,
blocked/lifecycle-hidden and age-ineligible content stays outside that public
scope. No post text, media URL or author identity is returned by the aggregate.
The tests isolate moderation IO; they do not claim live moderation transitions.

Owner Control Overview retains its owner gate and passes that authenticated
viewer to one aggregate for both posts and likes. Its scope is
`released_readable`: existing reader permissions may admit private/member posts,
but the metric excludes holds, archived works and removal/stripped notice shells.
Verse ownership does not bypass another author's privacy. Existing post and
board rendering, including the author's normal held-post rendering, is untouched.
The metric scope is explicit so clients do not confuse these totals with the
length of an author-visible list. No call, room, content or membership write changed.

Canonical numeric IDs are not template IDs. Predefined historical names use
canonical types and registered aliases, while self-Verses cannot inherit posts
from their template or another Verse. Numeric aliases cannot redirect identity.
The public counter does not depend on the reader's signed-in identity.

Unknown, malformed or incomplete counts never become zero. Public likes become
`stats.likeCount:null, countsUnavailable:true`; the default Public likes row uses
an em dash. The rest of the preview and custom owner-authored showcase stats stay
intact. Owner post/like metrics become `{value:null, available:false}` together;
member/room/capability counts remain independent and use their own availability.
A confirmed zero remains available. The existing model signatures are retained
with an optional viewer argument; the owner path shares one read.

## Bounds and limits

The content scan allows 5,000 candidates, 400 rows per request and at most 50
page requests, using exact counts and advancing by actual returned rows. A
changed count, duplicate ID, incomplete/empty page or overflow yields unavailable.
Authority reads use existing 150-ID batches, below the current storage limit.
Predefined aliases require a complete read of at most 200 rows. The existing
owner-only board inventory now refuses a truncated membership list (400-member
bound) instead of claiming a partial total; its existing inventory semantics
remain. No discovery engine, cache, SQL, migration, dependency or environment
change was introduced.

These are bounded reads, not a transaction snapshot across concurrent writes.
`rora_posts.like_count` remains the existing stored counter source; this work
does not introduce a new reconciliation job. Large/incomplete aggregates are
unavailable. Provider/live data and installed behavior were not tested.

## Verification

- **I:** Before editing product code, the initial 15-case reproduction gave
  14 failures / 1 pass against the base. A test-adapter typo was corrected before
  that recorded baseline; it is not counted as product evidence.
- **I:** Completed tests against exact fetched base bytes: **42 fail / 43 pass**
  across three files. Vite's load hook supplies base modules without overwriting
  the worktree. Private counts, lifecycle/persona refusal, scope, truncation,
  malformed counts and owner availability fail there; existing preview and
  owner-authorization controls remain.
- **I:** Final **148/148 Vitest tests in six files**, **47 new**. Actual aggregate,
  model, read authority, preview handler and owner service; isolated database,
  moderation/provider and auxiliary-service IO. Includes 1,001-post storage window,
  true zero, >5,000 cap, aliases, changed counts, strict moderation outage,
  private personas, owner exclusions, integer overflow and independent availability.
- **C/I:** **14/14 contract probes, 80 desired examples**. Walkthrough `.14` adds
  only counts.verseContentMetrics and updates the previous board-total cross-reference;
  the 74 previous examples remain unchanged. Examples are not implementation proof.
- **C:** 14/14 supplied artifact hashes verified from the fetched base. Two own
  bindings refreshed (verseModel/verseService); all 357 source bindings valid.
  activationAllowed=false and three Vercel deployment guards remain false.
  Legal readiness retains exactly the same four unresolved issues.
- **C:** Source syntax, scoped secret scan and final diff checks are recorded in
  the evidence folder. No build was needed; no check_go/build/deploy was attempted.

Test runner:
`node docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-5-media/run-tests.mjs`
with verseContentMetrics, verseOwnerMetrics, mainBatch4PreviewAvatar,
mainBatch4FirstGeneration, recipeShareCapabilities and versePostReadRule tests.
The runner blocks env-file loading and uses synthetic inert configuration.

## Release entry and continuation

Include these backend bytes and walkthrough `.14` in the reviewed combined 2.2.5
release. No SQL, variables or new operator command. Android consumes nullable
public totals and owner availability, keeps known totals during failures and
refreshes the existing GET only; never repeats a mutation to repair a count.
Final cumulative Android bindings still wait for its candidate, not intermediate
client-work. Final release verification checks public/private/moderated source
counts and owner metrics under the existing owner-grant/C-PRIV matrix.

Next: PS-MON-API-061 safe route-pattern capture at request completion. Then call
UI server needs and E2EE groundwork, OFF. Completed 069/067 portal work and
088–092 board/card work carry without reruns. Remaining release/live/phone
requirements stay open.

MAIN UI TOUCHED: none (backend data/contract only). SWEEP-SOCIAL ledger delta:0;
no action or reversal. Skills used: none applicable. No subagents, production
read/write, phone/install, user email, secret-file access, deploy or env change.
Photo312/event1917, Video323/event1928 and closed recovery evidence preserved.

Report: /home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/release-2-2-5-verse-metrics.md
Evidence: /home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-5-verse-metrics/
Contract: /home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/contracts/walkthrough-225-contract.json
