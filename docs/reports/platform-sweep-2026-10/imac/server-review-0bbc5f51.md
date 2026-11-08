# Round 2.2.7 server contract delta review

**CHANGES-REQUIRED** on fetched source
`0bbc5f5186abc8b6dc76012dfe7c061848ae63d8`, `server/platform-sweep-227`.
Task `imac-review-server`, execution `imac-mw7jdued-1qs6a`, source-ready #2222,
8 November 2026. Reviewed only the delta from `9747276585adbb842cf1686929c8d9f1abced5aa`
and its touched surfaces. The earlier #2219 passes carry; its unresolved findings
remain open. This source answers Android #2216 and does not close 767/768.

## Findings carried, with one expanded reproduction

- **PS-FUNC-API-767, P2, open:** removal deduplication remains a read followed by
  a separate insert. `verseArch/services/versePostOutcomeLog.js:125` checks for a
  prior removal, then writes at line 128. That function is byte-identical to the
  reviewed version. The new operation deduplication at **line 77** uses the same
  pattern (the lookup is at line 82). Concurrent real-module calls for one removal still produce two rows;
  concurrent refusals for one author/operation/outcome also produce two rows with
  the same opaque operation reference. Sequential removal retries produce one.
  The contract's documented limitation does not resolve the owner's once-only
  requirement or the earlier review finding. Server must make both paths atomic
  across concurrent writers and retries, preserving generic metadata and moderation
  success semantics. Use the batch's migration/proof process if needed.
- **PS-FUNC-API-768, P2, open:** `moderationArch/moderation/repository.js:92` still
  hooks only JavaScript repository writes. That file and migration 27's Reader
  parent removal function are byte-identical to #2219. The exact SQL function at
  `scripts/sql/PLATFORM_SWEEP_2026-11-01_27_reader_work_file_stages.sql:135` changes
  a Reader work to removed after a refused attached file and records a moderation
  event, with no owner log entry. The prior five-assertion SQL/WASM reproduction
  carries by identity; it was not rerun. Contract .2 still advertises any moderation
  removal. Its known limit about a path that never sets `removed` does not describe
  this path, which does. Server must cover the durable database removal paths and
  prove one generic entry per removal without exposing detection details.

Both continue to supersede `PS-FUNC-API-122`; no duplicate register IDs were created.
Pinned criterion: PLATFORM-SWEEP r4, round 2.2.7 owner/coordinator scope of
8 November 2026 and `verse-post-outcome-log-2026-11-08.2` (extends .1).

## Accepted parts of this delta

**487 log reader and contract .2:** existing auth, owner-only check and rate limit
are retained. The real handler tests cover current owner, other member, other
Verse's owner, former owner, signed-out, missing Verse and invalid input. The new
kind filter is an allowlist; every page query retains the Verse filter. Keyset
paging orders by timestamp and ID and correctly crosses a tied timestamp group
while a newer entry arrives. Legacy offset paging remains. Read failure returns
`available:false`. Generic summaries and bounded metadata remain free of media,
detector and reason details. The operation reference is derived from an author
operation, not content; the raw operation key is absent from the projection.
These passes do not certify atomic deduplication.

**123 committed retry wording:** a published/reserved stage's
`attachment_status_required` no longer records a definite failed post. The
updated handler fixtures cover consumed-stage conflict, published-stage recovery,
published stage-status reconciliation, refused create and stage-read failure.
The failed summary now refers to that attempt. This narrow correction passes on
source/fixtures; 117's presence routing and 120's typed placeholder refusal carry.

**490 call answer:** the new join codes and `video` on state/history are additive.
Membership, contact and minor checks remain before authorized state/video data
is returned or a join occurs. Opening state does not add a participant or answer;
explicit joining uses the existing lifecycle transition. Tests cover repeat
answers, ended/expired calls, wrong account, block, minor rule, missing session
and unavailable state. Video derives from the existing caller start event;
unreadable intent keeps the existing voice fallback. No call-media processing,
camera/microphone state, recording, token authority or native permission change.

The no-call-push statement matches the source: current incoming calls use polling,
not a call notification event. An ordinary DM notification does not imply Answer.
A new lock-screen ring/answer feature is a coordinator/owner scope decision,
not implemented or certified by this review. The owner's OS-only permission rule
belongs in the consuming client/native paths; no phone was operated here.

## Verification and limits

| Proof | Result |
| --- | --- |
| Exact source and artifacts | Remote SHA verified. All three dispatch artifact hashes match: log contract .2, call-answer .1, and round-227 report. |
| Independent focused Vitest | **33/33:** verseLogs487 6, aestheticStagedCreate117 8, callAnswer490 6, versePostOutcomeLog122 5, callIncoming226 8. |
| Independent reviewer fixtures | **4/4:** concurrent removal duplicate reproduced; sequential control one row; owner API allowed/denied control; new concurrent operation-refusal duplicate reproduced. Two passing cases assert defects, not correct behavior. |
| Prior SQL omission proof | Carried by exact function/repository identity from #2219. PGlite18.6/minimal-schema fixture, not live or native PG17 evidence. |
| Peer whole-suite proof | Supplied 4818/4818, inspected and hash-recorded; not independently rerun. |
| Peer call SQL proof | Supplied callLifecycle225 PG17 19/19, inspected with actual proof source: runtime identity, real migrations38/39, answer/expiry races, negative controls and rollback. No SQL delta here, no new migration applied. |
| Bindings | Exactly three changed hashes match source bytes: callService, verseService, showcaseRuntimeService.357 bindings; activationAllowed=false. No client/native product change. |
| Schema | No schema, grant or RLS change. Prior audit catalog attribution carries. No new-table D-066 requirement arose. |

Tests ran on an exact git-archive export inside the managed scratch directory,
using dependencies whose lockfile matches. No product file was edited. The initial
export command used a tar API unavailable on this host; it failed before extraction
and was corrected with explicit safe-path validation. This was tooling only.

## Exact-head CI remains incomplete

Read-only GitHub API evidence on `0bbc5f51`:

- Baseline run **42460583327**: four required jobs green.
- Secret Scan run **42460583306**: two required jobs green.
- **Rora Backend Suites: absent**; its four required jobs have no push run on this
  commit. The actual repository `evaluateCi` returns `ok:false` for that reason.

The optional schema exposure job is skipped. No required job is reported red;
the missing required workflow is a separate gate failure. The source message's
“full CI” wording is not established by the hosted evidence. Local tests and the
old 2.2.6 binding exception do not waive it. No workflow, guard, CI dispatch or
other role's branch was changed here. Provide exact-head required jobs through
the approved CI path with the corrected source.

## Next handoff

Server: fix 767 and 768 together, include the new operation race, retain accepted
487/123/490 behavior, and publish one corrected source with its required CI proof.
Android's contract consumption may proceed as coordinated, but this source's
server-review verdict remains changes-required. Source claims do not establish
installed behavior or owner acceptance.

Native `ba8ca5cab5db41c1da5a667a869930090ed8da57` now has server PASS #2215; carry
it into assembly. Android #2220 reports shared 764/765 addressed with a bounded
owned-prompt lifetime and active-state wait before native audio activation. That
is peer checkpoint evidence, not this turn's client review or phone proof. No new
native work was requested or performed.

MAIN UI TOUCHED: none. Social ledger delta 0. Skills used: none. No build, install,
phone test, production write, deploy, environment change or user email. Five
inherited untracked paths preserved. Evidence folder:
`docs/reports/platform-sweep-2026-10/imac/evidence/server-review-0bbc5f51/`.
Context is `docs/reports/platform-sweep-2026-10/imac/context.md` at the review-docs
commit cited in the handoff.
