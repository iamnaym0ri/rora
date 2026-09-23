# Phase 7 handoff — release preparation

September 23, 2026. Phase 6 construction is on
`track-b/p6-lifecycle-reliability`. The [implementation report](../reports/mobile-construction-phase-06.md)
records exact implementation/report provenance and verification. Do not treat
this handoff as authorization to run Phase 7, merge, deploy, migrate production,
enroll accounts, activate providers or publish an app.

## Release ordering and workers

1. Shared schema/account/privacy owners review the open Phase 6 migration and
   cumulative Track A overlaps. Apply the existing push migration, then the
   complete `TRACK_B_2026-09-23_dm_notification_recovery.sql`, **before any code
   deployment or auto-deploying merge** that activates the deletion manifest.
   Phase 6 applied these only to disposable PostgreSQL / `rora-b2-trial`.
2. Run `npm run preflight:mobile` against the intended release database. It is a
   catalog-only check, also mandatory before the production server listens,
   even when push is disabled. The `required_contract: phase6-actions-v1`
   argument rejects the earlier closure-only RPC signature. Missing tables,
   triggers/functions or an unavailable schema RPC block rollout. Ensure the
   API schema cache observes the reviewed migration before running the check.
3. Schedule the existing external push dispatcher, not another provider worker.
   It also recovers atomic Main DM notification jobs, including while live
   provider sending is disabled. Jobs have six attempts, sixty-second leases,
   four-hour recovery cutoff and twenty-four-hour cleanup. There is no history
   backfill. Preserve the existing push-delivery retry/health configuration.
4. Schedule `npm run cleanup:mobile-actions` daily through the existing worker
   scheduler. It deletes receipts older than thirty days. Keep prior protected
   data verifier keys available across that receipt window. Continue existing
   staged-media cleanup and account lifecycle workers. Scheduling/monitoring is
   a release configuration gate, not assumed to exist on production.
5. Preserve **Apple token storage before Apple provider activation**. The
   separate reviewed Apple migration/readiness requirement is unchanged.
   APNs/FCM keys, Firebase configuration, seller accounts and real associations
   still do not exist; follow the Phase 5 configuration sequence in Phase 8.

The isolated API container still serves Phase 2 source. Phase 6 stack proofs
imported this worktree's actual handlers/models and used the isolated database,
gateway/REST and fake provider directly. No service was rebound or published.

## Added persistent data and privacy preparation

| Store | Data / retention / deletion |
| --- | --- |
| `main_message_notification_jobs` | Message/user IDs, state, timestamps, attempts, lease and fixed failure code; no body/token. Four-hour eligibility, cleanup after twenty-four hours. Message FK cascade plus explicit account-deletion entry. |
| DM `inbox_events` | Fixed generic copy, persisted message/thread/actor identity, stable DM event key. Delivery carrier is marked read; existing inbox retention/account deletion applies. Conversation unread authority remains separate. |
| `client_operation_receipts` | Account, operation UUID/kind, keyed request HMAC, result ID, creation time. Thirty days plus required scheduled cleanup. Service-role only; explicit account-deletion entry; survives result deletion to prevent resurrection. |
| Resource operation columns | `client_operation_id` and `client_request_hash` on messages/posts/comments. Retained with the content row and removed with that row/account; distinct from receipt cleanup. |
| `rora.recovery.v1` | Authored private draft/intent fields, minimal reply identity, selection, file names/types/sizes/digests, opaque staged resource IDs. Seven days since last saved edit/state, fifty entries, 768 KiB conservative budget. Account/logout cleanup; no credential, file-byte, conversation/feed cache. |
| `rora.push.taps.v1` | Opaque event/attachment IDs, processing status and time; fifty entries, pending one day, completion/refusal five minutes; separate from read receipts. |
| `rora.push.installation.v1` | Versioned opaque installation ID only. Account reset/detach clears the hint. No persisted OS token or attachment tag in this hint. Server attachment remains bounded/revocable. |

Update store privacy/Data Safety disclosures and the data inventory from actual
source, including local authored data, hashes, retention jobs and account
cleanup. Existing legal text, selection IDs and activation prohibition were
preserved; source bindings were refreshed. Phase 6 adds no SDK/plugin or native
permission. Inventory still includes the existing Capacitor, LiveKit and
APNs/FCM paths and their native transitive dependencies. Do not describe local
WebView storage as an end-to-end encrypted draft backup. Exported OS copies
remain outside app revocation.

## Version, compatibility and reconciliation

Preserve installed-client contract revision 1, absent-versus-empty capabilities,
persisted recipe identity, unknown payload preservation and server-verdict
preference. Bind real version/build numbers and exact capabilities to the
release artifact. Prepare minimum-client/update-required configuration through
the existing compatibility mechanism; Phase 6 invents no final store ID or OTA
update channel. Retain the provisional trial identities until release owners
choose their replacements.

Current main is `405e57789b63910f9aa2a7d01c3b1775dcb2947d`. Against the common
pre-parallel anchor `f8374869`, seven Phase 6 paths and twenty-two cumulative
mobile paths overlap Track A; the report lists them. No merge or shared-owner
approval occurred. Reconcile account deletion entries and route/server hooks
additively. Preserve publishing/founding hooks, audience restrictions and
`outreachDraftGuard`; these newer Track A modules are not installed on this
branch. Reapply minimal runtime/presentation edits after reconciling the recipe
owners' code. Keep `/p/:token` on its intentional canonical browser fallback
until the existing Track A renderer and read-only restrictions are integrated.
Refresh legal bindings after that reconciliation, rather than copying one
branch's hashes over changed code.

DM push is complete software owned by this phase. Track A's request-shipped and
owner-alert producers remain separate missing producers, not fake notification
adapters in this branch. Aesthetics' separate activity store is unchanged.
The September 20/21 historical packet reconciliation stays with the strategy
owner: current parent `p1.md` is the Phase 5 brief and `p2.md` is an A3b Audience
brief, not recovered copies of those packets.

OAuth-only deactivation remains the account-lifecycle owner's separate software
follow-up. The inherited account-lifecycle source assertion and unused feed
variables are recorded explicitly in the report. Keep those software items
separate from Mac/signing/provider/device evidence.

Phase 8 must exercise real process termination, draft/attachment loss, uncertain
send recovery, call permission denial/late grant, background interruption,
rapid reconnect, account A→B, restrictions and all provider failure cases.
Android debug and unsigned release compilation is local construction evidence;
iOS remains uncompiled. A phone test failure requires repair and retest.
