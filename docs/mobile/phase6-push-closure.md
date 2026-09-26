# Phase 6 opening push closure

This record supersedes the Phase 5 handoff's restrictions on DM integration and
persisted tap bookkeeping. Phase 6 authority is the original checkout's
uncommitted `docs/parking.md`, September 23, 2026. Phase 5's actual complete tip
is `2ac5e6267aa16ddc619fbdc7e5ae81ed191e1cfe`; no later separate legal commit
exists, despite that report's wording. Its bound source hashes were current.

## Carryovers

- **A1 implemented:** Main direct/group message INSERT creates an atomic,
  content-free producer job. Existing forward/share writers also pass through
  this model/table. No historical backfill. Six attempts, 60-second lease,
  four-hour expiry, worker cleanup after 24 hours. The same external dispatcher
  recovers jobs, including a message whose inbox insert failed. A new
  `direct_message_received` type uses `directMessages`, fixed copy, stable
  `dm:<message>:<recipient>` identity and a partial unique index. Its inbox row
  is a delivery carrier with `read` status: conversation seat timestamps remain
  the only unread authority. Receipt/tap does not mark the conversation read.
- **A2 implemented:** at most 50 versioned opaque event/binding/status records,
  24-hour pending expiry, five-minute handled/terminal dedupe window; processing
  becomes retryable after reload. Account reset clears old records. Dispatch
  must return success before completion. Route replacement makes repeated
  dispatch harmless; there is no atomic exactly-once claim across OS/storage/
  navigation. Storage failure degrades to bounded memory, retaining validation.
- **A3 implemented:** push-only strict authority, separate from inbox/email.
  Lookup failures throw into bounded dispatcher retry / tap 503. Denials yield
  suppression / non-disclosing 404. Current account, block, target and preference
  checks apply at dispatch and independently at authenticated tap resolution.
- **A4 implemented:** catalog-only `mobile_release_prerequisites_v1`, CLI
  `npm run preflight:mobile`, enforced before the production server listens.
  Missing required objects block startup regardless of `RORA_PUSH_ENABLED`.
  The final Phase 6 RPC requires `phase6-actions-v1` and also verifies the
  operation ledger/triggers; the earlier closure-only signature is rejected.
  Both Phase 5 push and the complete Phase 6 migration must precede deployment or any
  auto-deploying merge. They have only been applied to isolated fixtures.

## Eligibility matrix

All families require current recipient account (existence, age/eligibility,
non-deleting and non-banned), current actor where present, applicable category,
and actor/recipient blocks. Dispatch additionally requires opt-in/device enable,
non-expired attachment and exact revision. A supplied tap binding is compared
to the authenticated installation's current revision. Targets are read fresh.

| Family | Existing emission | Phase 6 dispatch and tap |
|---|---|---|
| Main direct/group DM | Persisted message + current seats; category; accounts; block/restrict; moderation | Same; sender excluded; joined-before-message; closed seat; four-hour message expiry; dispatch checks seat read time, tap can revisit a read message |
| Friend request / acceptance | Inbox social gate | Pending request still exists / friendship still exists; current actor |
| Published Verse engagement | Publication action and inbox gate | Active published Verse, current profile/publication audience (not blanket membership), Verse mute, reaction/comment still exists, moderation |
| Invite | Directed sealed recipient token + inbox gate | Current invite, same Verse, not revoked/expired/exhausted; recipient need not be a member |
| Join request | Owner-directed request + inbox gate | Pending request and current owner; no invented owner membership requirement; Verse mute |
| Member joined / invite accepted | Existing membership emitter | Active Verse and current recipient owner/membership, Verse mute |
| Ownership offer | Existing transactional RPC | Pending recipient offer; all offered Verses still active and owned by offerer |
| Group ownership | Existing succession emitter | Current open owner seat |
| Main mention/share | Existing inbox gate | Current post audience, owner/actor account and blocks, moderation, existing referenced comment |
| Verse mention/share | Existing gate | Current membership where the post identifies its Verse; inaccessible targets refuse |
| Verse removed | Existing lifecycle emitter | Notice remains available without requiring the removed Verse |
| Platform/moderation notice | Existing account-directed emitter | Current account and applicable actor checks; removal notices remain resolvable to inbox |
| Retired/refusal/routine types | Retained historical vocabulary | Existing explicit no-push policy preserved |

Main has no separate persisted thread-mute field. Existing restrict, closed-seat,
category, account push and per-device switches are honored. Verse chat is not
reclassified as Main DM. The separate Aesthetics activity notification system
remains outside this producer.

## Evidence and limits

Actual Main and group handlers, current models, PostgREST and isolated PostgreSQL
reach a fake provider. Proof covers event duplication, sender/restricted
exclusion, changed block/category, conversation read time, missing-event recovery,
old binding refusal, removed message and transient authority failure. Disposable
PostgreSQL exercises absent/present prerequisites, no backfill, concurrent leases,
stale completion, expiry/budget, uniqueness, browser-role denial and cascade.
Tap tests reconstruct the journal to simulate reload and cover auth interruption,
processing recovery, account change, quota/corruption and unknown version.
These are local storage/process simulations, not physical process-death proof.

Provider acceptance cannot guarantee device display, reading or recall. Recovery
stops at the bounded expiry/attempt limit. Client send identity across request
retries is connected by the Phase 6 reliability implementation; event retries
use the same persisted message identity. See the [final contract](phase6-reliability-contract.md)
and [implementation report](../reports/mobile-construction-phase-06.md). No software carryover is reassigned
to hardware evidence.
