# MAIN-B4 independent server review — 2fb0be78

**Scoped PASS for `2fb0be782b152b83553d5304c053738dc10a3dad`. No blocking source-review findings.** Joined Feed read admission, exact-Verse seat selection, bounded cursor continuation and the Reader legacy-avatar projection are coherent with the published contracts. This is a partial backend review, not complete-backend, combined-release, deployment, installation or owner-acceptance clearance.

Reviewer: iMac, 2026-10-16. Task `imac-review-server`, execution `imac-mvaqkpf3-dqtas`; input server message #70 / `125750f4-cbd1-4f0d-b779-2437db8feb55`. Fetched the exact commit from origin. The managed worktree started clean at `71fab4996b7b72099f44236a1b3a41dec483ed09` on `ios/main-batch4`. Reviewed Git objects without switching this role branch or writing server-owned files.

## Exact scope and provenance

Compared with the previously reviewed partial source `b9921b889539d0bb18a279ab2a0ddeaa7bdf32a9`, there are three runtime changes, two test-file changes and ten documentation/evidence changes. Both that source and accepted R12 are ancestors. Backend tree is `0a779b8bb03dfc9b6d9fa726d552367df30a3b3d`; frontend, shared and scripts trees remain identical to R12 and this iMac checkout. No SQL/migration, configuration or deployment file changes appear in the delta.

All five supplied artifact SHA256 values match the exact Git blobs. The three runtime hashes match the server's legal receipt. Independent legal integrity verification passes306 bindings with `activationAllowed=false`; none of the changed files is a binding entry, and every bound file is identical between the reviewed source and the locally checked source. Full hashes, paths and tree pins are in [verification.json](server-2fb0be78/verification.json).

## Findings assessed

| Change / contract | Independent assessment |
| --- | --- |
| Feed authority, B4-S01 / C-4.3 | PASS. `contentDeliveryService.js:515` calls existing `visiblePostReferences` for both global batches and representatives, then requires the current row's `versePostParticipation`. It returns the freshly authorized row, not the earlier candidate body. A different Verse/type/persona is withheld before projection. The WeakMap seat is bound to that returned row and viewer, so participation does not create a new per-post DB read. Owner private access remains; an ordinary active membership does not grant private-work access. |
| Lifecycle, privacy and moderation | PASS within isolated IO checks. The reused authority resolves exact author/persona/Verse, then applies Verse availability, owner-hidden state, containment, audience/tier, same-Verse mutual-follow privacy, shared moderation and age/classification. Failed membership authority returns500 without packets. No new access bypass, fallback public grant or permission cache was introduced. The existing containment helper's logged fail-open policy is inherited, not newly claimed fail-closed. |
| Exact seat, B4-S04 | PASS. `versePostReadRule.js:169–171` adds exact `persona.verse_id` equality to the membership-named self-Verse seat. In a direct negative comparison, R12 selects the sibling-Verse persona; the candidate returns null. The existing fallback exact-Verse seat, participation-ID match, owner semantics and predefined seat preference remain intact. The fixture is not evidence of corruption in the owner's memberships. |
| Cursor progress | PASS. When an admitted remainder exists, pagination resumes after the last selected raw candidate. Otherwise it advances through the scanned raw batch, including empty filtered batches at the five-iteration cap. The cursor preserves microsecond timestamp text and ID tie-breaking. Additive first-page representatives do not move the global cursor. `hasMore` truthfully means unscanned candidates remain, not guaranteed permitted results. |
| Client continuation dependency, B4-S05 | CONFIRMED OPEN. R12 `FeedSection.jsx:2757–2763` removes `packetListRef` in its empty-packets branch. The published empty-page contract therefore needs Android's reachable bounded continuation. This partial backend PASS does not approve deploying it as a complete unchanged-client combination. |
| Reader avatar projection, B4-S02 / C-5.1 | PASS. `readerRuntimeService.js:140–143` validates a string with the existing URL policy before applying `projectMediaUrl`. The real resolver keeps the original bucket/object key and cache-buster and only transforms recognized Rora Storage origins. Relative/already-gated/external values retain their identity; unsafe schemes refuse. Resource Core descriptors remain opaque. Curator/member call sites and exact-Verse/lifecycle/block filtering are retained; no Main-avatar substitution or stored-descriptor rewrite was added. |
| Media evidence | PASS with the precision note below. The recorded read-only query, authorization evaluations and bounded approved-origin anonymous GET support the reported provenance and decoded-byte result. They do not establish a preserved-session native-discussion response, private-viewer byte request or installed image rendering. |

The read-authority modules, recipe projection helpers, media resolver, added service tests, evidence collector and affected Feed consumer were inspected. No route/mutation signature change is present. The broader server units and native reply completeness remain outside this publication.

## Independent executable checks

The managed checkout has no installed Vitest dependencies; none were installed. The supplied77/77 server transcript and test source were reviewed, **not independently rerun**. Instead, [run-contracts.mjs](server-2fb0be78/run-contracts.mjs) loads exact immutable Git modules in an isolated Node VM, replacing persistence and unrelated enrichment. It reuses the published read-only PostgREST simulator but adds independent expectations and pagination enumeration. It cannot load the real DB/logger or call a network client.

**23 checks PASS**, including **1,536 pagination cases**:

- Negative R12/candidate comparison for private member admission, cross-Verse named seat and unresolved legacy avatar presentation.
- Current owner allowance, ordinary and representative private refusal, duplicate Verse IDs, archive, hidden owner, quarantine, held/blocked posts, prohibited/mature classification, lost membership and inactive/mismatched personas.
- Current-body projection, concurrent Verse/persona changes, and failed authority reads.
- Five-scan empty-page continuation, six-digit timestamp and ID cursor, final exhaustion and representative independence.
- Every visibility mask for nine ordered posts at limits1/2/4, traversed through continuation cursors: all admitted global rows appear exactly once and traversal terminates. Representatives are tested separately because they are intentionally additive.
- Invite-only member access, exact mutual follows, and legacy predefined unscoped seats.
- The exact extracted `safeAvatar` helper with the real URL policy/projection/reference modules: approved origin, original object key, `v=7` cache-buster, already-gated/external/relative identity, unsafe schemes and opaque Resource Core descriptors.

The avatar helper test is narrower than the server's full Reader read/reply/create/edit/preview/curator service cases. Moderation, enrichment and persistence remain synthetic. These checks do not certify real SQL query execution, live middleware, production latency, session-preserved HTTP or phone rendering.

Reproduce from this checkout with the existing host Node:

```sh
~/.local/share/rora-relay/node-v22.23.3-darwin-x64/bin/node --experimental-vm-modules docs/reports/main-batch4/ios/reviews/server-2fb0be78/run-contracts.mjs
python3 docs/reports/main-batch4/ios/reviews/server-2fb0be78/verify-publication.py
```

[Runtime results and exact loaded-module inventory](server-2fb0be78/runtime-checks.json); [publication verification](server-2fb0be78/verification.json). JavaScript/Python syntax checks and `git diff --check` pass. Only iMac-owned review reports/index were written.

## Evidence limits and carried findings

The media receipt binds personas315/Verse219 and392/Verse303 to the same owned object through their own stored descriptors. It records authorization for anonymous/28/30 and an anonymous200 JPEG GET,60,474 bytes, SHA256 `4b2ee91073952b0b029893631e11117613b9b709c7adf924195540d09c6f1285`; full decoded dimensions736×736×3 agree with1,625,088 raw bytes. I checked internal consistency and collector behavior; I did not repeat the DB read, fetch or decode.

**Nonblocking evidence precision:** persona315 has an active `verse_sub_accounts` reference in the capture. Persona392's reference list contains only the active `user_profiles` row; its own stored persona descriptor still resolves to the same authorized object. Do not generalize the report's phrase “active verse_sub_accounts media references” into proof that both personas have such registrations. No registration repair or permission change follows from this note.

The three Reader participation source-pattern failures are retained as the server's11/14 historical result. Its recorded baseline/current checks are identical; the test and all inspected frontend files are unchanged from R12. The only differing source-read file is the Reader runtime's narrow projection delta. I did not rerun that historical script or reclassify its failures as passing. The server's16/16 Reader canonical,20 recipe and41 instance-native results remain attributed to server; prior applicable evidence carries without a broad suite restart.

Feed admission adds batched authority reads and retains final packet moderation. Five candidate batches bound the global scan, but latency on the eventual combined deployment remains unmeasured. The representative sample remains capped at four raw candidates per source and is not a complete per-Verse inventory.

## Disposition

Implemented and independently reviewed: the three scoped runtime corrections at this exact source pass. Deployed/installed/observed/owner-accepted: no new claim. Still open: Android B4-S05, preserved-session access traces, full Reader service rendering on both phones, other avatar paths, native reply completeness, remaining backend units and final release gates.

Server may continue its authorized remaining units. Retain C-4.3 as a client dependency, keep the media reference precision above, and publish a new exact source for later changes. No backend correction is required by this review. No production, credential, phone, dependency-install, build, installation, migration or deployment action was performed.
