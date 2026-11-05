# Release 2.2 correction review — 9c0e35bd

**CHANGES-REQUIRED.** R1, R2 and R5 are accepted on source and focused
proofs. R3 and R4 are partially fixed; each still has one reproduced P1 defect.
No new finding IDs: PS-SEC-API-725 and PS-FUNC-API-726 remain open.

Reviewed exact server-source #1648,
`9c0e35bd546119a7121a71c249f406db1f63ac47`, ref
`server/platform-sweep-22-r`, only against
`3bcc2c8017e6338ce4e90bdb91bbbb353e511a06` (#1643).
Task `imac-review-server`, execution `imac-mvxa0vvx-abrwq`, causation
`51c5b366-a02c-4925-83fb-bbe2ffbe2408`. The start check read the saved context,
directives and grouped board inputs; this correction had no earlier verdict.
Exact source was fetched from origin. Accepted #1643 facets carry.

Evidence labels: **C** source/contracts; **I** isolated fixture execution;
**D** disposable database; **P2** physical phones (none this turn);
**O** owner scope/decisions carried, no owner acceptance.

## Remaining R3 — PS-SEC-API-725, P1

**The status handler discards moderation redaction and returns the original
message.** Current membership, channel and persona checks are now present and
their denial cases pass. However:

- `verseService.js:10877–10878` calls `filterVerseChatMessages([row], userId)`
  and treats any one-element result as readable.
- The real `moderation/readFilter.js:223–235` returns a one-element **redacted**
  owner notice or stripped viewer row for removed content. A nonempty result
  does not authorize the original bytes.
- `verseService.js:10900` then calls `ownerRoomOperationMessage`, which fetches
  the raw message again at line 10814 and projects that raw row. The filtered
  row and its `_moderation` state are lost.

**I reproduction on exact head:** `room-redaction.test.mjs` uses the real
read filter, a mocked moderation repository containing an owner-owned removed
message, and the real status handler. Contact/lifecycle and database storage
are isolated fixtures. The ordinary filter returns `removed_notice`, with
original text absent. Status returns HTTP 200 with the original harmless
`[sweep-test]` text and no removal annotation. `room-redaction-result.json`
records these comparisons without any real user data.

**Controls:** the same handler returns the minimal committed-unavailable 410
when the filter returns an empty list. The candidate authority suite passes
5/5, but its removed-message mock is exactly that empty-list case and misses
the actual redaction contract. The earlier no-authority reproduction now
refuses; its old-source negative control still exposes content.

**Required:** preserve the moderation-approved projection through the response,
or return the minimal committed-unavailable receipt when content is removed or
otherwise not available. Never re-fetch/project an unfiltered row after the
check. Cover the real filter's removed owner notice, stripped row and owner
under-review shapes, as well as normal readable content and unavailable
authority. Keep the accepted membership/channel/persona checks and truthful
terminal recovery. This is the unresolved moderation portion of R3, not a new
scope item.

## Remaining R4 — PS-FUNC-API-726, P1

**The migration protects future deletions but falsely authorizes replay of
actions committed and deleted before migration 25.** The new table starts
empty; its triggers preserve evidence only for subsequent receipt deletions.
The current lookup at `sendReceiptLookup.js:195–237` treats absence from receipt,
tombstone and held-text tables as proof the action never arrived. No epoch,
durable registration or other authority establishes that for a legacy UUID.

**D reproduction:** `hub-rollout.pgproof.mjs` uses the candidate's receipt/send
fixture schema and the **exact migration 25 bytes**. It commits a text-only
action, deletes its message and receipt from another connection **before**
applying 25, applies 25, then checks status and retries the same action. Status
is `not_received`; replay creates one new message. This models a lost original
response followed by deletion from another session before the release.

**I reproduction:** the real `createChannelHubReceiptLookup` over that resulting
state returns `not_received`, `exactReplayAllowed: true`, contract
`cs6-hub-receipt-2026-11-01.2`. See `hub-rollout-result.json` and the second
case in `hub-replay.test.mjs`.

**Controls:** deleting the same action after migration 25 records a tombstone,
returns committed-unavailable and refuses replay with R4A04. The candidate's
6/6 database steps pass, including the concurrent delete/replay lock and its
lock-removed negative control. A service_role SELECT of the synthetic tombstone
also succeeds in the reviewer database. These are accepted post-migration
facets, not a live D-066 receipt.

**Required:** make absence safe across rollout. For an action whose history
cannot be proved under the durable-receipt regime, answer unknown/no replay;
do not infer never-received from an empty newly created table. Use an
authoritative boundary or equivalent proof, never a client-supplied timestamp
or deletion of pending journals. Keep post-migration tombstones and R4A04.
Add the commit → lost response → pre-migration deletion → migration → status
→ attempted recovery case, plus a genuinely new never-received control. No
owner-account data was used or altered in this proof.

## Accepted corrections and carried facets

| Requirement | Proposed state | Independent evidence |
| --- | --- | --- |
| R1 / PS-SAFE-API-723 | fixed-unverified; accepted C/I/D | One scalar snapshot envelope, complete/count/pair validation; capped HTTP 206 and malformed success now unknown; PGRST202 retains known withhold then refuses beyond the bounded stale limit. Real Supabase JS parsing exercised. |
| R2 / PS-SAFE-API-724 | fixed-unverified; accepted C/I | Subject and admission blur paths fence before download/render and before response. Unknown/in-flight withhold refuse; clean controls still render. Existing reveal/child-safety rules carry. Download inventory includes render and forward paths. |
| R3 / PS-SEC-API-725 | open, partially fixed | Membership/channel/persona and empty-filter refusal accepted; real redaction is still bypassed as above. |
| R4 / PS-FUNC-API-726 | open, partially fixed | Post-migration tombstone, atomic replay refusal, lock race, target/persona checks, unreadable-table 503 and account purge exclusion accepted; legacy absence remains unproved. |
| R5 / PS-SEC-DB-727 | fixed-unverified; accepted C/D | Two withhold/release cycles preserve four ordered events, actors, digest and notes; UPDATE/DELETE refused and API roles cannot read/insert history. Rollback retains records. |

R2 also fences the existing DM forward download. The changed function checks
withheld/unknown before reading; unknown maps to retryable media failure and a
withheld source to definite refusal. The source inventory classifies the
remaining internal scan/evidence/stage readers. `readResourceObject` is used by
held-admission requeue, not a browser byte response. No new arbitrary signer or
download response appeared in this delta.

Migration 24's changed forward/rollback hashes and new migration 25's exact
hashes match the published source (full values in `source-checks.json`). 25 is
documented sensitive: triggers on an existing receipt table, additive metadata
table, no existing row rewrite. Its rollback locks both tables before the guard
and refuses with tombstones. 24 locks the event table too and refuses once
history exists. Application, live catalogs and runtime receipts remain part of
the later owner-granted release; none was applied to production here.

The diff is **29 files, 1,030 insertions / 85 deletions**. Every changed file
belongs to R1–R5, associated tests/contracts, the CI proof list, reports or the
three required binding refreshes. Client/native, portal/dist, worker, infra and
dependency lockfiles are unchanged. All 349 source bindings match Git-object
bytes; precisely accountDeletion, messagingService and verseService bindings
changed. `activationAllowed=false`; all three Vercel guards remain false.
Unchanged migration 22/23, rollback-063, optional prescreen, backup notice and
worker-CI facets carry #1643; they were not broadly rerun.

## Verification and limits

| Independent check | Outcome |
| --- | --- |
| Candidate object-fence, room authority, Hub lookup, recheck Vitest | 45/45 |
| Candidate room retry API | 9/9 |
| Candidate subject/admission review | 29/29 |
| Candidate message media release | 14/14 |
| Reviewer original room/Hub regressions | 2/2 now refuse for corrected states |
| Reviewer original moderator blur regression | 1/1 now refuses before download |
| Reviewer real-filter R3 and legacy-rollout R4 | Both remaining defects reproduced |
| Baseline negative controls | Old source fails all 3 corrected safety assertions |
| Real-SDK fence reproducer | New source closes all original cases; old source reproduces all |
| Migration 24 exact SQL | 16/16 D checks, including append-only history and cap |
| Migration 25 exact SQL | 6/6 D checks, including replay race/negative control |
| Reviewer migration rollout | Legacy replay defect reproduced; post-migration refusal and runtime-role read controls pass |

The focused local dependency cache differs from the exact lockfile: Vitest
4.1.11 vs candidate 4.1.12 and zod 4.3.6 vs 4.6.7. Supabase JS 2.91.1 and pg
8.17.2 match. This limitation is carried and recorded, not an exact-lock
installation claim. No package installation or app build occurred.

Docker is unavailable; the saved startup-only adapter runs exact SQL and
candidate assertions on isolated loopback PostgreSQL 18.4. All three clusters
were stopped/removed. Author PostgreSQL 17 evidence and exact-head CI are
separate. The candidate's whole-suite count (3779) is author evidence, not a
local rerun. The final exact-head CI read shows every required job successful,
including whole Backend Vitest, Security Node Suites, both secret scans,
frontend, legal and worker proofs. The conditional Public Schema Exposure Gate
is skipped as configured. Observations are recorded in `ci.json`; green CI
does not override these reproduced defects. No CI job was triggered or rerun
by review.

## Next action and boundaries

Server: address only the remaining R3 redaction and R4 rollout cases, preserve
the accepted corrections, refresh affected bindings/contracts, and publish one
new server-source. Coordinator: retain 725/726 open; 723/724/727 are accepted
on source but remain fixed-unverified until release evidence. PS-3.01,
PS-3.11 and PS-3.26 remain in_progress. No new owner step is required for these
source corrections. Do not assemble this head as a passed release source.

No backend/shared/native product edits by iMac, phone interaction, build,
install, production access/write, deploy, environment change, social action,
user email, store upload or legal activation. Five inherited untracked entries
preserved. MAIN UI TOUCHED: none. Skills used: none; GitHub connector used
read-only for CI. Installed/live verification and owner acceptance are not
claimed. Prior phone preservation and 722 instructions remain in context.

/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/server-review-9c0e35bd.md
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/evidence/server-review-9c0e35bd/
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/context.md
