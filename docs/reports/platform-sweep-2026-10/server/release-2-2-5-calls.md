# Release 2.2.5 — call termination and W-18 state contract

Base `453adcd9c80754abd652c98fa7df13d649964c3b` (server-work #1952).
Task `server-fix-continue`, execution `server-mw1o0789-86jb6`.
The source is the commit containing this report on `server/platform-sweep-22-r`.
Exact base fetched from origin; clean start and push dry-run passed. All 13
input artifact hashes match the fetched commit. No group updates at dispatch.
Context, AGENTS, brief Parts 1/4/5 and current directives read before changes.

## Result and reproduced findings

Proposed **fixed-unverified** (source and isolated fixtures, not live):

| ID | Reproduced base behavior | Change |
|---|---|---|
| PS-FUNC-API-095 | Direct guest `/leave` leaves the host running; `/end` refuses the guest. Ended retries skip failed provider cleanup. | Either recorded participant can end an explicit direct call; both departure rows and provider room cleanup attempted. Terminal receipts expose partial cleanup and permit bounded reconciliation of the same session. |
| PS-SEC-API-096 | `/end` returns an ended session to an unrelated signed-in caller before authorization. | Creator/recorded-participant check before terminal projection or cleanup; outsider denied on both routes. |
| PS-FUNC-API-097 | Active-call query errors produce successful absence/empty participants, and token count errors become zero. | Active reads return 503 `call_state_unavailable`; token participant count is null when unknown. True absence and true zero remain distinguishable. |
| PS-FUNC-API-098 | Join unconditionally promotes a waiting call after a concurrent hang-up; token response survives a hang-up during signing. | Compare-and-set promotion, fresh session/participant checks, late join departure compensation. No claim of revocation of already-issued credentials. |
| PS-FUNC-API-099 | Successive calls in one conversation reuse the provider room name. | New unique room per call; legacy roomless fallback by session ID. Old cleanup refuses deletion when another active/waiting session shares the legacy room. |
| PS-FUNC-API-100 | `requestTimeout:5000` is supplied to an SDK option measured in seconds. | `requestTimeout:5`, confirmed against the installed SDK's `dist/TwirpRPC.d.ts`. No dependency change. |

These are the authorized W-18 server work and confirmed defects on its touched
paths. Existing findings and their evidence are unchanged. The implementation
is confined to `backend-logic/roraArch/services/callService.js`.

## Termination, authority and recovery

Direct means `mode=vc`, Main `main_message_threads.kind=dm` or a matching Verse
`dm_threads.is_group=false`, and exactly two current conversation members,
including the actor. Connected participant count never decides call type.
A group of two, a stage and an open Verse call keep group semantics. Unknown
thread classification returns unavailable before a leave write. The host may
still explicitly end a group. A group guest leaves only itself; the last
participant retains the existing `session_auto_ended` event.

Termination is distinct from admission: a block or follow change must not stop
someone leaving. Recorded identity and conversation type still govern who may
end a live direct call. The provider disconnect webhook may set `left_at`
before the HTTP hang-up; this does not prevent that participant ending the
same direct call. New joins/tokens still use existing contact and minor rules.

The terminal session update is conditional on waiting/active. Repeats preserve
`ended_at`, do not append another session-ended event, and retry incomplete
participant/provider cleanup. Participant cleanup failure does not skip provider
room deletion. Existing end response gains `participantsClosed`; provider
cleanup keeps `providerRoomClosed`. Leave retains `ok:true` and adds
`callEnded:true` with the same terminal fields, false when others remain, or
null when the remaining-count read is unavailable. Provider `not_found` with
404 proves absence; other failures remain false. Already-ended end receipts
retain `message:"Already ended"`.

Clients disconnect local media immediately and reconcile through the existing
authorized `/calls/active` GET. A read failure is not proof of absence. A bounded
cleanup retry uses the exact known terminal session ID; never create/join or a
new call to recover hang-up. Group-leave replay is only idempotent while that
participant has not rejoined; no new operation-key guarantee is claimed.

The session DB, participant DB and provider are separate operations. Receipt
flags deliberately expose partial completion. A process failure between them
still needs authorized recovery. Fresh checks close the reproduced races but
are not a distributed transaction, and do not revoke credentials already
delivered before termination. Provider disconnection is verified here only by
mocked `deleteRoom` invocation/result; actual provider and device behavior
remain release verification work. Legacy duplicate live rooms are not deleted
by retry; false is the honest receipt and an operator reconciliation item.

## Android contract available now

`contracts/walkthrough-225-contract.json` is now
`walkthrough-2026-11-04.15`. Only the calls section changes; the previous 80
desired examples remain and six call examples are appended (86 total).

- Muted and camera-enabled state come from actual LiveKit track publications
  after the SDK action, not new REST toggles or persisted database flags.
- Deafen uses the **existing reliable participant data channel** with topic
  `rora.call.state.v1`, payload `{type:"rora.call.state",version:1,seq,deafened}`.
  It is UI-only self-report, scoped to provider sender/current room/SID, with
  monotonic sequence per connection and a 256-byte bound. Unknown is null.
  Ignore malformed/out-of-order packets and claimed identities/authority.
  Publish confirmed state on changes, peer connection and reconnection; clear
  it on disconnect/replacement. Local deafen silences remote playback;
  microphone and camera remain represented separately by actual tracks.
- Token grants remain byte-equivalent in meaning: join, publish, subscribe,
  participant data only. No metadata-update, room-admin or recording grant.
- `/leave` and `/end` request shape is unchanged. Consume the receipt additions
  above and nullable token participantCount. No new HTTP endpoint is needed for
  these UI controls.

The shared-client handler/rendering and physical behavior belong to Android;
these data-channel rules are a contract, not an implemented client claim.
This publishes that shape before its client work. Existing call reporting
remains participant/call metadata only. No recording, transcription,
compositing or call-content moderation was added. E2EE remains OFF, and public
copy remains “Calls are encrypted in transit and not recorded.” The separate
next groundwork step at the existing token/setup endpoint remains next; the
entire server package is **not** declared complete by this checkpoint.

## Evidence

All commands use the established sanitized runner (blocks env-file reads,
synthetic IO only):

```
node docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-5-media/run-tests.mjs backend-logic/tests/callHangup225.test.mjs backend-logic/tests/callMinorRule.test.mjs backend-logic/tests/callServiceReadiness.test.mjs backend-logic/tests/cs2ReportCallContextRoute.test.mjs
```

I: **51/51 in four files**, including **37 new** handler fixtures. Covers Main
and Verse host/guest direct termination, two-person groups, stage/malformed
direct controls, waiting cancellation, outsider/never-participant/current
membership gates, post-block exit, webhook-first hang-up, repeated/concurrent
termination, partial cleanup/retry, not-found distinction, room identity,
join/signing races, nullable count and active-read failure/true absence.
Existing real minor/follow/block policy and reporting tests carry 14 passing
cases; SDK/provider IO in the new suite is mocked. No external media call.

I: exact-base negative control via `baseline.config.mjs`, which loads fetched
base service bytes through Vite without overwriting the worktree:
**27 fail / 10 pass** against the same final 37 fixtures. No adapter exception
is counted as a product finding. Initial baseline (27 tests) was 20 fail/7 pass;
the additional active-recovery reproduction was 2 fail/35 pass before its fix.
Those intermediate receipts are retained and identified as such.

C: existing contract probes pass against 86 desired examples, independently
of the implementation tests. `verify.mjs` checks exact inputs, contract delta,
old register identity, source boundaries, legal hashes and deployment guards.
Syntax and scoped secret/diff checks recorded alongside the tests.

## Release and remaining work

One own legal binding refreshed (`callService.js`); all 357 bindings valid.
No intermediate Android binding fold; its final cumulative request is still
applied at candidate. `activationAllowed=false`; three Vercel deploy guards
unchanged/false. The same four inherited legal readiness issues remain.

No SQL, migration, build, dependency install, production request/write, deploy,
variable change, user email or phone action. Thus no build check_go invocation
was needed. The existing 31–37 migrations still belong to the combined grant.
Independent review, client integration, provider/live proof and final phone
parity remain; C-PRIV live matrix remains carried unchanged. This turn advances
PS-3.25, PS-3.01 and PS-3.11 within **in_progress**, not verified or accepted.

Next: E2EE groundwork OFF at the existing call setup boundary, then final
cumulative source/binding/review preparation. No production or phone step now.

MAIN UI TOUCHED: none. SWEEP-SOCIAL ledger delta: zero, no reversal required.
Skills used: none applicable. Preserved Photo312/event1917, Video323/event1928
and closed recovery evidence; no forbidden replay or checkout/daemon changes.

CONTEXT FILE: docs/reports/platform-sweep-2026-10/server/context.md at this source.

/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/release-2-2-5-calls.md
/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/contracts/walkthrough-225-contract.json
/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-5-calls/
