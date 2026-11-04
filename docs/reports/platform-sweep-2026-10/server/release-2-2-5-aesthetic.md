# Release 2.2.5 — W26 Aesthetic rooms and tracker; W09 correction

Task PLATFORM-SWEEP r3 / server-fix-continue, server-mw1kr1ye-lt1xy.a1.
Base/input `b802561febbe49b9026e025fbfd468c6e1ec7850`, server-work #1934,
message `0a01a4ab-091c-4bcc-a15c-56d5858bd7c0`. Source is the commit containing
this report on server/platform-sweep-22-r; exact pushed SHA in the handoff.

## Result

PS-FUNC-API-084 (W26 rooms) and PS-FUNC-API-085 (W26 tracker) are
**fixed-unverified**: implementation and isolated proofs complete; independent
review, combined release and live/installed observation remain. PS-FUNC-API-080
retains fixed-unverified under the corrected bounded W09 scope. PS-FUNC-API-081
(alias coordinator080b) remains deferred P3. No owner acceptance claimed.

Start check: context/directives/AGENTS read; clean exact base fetched from the
remote and SSH push dry-run passed. All12 supplied artifact hashes verified.
Inbox1932/1933 read together once: Android d115f4b3 fetched for context; its W04
client progress and final-candidate binding cadence carry. No client merge or
intermediate binding fold. Prior W24 is complete in server scope, not repeated.

## Coordinator W09 correction

The coordinator corrected the previous stop instruction: no NEW discovery,
markers or SQL, not removal of e2bd8fa6's existing listed Hub counts. This delta
restores that behavior. Existing authorized Hub target adapters/read markers
contribute to both Look Into rows and aggregate, with pool6 and strict safe
integer summation. A failed included rail is unavailable, never a fresh zero.
DM6 + listed Hub8 = Look Into14; Main2 yields total16.

`lookIntoScope` is now `direct_messages_and_listed_channels`. Hub rows carry
`unreadAvailable:true`, `unreadIncludedInTotal:true`; their listed targets carry
`unreadAvailable:true`. Reader/Showcase work-discussion rows/targets remain
unavailable and excluded; their placeholder zero is not read evidence. Android
restores listed Hub badges while preserving last-known failed-rail values.

Existing Hub participation1000/target24/message1001 bounds and created_at marker
semantics remain. This is not an exhaustive or delivery-aware unread total.
No new discovery engine, read marker, SQL, content-fetch API or authority rule.
081/080b carries broader coverage. Separate reads are not an atomic snapshot.

## W26 room policy and existing data

Aesthetic is the predefined experience (`is_predefined:true`, canonical
`template_key:aesthetics`, legacy aesthetic alias; slug only if template absent).
Self-Verse recipes share `aesthetic_club`; it is not Aesthetic identity. A
self-Verse with that template or a matching display slug remains unaffected.

The baseline generic POST rooms handler had no Aesthetic restriction. A
synthetic predefined row with an actual owner reproduces room creation. This
is a policy gap, not a proven live authorization bypass: the real predefined
Verse's ownership is not assumed. Existing authentication and actual-owner
checks still run first. A permitted Aesthetic creation request now returns409
`aesthetic_room_creation_disabled` before any room, membership or audit write.
Other recipes retain existing validation, authorization and compensation.

Authorized entry (`verse.capabilities`), rooms GET (`capabilities`) and
recipe_state (`recipe_state.capabilities`) expose `canCreateRooms`. It is false
for Aesthetic and nonowners; other actual owners retain existing capability.
Clients hide create unless exactlytrue. This hint grants no access.

Legacy Aesthetic add/set already refused410 without writes; they now return the
published409/code while retaining deprecated/message/subAcc fields. Set remains
wholly disabled, not a new replacement/removal operation. Legacy remove stays410.
Existing room rows/read projections and data remain intact. Source audit found
other room inserts only in self-Verse creation and recipe migration; creation
sets is_predefined:false and migration already rejects predefined Verses before
writes. No historical rooms are removed or rewritten.

## Tracker causes and repair

The first12 isolated boundary tests on baseb802561f produced10 failures and2
passing controls (baseline.txt; includes the room policy/capability expectations).
They reproduced actual service behavior:

- refresh writes `verse_tracker_snapshots`, but GET used only legacy acc_settings;
  the next GET could return the obsolete snapshot after a successful update;
- single-flight used a Main user ID when no subaccount was supplied, so concurrent
  refreshes for two self-Verse instances could return the first persona's result;
- failed persistence still returned200/source:fresh, and missing persona returned
 200/null instead of the read endpoint's404;
- failed table reads could be treated as an absent row for a speculative CAS.

GET now prefers the dedicated row and attaches its authoritative revision.
Legacy settings remain a bootstrap source when no row exists. On read failure,
GET returns an explicitly stale fallback with source:snapshot_read_failed_fallback;
it does not write. Forced GET/timezone refresh failure returns stale:true and
source:refresh_failed_fallback. A failed explicit POST refresh returns500; a
missing persona returns404. Refresh identity is resolved through the existing
membership-aware lookup before coalescing, and the key uses the actual persona
plus Verse type. Same-persona requests still coalesce; distinct instances do not.

Writes reuse the existing compare-and-swap RPC and expected revision. Failed
reads stop the compute before a speculative write. A CAS loss reads and returns
the committed winner with source:superseded, without retrying the write; a missing
winner is an error. No successful response claims that an unpersisted computation
was saved. Only successful computation advances the minimum-interval throttle.

Entry/refresh subAcc includes a response-only current tracker projection while
preserving unrelated settings; no legacy document write is introduced. Existing
predefined Aesthetic presence/read/send paths now consult this same snapshot even
when the legacy copy has a recent timestamp. Routing algorithm, authority and
tracker scoring/threshold/history engine are unchanged. The actual chat-read
fixture proves the persisted identity drives routing; other entry/presence/send
wiring is source coverage, not an installed claim. Recommendation cards about
other personas and their independent population/event ingestion are not certified
by these self-tracker fixtures.

Client contract walkthrough-2026-11-04.11 retains the tracker snapshot/summary
shape, existing endpoints and required self-Verse verseId. Preserve revision,
source and stale; refresh failure retains last-known presentation and must not
claim updated. Only version/unread/aesthetic sections change from .10. Six new
desired examples; the56 prior examples remain except the explicitly corrected
unread scope and mixed-total example.

## Verification

- I/fixture: **123/123 Vitest across5files,28 new W26 cases**. Actual handlers,
  engine, serializers and unread aggregators with isolated model/network I/O.
  New cases include sequential changed input/readback, same-persona coalescing,
  separate-instance concurrency, CAS winner/no retry, read/write/forced/timezone
  failure, missing/auth-denied persona, room mutation refusal, existing room
  reads, other-recipe control, chat routing and recipe_state capabilities.
- I/C: **57/57** existing pipelineReconstructionPhase5.contract checks. Algorithm,
  SQL and tracker table/RPC unchanged. This includes source/pure assertions and
  is not PostgreSQL execution evidence.
- C/I: **12/12** package probes,62 desired examples. These are examples, not
  implementation evidence. Final test commands are in evidence/checks.txt.
- C:12/12 input hashes;3 own existing bindings refreshed/357 valid;
  activationAllowed=false and all3 Vercel guardsfalse. Legal readiness still has
  the same4 unresolved prerequisite/selection/evidence issues; no binding mismatch.

No production/catalog/SQL/provider/installed proof was taken. Persistence calls
and CAS were isolated; this does not establish live event ingestion, runtime SQL
permissions or the owner's exact tracker state. Earlier W24/source/DB proofs
carry unchanged. Full combined CI and one final phone parity remain release gates.

## Release, rollback and handoff

No new migration, variable, dependency or build is required by this chunk. Existing
tracker table/RPC are reused. Include these reviewed backend bytes in the combined
2.2.5 owner-granted release. Migrations31–37 and W06 www hosting correction remain
carried grant steps; do not apply them here. Rollback this chunk by rolling back
the API to the preceding reviewed release; existing room/snapshot data is retained.

Next: C-PRIV signed-in/moderation proofs for071/737/734/735/736, then carried P3s069
portal,067 create-gate, board/Verse counts and061 route-less logs. Calls' server
needs and the next E2EE groundwork step OFF last. Full server-source only when the
server package is complete; this checkpoint is server-work.

MAIN UI TOUCHED:none. SWEEP-SOCIAL ledger delta0, no reversal needed. Skills:none
applicable. No production action, build/install/deploy/env change, user email,
phone/account action, client/native edits, forbidden file access or secret-value
reads. Preservation objects/recovery evidence unchanged. PS-3.11 stays in_progress.

CONTEXT FILE: docs/reports/platform-sweep-2026-10/server/context.md @ this source.
