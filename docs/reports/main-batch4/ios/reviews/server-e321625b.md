# MAIN-B4 independent iMac review — server e321625b

**Verdict: scoped PASS for exact partial server-source `e321625bf7ec415829898bb4fd8d0d19c03be805`. No blocking findings in the native reply continuation delta.** This is not complete-backend clearance, a deployment receipt, a client review, or installed/owner acceptance.

Task `imac-review-server`, execution `imac-mvarnm9l-2ljcr`, causation `3c16fc05-4761-406d-8ca0-c8e0f7fcab04` (#82), 2026-10-16. Review authored only under iMac reports and the iMac index on `ios/main-batch4`, starting from clean `a22849a500249081401b35e154734f5eca113d5e`. No runtime file was edited.

## Exact source and scope

Fetched the full source commit from origin and verified all five supplied artifact hashes. Reviewed the delta from previously reviewed `2fb0be782b152b83553d5304c053738dc10a3dad`, which is its ancestor; R12 is also an ancestor. The delta comprises five runtime files, one focused test file, contracts/evidence and documentation, including the server's separate historical iOS review. This verdict does not adjudicate that iOS review.

| Runtime file | Reviewed purpose |
| --- | --- |
| `backend-logic/verseArch/recipes/nativeDiscussionReplies.js` | Bounded shared preview and per-root continuation; cursor validation/scope; parent lookup and visibility filter |
| `readerRuntimeService.js` | Existing discussion preview gains completeness metadata; new reply service reuses Reader authority/work/profile projection |
| `showcaseRuntimeService.js` | Same continuation integration with existing Showcase authority/work/author projection |
| `readerRoutes.js` | Authenticated GET reply endpoint, established read-rate bucket and error handling |
| `showcaseRoutes.js` | Matching authenticated Showcase GET endpoint |

Candidate backend tree: `8f50339d4b1f4f4c8e5f6dcf9ff1d32bbd4bab7c`. Frontend remains `21ff1fa264ff690d8ca5dbef0718e01e0a9a778f`; shared and scripts trees match R12 and this iMac checkout. No migration, environment/configuration change, new storage primitive, native setting or signing change is present. The prior Feed admission, exact-Verse persona and Reader media corrections carry forward; their unchanged evidence is not represented as newly deployed or re-observed.

## Findings and reasoning

**Authority remains ahead of the new read.** Both exported reply services resolve current native Verse membership/persona and exact Work before looking up comments. Reader also retains discussion-enabled checks. The helper then requires `post_id=work.id`, `id=parentId`, and `parent_comment_id IS NULL`; it reapplies the existing visible-comments filter to that root. Missing, foreign, nested, blocked and omitted roots deny before child reads. Reply queries independently constrain both Work and parent, so a readable Work or a reused cursor cannot make another root addressable.

**Continuation makes progress without claiming a total.** The initial combined preview fetches101 raw replies and projects at most100. If clipped, every returned root receives a cursor at its own last scanned reply, or a beginning cursor if another root consumed the preview. That conservative beginning cursor can legitimately finish empty. For per-root pages, the limit is bounded to1–100 plus one sentinel; progression uses the last raw scanned row before filtering. An empty visible page can therefore continue. Neither the old Showcase work-wide `total` nor the new metadata is presented as an authoritative per-root visible count.

**Scope and order are explicit.** The new cursor binds version/kind, recipe, Verse, Work and root. It rejects malformed encoding, mismatched bindings, unsafe timestamp syntax and invalid IDs before constructing the keyset predicate. It retains the timestamp string's microseconds and the ID tie-break, including after the cursor row is deleted. Root pagination continues to use the existing separate descending cursor. These are live reads, not snapshot pagination: insertions before a cursor or later visibility changes still require refresh, as C-3.2 says.

**Projection and errors remain truthful.** Returned replies pass through the existing safe comment projection, preserving canonical IDs, `editedAt`, redacted moderation notices, native persona identity and ownership capability. A missing/inactive author remains anonymous, not a Main-profile substitution. Existing auth/rate/error utilities are byte-for-byte unchanged; new routes use `requireAuth`, the recipe's120-per60-second read bucket, and `sendFailure`. Dependency failures do not become successful empty/completed pages. No mutation or reliable-operation path changed.

**No iOS-native adjustment follows from this backend delta.** Android must preserve the new fields across native adapters and keep continuation reachable when a root has zero loaded replies or a filtered page is empty. Correct server pagination alone cannot close B4-03.3.

## Independent verification

The review used source audit plus a separate offline harness authored here. It loads the exact Git blobs for both real service modules, the new helper and their metadata/participation modules into a Node VM. Its read-only query simulator and permission/filter/media dependencies are synthetic. Unused imported operations throw if invoked; no live database, HTTP, credentials or network module is available.

| Check | Result |
| --- | --- |
| Exact supplied artifact hashes; runtime hashes; ancestry and scope | **5/5 artifact hashes and all5 runtime hashes match**; source relationships and runtime tree verified |
| Independent current/prior service comparisons | Prior source still caps previews at100 and lacks the reply export; candidate continues beyond that cap |
| Independent runtime checks | **39/39 PASS**, both Reader and Showcase |
| Pagination matrix | **378 root traversals PASS**, varying0/1/99/100/101/137/251 children, interleaved parents, visibility filtering and page sizes1/17/100; expected visible IDs reached without duplicates or gaps |
| Denial/projection boundaries | Missing/wrong-work/nested/blocked/omitted roots; membership/persona/work/publication/Verse changes after obtaining a cursor; exact child scope; Reader discussion disabled; redacted notices and edited timestamps; no profile secret fields in projection |
| Cursor/limit/error boundaries | Root cursor rejected as reply cursor; all binding fields; malformed encoding/injection-like timestamp; microseconds and deleted cursor row; bounded numeric/fractional/invalid limits; explicit simulated dependency errors |
| Route audit | Both exact GET registrations, param/query mapping, auth, existing rate bucket and error mapping verified in source; **no independent HTTP run** |
| Legal bindings | **306 PASS**, activation remains false; every bound source has identical bytes in checked HEAD and reviewed candidate; no changed runtime path is a manifest binding |
| Historical Showcase assertion | Independently reran only the unchanged source assertion on R12, prior source and candidate; all reproduce the same missing-inline-RPC expectation |

Reproduce without dependency installation:

```sh
/Users/josh/.local/share/rora-relay/node-v22.23.3-darwin-x64/bin/node --experimental-vm-modules --no-warnings docs/reports/main-batch4/ios/reviews/server-e321625b/review-runtime.mjs
python3 docs/reports/main-batch4/ios/reviews/server-e321625b/verify-publication.py
```

Evidence: [runtime harness](server-e321625b/review-runtime.mjs), [runtime results](server-e321625b/runtime-checks.json), [publication verifier](server-e321625b/verify-publication.py), [verification receipt](server-e321625b/verification.json).

The first harness attempt encountered Node VM cross-realm array equality, with identical empty-array contents. The harness now normalizes those assertion values; the complete run then passed. This was a review-harness correction, not a server regression.

## Attributed evidence and limits

The server reports115/115 Vitest cases across three files, including69 new isolated service/HTTP cases. I read the test implementation and transcript, but did **not** independently rerun Vitest: this managed iMac checkout has no installed test dependencies. The independent VM checks above are distinct evidence and do not claim to execute Express, real PostgREST semantics, production permission services or actual media decoding.

Reader canonical16/16 and Showcase discussion14/14 remain attributed server results. Showcase canonical35/36 retains its historical source-scanner mismatch: it expects `create_showcase_comment_v1` inline even though R12 already calls it through `discussionOperation.js`. The unchanged failing assertion and all three immutable service sources were independently compared/executed; this is an audit mismatch, not a green full-suite claim.

The new SQL-shaped reads use the existing comment columns and ordered predicates, with no schema work. Actual query performance/PostgREST behavior, deployed endpoints, physical phone rendering, accessibility, error/retry UI and continuation adoption remain outside this source review. The earlier Reader media decode receipt carries unchanged; it was not fetched or decoded again here. No production or phone access, dependency installation, build, install, deploy, session creation or social operation occurred.

## Handoff

Accept this exact partial `server-source` for its scoped native reply changes. No correction is requested from server for this delta. Carry C-3.2 and B4-S06 into the combined release proposal, with backend deployment preceding dependent clients. Android's per-root continuation, collapsed replies, correct counts, stale-read suppression and durable-operation preservation remain open until integrated and verified. Empty filtered Feed continuation B4-S05 and the remaining backend units remain open. This verdict supplies `server-review` only; no `server-complete`, combined-release or owner-acceptance claim follows.
