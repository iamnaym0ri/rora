# Main closure S2.C — read-position privacy

Status: **LOCAL_COMPLETE_DEPENDENCY_PENDING**. Implementation and local regression proof
complete; lead integration, deployment and device acknowledgment remain. This is not
`SERVER_MAIN_CONTRACT_READY` or `READY_MAIN`.

Implementation: `6fcb57029b7501633e7722b4fcee1e05a10c6fc3` on
`server/phase8b-main-privacy`, base `dd9b2c04cf8ebc0d65e5083fb37438c847739c5e`.
Worktree: `/home/iamnaym0ri/projects/rora-p8b-main-privacy`.
Receipt prepared 2026-10-05 06:08Z. No production HTTP request, data mutation, migration,
deploy, environment change, build, push or phone action was performed by this helper.

## Contract and implementation

Main `shapeThreadSummary` previously copied every participant's `last_read_at` into
`participants[].lastReadAt` for every reader. It now retains that property only for
the requesting participant. Peer entries omit the key entirely, including when the
stored position is null. The same projection covers the list, full/detail, older
and since paths, and the development JSON-file fallback.

Verse `getDmThreadsByIds` had the equivalent disclosure in `members`, `other` and
`others`. Only `members`' requesting `selfSubAccId` retains `lastReadAt`; every peer
alias omits it. A null own mark stays explicitly null. This function also feeds
detail/create/group responses and Overview consumers.

The caller's canonical read mark, participant identities, joined dates, group
roles, thread ownership, unread counts and pagination remain intact. Main read
answers still omit `changed`; the extra safe reread remains. Main and Look Into
realtime emitters were not edited and thread frames remain content-free. No
replacement receipt representation was necessary: no supported read-receipt UI
or peer-position dependency was found in either published shared app source.

An additional path needed closure: `verseService.tryUpdateDmCacheForUser` persists
thread summaries in `verse_sub_accounts.acc_settings.dm_threads`. Fixing only the
fresh thread model would leave old peer marks readable in runtime bootstrap,
join/restore, settings and social-operation subaccount responses before a cache
refresh. `dmThreadCachePrivacy.js` projects only this known settings cache, removing
`lastReadAt` and `last_read_at` from its `members`/`other`/`others` entries. It is
called explicitly at subaccount return boundaries in `verseModel`, `verseHubModel`,
the predefined identity return and the self-Verse identity return. It does not
scan unrelated JSON responses or change joining/auth decisions.

All raw positions in this display cache, including its owner's, are omitted:
some subaccount rows are also returned to a different account, so cache ownership
is not response authorization. The authoritative thread endpoints still retain
the requesting account's mark. The shared app does not consume cached read marks;
its initial thread labels, previews, members and unread count are preserved.
Malformed member lists/cache shapes fail closed; legacy JSON-string settings
are projected while preserving their representation. Input objects are not
mutated. There is no bulk rewrite or claim of historical database-copy erasure;
ordinary subsequent cache/settings refreshes may replace cached values as before.

`shared/legal/release.json` re-records only the reviewed `verseModel.js` fingerprint.
No policy text, activation, collection or consent setting changed. After combining
metadata work in that same file, the lead must recompute its final fingerprint.

## Verification

Evidence directory:
`docs/reports/phase8b-main-closure-server-2026-10-05-evidence/read-privacy/`.
`receipt.json` records full source hashes, commits, contracts and result counts.

| Check | Result | Evidence |
|---|---|---|
| Identical six-case stack proof on unfiltered base source | **2/6 pass; 4 expected disclosure failures**: Main DM, Main group, Verse DM, old cache | `baseline.txt`, `baseline.json` |
| Same proof on scoped implementation | **6/6 PASS** | `stack.txt`, `stack.json` |
| Cache projection, cursor and legal guard tests | **10/10 PASS** | `unit.txt` |
| Realtime gateway contract | **29/29 PASS** | `realtime.txt` |
| Legal artifact integrity; syntax on changed modules; `git diff --check` | **PASS** | implementation/receipt |
| Live deployment and physical phones | **NOT RUN** by helper | lead/device acceptance required |

The real-stack proof uses the lead's isolated current-schema clone, PostgREST,
real Main/Verse Express routers/services/models and SSE. Synthetic cookie sessions
double only `requireAuth`; real sign-in/legal onboarding is outside this proof.
The stack helper refuses external fetch egress. No synthetic account is added to
production. The clone and its PostgREST container are removed after each run; the
lead owns the parent proof environment.

The cases establish:

- Main direct/group list/full/older/since responses omit every peer marker and
  retain each authenticated member's own mark. Joined dates/group owner role remain;
  unread goes 3 to 0 after read; older and since page continuation work; a
  nonparticipant receives 404; read answers contain no `changed`.
- Verse list/detail/model responses and fresh cache preserve requester state while
  all peer aliases omit marks, including a null peer mark. Numeric/string self
  identifiers and a null own position are covered; unread remains 1.
- Persisted old cache cannot disclose positions through own/foreign model reads,
  member batches, search, Main bridge, settings-write answers or the separate
  predefined/self-Verse identity return paths. An actual Main already-joined HTTP
  answer is also checked. Read projection leaves the database cache unchanged.
- Actual extracted Android and iOS shared realtime/client modules receive an
  incoming message, its edit and its deletion without reopening, while collected
  thread SSE frames carry no message content, reader identity or position.

The last bullet runs real plain JavaScript shared modules through the existing
`mainConversationHarness`, which mirrors the React conversation orchestration.
It is compatibility evidence, not a physical-phone or rendered React UI test.
The development JSON-file fallback shares the changed projection but was not
separately exercised; production uses the database path.

Reproduction from `backend-logic`:

```sh
sg docker -c 'RORA_PROOF_STATE=/absolute/proof-state.json node --experimental-test-module-mocks --test tests/messagesReadPrivacy.pgproof.mjs'
node --test tests/dmThreadCachePrivacy.test.mjs tests/messageCursor.test.mjs tests/legalArtifactGuard.test.mjs
SUPABASE_URL=http://privacy-tests.invalid SUPABASE_SERVICE_ROLE_KEY=privacy-proof-only node tests/realtimeGateway.contract.mjs
```

The tested source hashes in the receipt identify the exact implementation even
though the stack proof was run before the implementation commit. For the baseline
run only the isolated worktree's changed production files were temporarily restored
from its base; implementation bytes were saved and restored in `finally`.

## Shared-client trace and integration

Inspected/exercised shared app sources:

- Android: `0dc91c9789c1ae19ef2646efbc5fe5866cf86870`.
- iOS: `a35102c0460cb6b635af0fd5f90d4d44f955f739`.
- The lead additionally verified current iOS publication
  `cd4021723c9a5b0e8644127f9c3861a5ff88be8c` differs from that iOS anchor in two
  documentation files only; this helper did not fetch or independently execute
  that newer commit.

The saved `client-read-position-inventory.txt` shows no camel-case read-position
consumer. Snake-case uses are the requesting user's channel read bookkeeping in
`channelListBlock`, `chatroomRailBlock` and `verseNav`, which is unchanged. Main
message normalization and Verse DM thread display use messages, identities and
unread counts, not peer raw marks. `dmThreadBlock` bootstraps from the settings
cache but does not use its marks.

The lead should integrate the scoped implementation and this report/evidence,
resolve any independent `verseModel` changes, refresh its legal fingerprint and
deploy through the authorized server process. No client change or migration is
required. After deploy, verify one controlled Main list/detail and Verse DM
response has an own marker but no peer marker; repeat send/edit/read/unread
behavior in the phones' affected acceptance rows. This helper did not change
push cohort, APNs environment, or either phone branch.
