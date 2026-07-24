Variant Layer Phase 4A-R4A2 — Codex 5.6 Sol Private Attachment Lifecycle and Reliable-Send Completion

doc_key: variant_layer_phase_04a_r4a2_codex_private_attachment_lifecycle

Executor: Codex 5.6 Sol

Execution style: one fresh context window; inspect completely before editing; implement autonomously inside this boundary; stop with a complete report

Phase: R4 reliability lane A, attachment completion tranche (R4A2)

Predecessor status: R0–R3 GREEN · R4A1 durable text lane GREEN within scope / overall YELLOW because Attach is unavailable

R4A1 report authority: doc key variant_layer_phase_04a_r4a_codex_reliable_send_authority_report

Required R4A1 migration: backend-logic/scripts/sql/2026-07-22_variant_layer_phase4a_r4a_reliable_channel_hub_send.sql

Recorded R4A1 migration SHA-256: aff50426418e75736e80f1e5170c0960056b098a081f44f3225ce32fad0f4e76

Production status: neither R4A1 code nor its migration is deployed/applied. Preserve the recorded migration unchanged and layer R4A2 additively after it.

Implementation authority: private attachment staging; actor/Verse/target/action binding; server-owned object keys; upload validation; relational finalization with the reliable message receipt; replay safety; expiry/orphan cleanup; committed-object protection; authorized signed-on-read access; pure frontend attachment transport/controller extensions; disposable PostgreSQL and storage failure proof; legacy compatibility; tests; and the R4A2 report

Presentation authority: none. R4B owns composer mounting, progress/failure presentation, responsive behavior, and visual polish.

Production authority: none

Commit/push/deploy instruction: do not commit, push, deploy, apply either migration to production, create a production bucket, change flags/presentation values, or use an authenticated production session.

Required result: complete the attachment lifecycle that R4A1 deliberately refused so one private staged attachment can be uploaded, verified, fingerprinted, atomically bound to exactly one reliable message, replayed without duplication, accessed only through current message-read authority, and cleaned safely when abandoned—without persisting a public/signed URL, using the legacy public/local fallback, or letting cleanup delete a committed object

0. Director's instruction

R4A1 made the correct safety decision: it completed reliable text sending and refused Attach because the legacy uploader is not a lifecycle. This tranche builds that lifecycle before Opus activates the composer.

R4A2 is not a second sender. It extends the one R4A1 reliable protocol.

Preserve these R4A1 invariants:

one deliberate send action → one stable UUID;

same action and same fingerprint → created or durable replay of one canonical message;

same action and changed semantic payload → terminal conflict;

server authority before every durable or storage side effect;

message + receipt are relationally atomic;

the selected-stage message source remains canonical;

frontend state remains bounded and memory-only;

legacy /verses/chat/send remains untouched;

Switchboard composer remains unmounted until R4B.

Build attachments as an extension of the frozen action payload. Do not accept a file URL from the client. Do not reuse the reliable lane's legacy permanent local/public fallback. Do not make a storage upload itself mean that a message was sent.

The intended lifecycle is:

an authorized actor initializes/stages one attachment for one exact Verse/room/channel/action;

the backend stores it under a server-generated opaque key in sanctioned private storage;

the backend verifies actual bytes/type/hash and marks the stage ready;

reliable Send fingerprints the immutable verified stage;

PostgreSQL atomically creates/replays the message receipt and binds the stage to the canonical message;

replay never reuploads or rebinds;

current read authority returns safe attachment metadata and an authorized short-lived access capability only when requested;

a bounded worker removes expired uncommitted objects but can never delete a committed one.

If repository truth requires a bounded variation, preserve the properties above and document it. Do not substitute a broad public bucket or untracked URL to get a GREEN result.

Stop after the R4A2 report. Do not begin R4B.

0.1 Fresh-window project context

This assignment will run in a fresh executor window. The following context is binding orientation, not optional background.

Rora and the Variant Layer

Rora's Self-Verses are intended to feel like complete personal domains: as if a platform company built an entire application for one individual, while a distant Rora identity still survives across traversal. A Verse is not a standalone monolith. It composes shared Rora systems—identity/subaccounts, Config Provider, Command Panel, Resources, presence, profiles, moderation, navigation, storage, and later roles/capabilities—through a recipe-specific presentation and relationship contract.

The Variant Layer exists so one recipe can produce deeply distinct Verses without splitting authority across scattered frontend state. Phase 3 established the canonical configuration/provider/write/rollback/invalidation/ID-first/fallback infrastructure. Recipe runtime code must consume those sanctioned sources rather than recreate configuration authority.

Why Channel Hub is being rebuilt

Channel Hub was Rora's first recipe and its original implementation became visually Discord-like, structurally scattered, and burdened with duplicate owner/design/Command controls. Phase 4A is rebuilding it to the quality of later recipes before its final recipe constitution is written and frozen.

The accepted canonical direction is Switchboard:

lively, multitasking, capable, and deliberately complex;

a communications domain organized into rooms/channels without looking like Discord;

domain-first, anchored in the Verse owner's identity;

a living wall of activity feeding one focused conversation stage;

contextual People/Material/Reference surfaces rather than permanent rails;

one universal Rora Command Panel, never a Channel-Hub-specific duplicate;

dark-neutral, restrained ember, energetic without begging for attention;

responsive recomposition rather than squeezed desktop columns.

The current default relationship intent is community-oriented owner + audience: members can participate in open channels, while Verse identity/administration remains owner-authoritative. Later phases may introduce owner-with-members, roles, delegated Command access, and mutable relationship contracts. R4A2 must not invent those capabilities.

Completed Phase 4A sequence

Security closure: cross-Verse chat/resource/profile boundaries and direct-table exposure were fixed and deployed before the redesign work.

R0: mapped the real architecture, system owners, security continuity, and reversible rollout seam.

R1A: locked public presentation selection, semantic navigation/resume, frontend/backend adapter schemas, control truth, and send/retry reservations.

R1B: created deterministic fixture catalogs and visual/responsive/accessibility/control-truth acceptance rules.

R2: implemented one actor-authorized aggregate wall endpoint with fixed query count, strict cursors, current presence, unread/latest summaries, and no per-card requests.

R3A: built and owner-approved the isolated Switchboard component system and responsive visual baseline.

R3B: mounted Switchboard behind exactly one sanitized presentationKey branch, integrated the R2 wall and existing selected-stage read/poll/presence owner, added deep-link/resume/history behavior, and preserved complete legacy fallback. The composer remained honestly disabled.

R4A1: implemented the dormant reliable text protocol: one UUID/frozen action, server-authoritative target binding, durable receipt ledger, atomic message+receipt wrapper, created/replayed receipts, same-key conflict detection, lost-response/concurrency proof, bounded memory-only controller, and canonical stage reconciliation. Its overall verdict stayed YELLOW solely because Attach remained unavailable.

Current R4A1 architecture

R4A1 added a JSON reliable route at:

POST /verses/:id/channel-hub/messages/send

It deliberately did not alter the legacy multipart route:

POST /verses/chat/send

The reliable path delegates to one authoritative service and the unapplied R4A1 PostgreSQL wrapper. The client controller is dormant and excluded from the production bundle. SwitchboardRuntime still supplies unavailable Send/Retry/Attach controls. The existing ChannelStageBlock -> ChatBlock read/poll/presence path remains the canonical committed-message source. R4A2 must extend this design, not create another route family, sender, optimistic history, or poller.

Why R4A2 exists

The legacy uploader stores a permanent public-ish/local-fallback URL and has no actor/action-bound stage record, private finalization fence, expiry worker, compensation, or committed-object protection. Reusing it in the reliable lane would make retries capable of re-uploading and would make attachment ownership unverifiable.

R4A2 therefore builds the missing private lifecycle. It is the remaining reliability work required to promote the combined R4A backend/controller foundation to GREEN.

What happens after R4A2

R4B (Opus 4.8): mounts the already-decided controller into the accepted composer and polishes text, stage, progress, Send, Retry, attachment, failure, offline, keyboard, focus, phone, and reconciliation presentation. Opus may not change R4A transaction/identity/storage semantics.

R5: live People, Material, Reference, owner setup, profile/Resource intents, and remaining Command integration.

R6: final responsive refinement and full accessibility/runtime certification.

R7: secondary dock only if still justified.

Hands-on polish and final recon: owner testing, feature corrections, another microscopic recipe recon, then synthesis and freezing of the Channel Hub recipe/relationship constitution.

No production migration or deployment is needed to execute R4A2 or R4B. Production rollout is a later bounded gate and may batch the completed migrations/code to reduce deployment churn.

1. Locked product decisions for this tranche

These defaults are authorized so the executor does not stop for avoidable product questions. Prefer an existing stricter governed setting when one is already established.

Storage: use Rora's existing sanctioned Supabase Storage provider in a private bucket. The bucket name is environment-configured. Reliable Attach fails closed when the private provider/bucket is unavailable.

No fallback: the reliable lane must never fall back to a public bucket, permanent public URL, local public uploads directory, data URL, or client-selected path.

Count: one attachment per reliable message for this canonical tranche, matching the locked R1 request maximum. Design the relational shape so a future bounded multi-file expansion does not require replacing message identity.

Limits: reuse the current stricter server-owned Channel Hub allowlist and byte limits when sound. If current rules are not explicit enough, introduce a narrow allowlist grounded in formats already accepted by Channel Hub and cap one object at 10 MiB for this tranche. Never widen types merely because a browser reports a MIME string.

Verification: compute a server-side cryptographic content hash and verify bytes/type after upload. Client filename/MIME is display/request metadata, never final storage truth.

Finalization: keep the object at its opaque private stage key; “promotion” is the atomic relational transition from verified stage to committed message binding. Do not copy to a public/permanent path.

Expiry: uncommitted stages expire after 24 hours unless an existing stricter governed value already exists. Expiry is server time.

Cleanup: bounded batches of at most 100 claimed with database locking/lease semantics. Recheck committed state immediately before object deletion.

Signed read: use the current authorized message-read boundary and a short-lived signed capability. Default lifetime is 5 minutes if no existing stricter duration exists. Signed URLs are never stored in PostgreSQL, logs, fixtures, receipts, or durable frontend state.

Message deletion: R4A2 does not implement edit/delete/purge. Committed attachments are protected from orphan cleanup. Future deletion must be a separate reviewed lifecycle.

Scanning: preserve existing malware/moderation scanning when one exists. Do not invent a false scanner. If none exists, restrict allowlisted types/bytes, record scanning as a later hardening item, and do not claim malware certification.

Rollout: text and Attach remain dormant until R4B and later production authorization.

2. Mandatory reading order

Read every item fully before editing. Locate reports by doc key when filenames differ.

AGENTS.md

This R4A2 brief

The complete R4A1 report

The R4A1 brief and every R4A1 source/test/migration

R3B report and runtime/stage integration

R1A sendRetryContract.js, adapter schemas, and tests

R1B send/attachment/offline/reconnect/failure fixtures

R3A composer/stage/control/status components and accepted design specification

Phase 4A security-authority reports and current shared Chat authority resolver

Current legacy attachment pipeline in full:

multipart middleware and limits;

ChatBlock file selection;

backend upload helper/provider/fallback;

storage bucket/configuration;

message media_url/media_type behavior;

message serialization/read behavior;

cleanup or absence thereof;

private Resource storage patterns that may be reusable.

Existing Resource private-storage, signed-access, lifecycle, authorization, and cleanup implementation/tests.

Current background-worker framework, observability, health, scheduling, retry, and shutdown behavior.

Current database schema/migrations for messages, Resources, storage metadata, R4A1 receipts, service wrappers, grants, and RLS.

Current Supabase Storage client conventions and test seams. Do not contact production.

Disposable PostgreSQL harness and any disposable/fake object-store harness.

Conflict order: this brief/direct owner decision → governing blueprint/decisions → locked R0–R4A1 contracts → current verified source/schema/storage truth → accepted reports/master packet → historical prose.

3. Mandatory pre-edit recon

Record exact files/functions and carry the final map into the report:

Which existing backend storage adapter can create/delete private objects without exposing service credentials?

Which private Resource implementation already generates signed access, and can its principles/helpers be reused without coupling Chat to Resource authority?

What current multipart parser runs before route authority, and can it enforce the locked size/count in memory/stream without durable side effects?

Does the repository support streaming upload, or is bounded in-memory upload the current sanctioned pattern?

What actual MIME/content verification exists versus trusting headers/extensions?

What private bucket configuration already exists, and how does the app fail when missing?

What worker scheduler is safe for bounded cleanup, and how is it disabled/tested?

What exact R4A1 service/controller/model/RPC signatures must evolve?

How can R4A1 replay fingerprint include immutable stage identity without trusting client metadata?

What schema best preserves one attachment now and future bounded multiplicity?

What current message read response can safely expose an attachment descriptor without a signed URL?

What existing route/middleware can authorize attachment access through the same Verse/room/channel/message hierarchy?

What database locks/constraints prevent cleanup/finalization races?

How will upload failure, verifier failure, database failure, storage delete failure, client abort, stage expiry, and replay each resolve?

Do not edit until the storage and relational boundaries are explicit.

4. Dirty-worktree and migration continuity

Record branch, HEAD, concise log, and git status --short.

Classify all user, R3, R4A1, and untracked report paths.

Preserve the R4A1 migration byte-for-byte and verify its recorded SHA-256 before work.

Add a new R4A2 migration after R4A1 rather than rewriting R4A1 evidence.

The combined clean/upgrade chain is R4A1 → R4A2.

Do not stage, commit, push, reset, clean, stash-all, rebase, amend, or discard.

Keep an exact R4A2 path ledger and scoped whitespace/diff proof.

5. Required relational model

Use current naming conventions, but the final model must provide equivalent guarantees.

5.1 Attachment stage

Backend-only stage state must include:

stage UUID;

actor user ID;

Verse, room, and channel IDs;

reliable action UUID;

ordinal (zero for the one-file tranche);

server-generated opaque object key;

private bucket/provider identity without credentials;

bounded original display name or sanitized display metadata where justified;

server-verified media class/MIME;

byte size;

cryptographic content hash;

lifecycle status;

expiry, created, updated timestamps;

committed canonical message UUID when finalized;

cleanup lease/attempt/error-category metadata that contains no private content.

5.2 Message binding

Use either a dedicated message-attachment binding table or a stage→message unique relationship that supports:

exactly one attachment for current protocol;

unique committed stage;

stable attachment ID distinct from signed URL;

canonical message UUID;

ordered ordinal;

safe immutable display metadata;

current read join/index;

future bounded multiplicity without changing message identity.

Do not put a signed URL in verse_chat_messages.media_url for the reliable lane. Legacy fields remain untouched for legacy messages.

5.3 Constraints

At minimum:

actor/Verse/action/ordinal uniqueness;

object-key uniqueness;

committed message/stage uniqueness;

status check;

positive IDs/bytes;

expiry and committed-state consistency;

foreign keys appropriate to actual schema;

indexes for action lookup, expiry cleanup, message read, and committed protection.

Tables are backend-owned with forced RLS, zero client policies, no PUBLIC/anon/authenticated grants, and only exact service access through reviewed wrappers/service operations.

6. Attachment state machine

Define and prove an explicit state machine. Names may follow repository conventions, but ambiguity is forbidden.

Minimum semantic states:

initiated: authoritative stage row/object key allocated, no verified object yet;

uploaded: object write completed but verification/final state not yet trusted;

verified: actual bytes/type/hash accepted and available to reliable Send;

committing only if needed for external coordination; do not leave this state indefinitely;

committed: atomically bound to one canonical message;

expired/cleanup_pending: uncommitted stage eligible for object deletion;

cleaned: object deletion confirmed or object proven absent;

failed: terminal validation/upload failure with cleanup disposition.

Allowed transitions must be server-owned and guarded. A client cannot set lifecycle status.

Replay of a committed action observes committed and returns the original receipt/attachment truth without transition or storage work.

7. Stage/upload route

Implement one authenticated, rate-limited, CSRF-protected stage route using current conventions.

Required request semantics:

route Verse ID;

exact room/channel;

stable R4 action UUID generated by the controller before stage creation;

one file;

no actor/sender/role/permission/storage path/bucket/public URL field from client.

Required ordered flow:

authenticate, CSRF, rate limit, enforce count/byte parser limits;

strict coordinate/action parsing;

shared Channel Hub write authority, membership/sender/policy/private/reply-independent target proof;

server-side allowlist and byte inspection;

allocate/replay the exact actor+Verse+action+ordinal stage under a database lock/unique boundary;

server-generate opaque object key;

upload to configured private storage;

verify actual stored bytes/type/hash using the best sanctioned provider capability;

mark stage verified with immutable metadata;

return a bounded stage receipt.

Stage receipt

Return only:

protocol version;

stage UUID;

action UUID;

target coordinates;

ordinal;

safe display name/media class/byte size;

verified status;

expiry timestamp;

replay truth when an identical stage-init/upload action is safely replayable.

Return no bucket, object key, signed/public URL, actor/sender identity, raw provider response, or authority object.

If upload fails after stage allocation, record safe failure/cleanup state and attempt bounded compensation. Do not falsely return verified.

8. Reliable-send integration

Evolve the R4A1 reliable service and RPC through the additive R4A2 migration.

8.1 Request/fingerprint

The reliable request may carry at most one stage UUID in the locked attachment array/shape.

The server loads the stage; client-supplied name/MIME/size cannot override verified truth.

Fingerprint includes ordered stage UUID, immutable verified hash, media class, size, and ordinal in addition to all R4A1 semantic fields.

Stage must match exact actor, Verse, room, channel, action UUID, ordinal, verified status, and unexpired server time.

8.2 Atomic commit

The SQL transaction must:

repeat the full R4A1 relational authority fence;

lock actor+Verse+action idempotency scope;

lock referenced stage;

validate exact stage ownership/target/action/status/expiry;

check existing receipt fingerprint;

on replay, return original message/attachment truth with zero storage or relational mutation;

on create, insert canonical message and receipt;

bind attachment to message and mark stage committed in the same transaction;

ensure any failure rolls all relational writes back.

The private object already exists at a server-owned key. No external storage operation belongs inside replay or relational commit.

8.3 Message representation

Reliable attachment messages must not use a durable signed/public URL. The canonical read model joins safe attachment metadata by message ID. Existing legacy media_url/media_type remains for legacy rows only.

9. Authorized attachment read/access

9.1 Message-list descriptor

Extend the existing selected-stage message serialization with a bounded attachment descriptor only after current message/channel authority succeeds:

stable attachment ID;

safe bounded display name;

media class/MIME from verified server truth;

byte size;

optional safe dimensions/duration only if server-verified and already governed;

access endpoint/capability indicator, not a signed URL.

R3B's current stage adapter omits attachments; R4B will intentionally map the new descriptor after R4A2 handoff.

9.2 Access route

Implement an authenticated access route or existing sanctioned equivalent that:

binds path Verse + message + attachment;

resolves current read authority through message→channel→room→Verse and membership/private/policy;

proves committed attachment binding;

asks the private storage provider for a short-lived signed capability or streams the object;

returns/redirects with private/no-store semantics;

logs no URL/object key/content/identity.

Foreign, removed, uncommitted, expired, mismatched, or unauthorized attachments return content-minimizing denial. A signed capability must not outlive the configured short duration.

Do not place signed URLs in wall summaries, durable fixtures, local/session storage, or canonical message rows.

10. Cleanup worker and committed-object protection

Reuse the existing background-worker framework rather than creating an unmanaged interval.

Required behavior:

disabled/configurable by the established environment/worker pattern;

bounded batch ≤100;

claims only expired uncommitted stages with database lease/locking (SKIP LOCKED or equivalent);

immediately before deletion, rechecks under lock that no committed message/binding exists;

deletes only the exact server-owned private object key;

marks cleaned only after provider confirms deletion or object absence;

storage failure remains retryable cleanup state with bounded backoff;

never deletes a committed object, even if an earlier snapshot said expired;

aggregate-safe observability only;

clean shutdown/no overlapping worker runs;

no user content, filenames, IDs, paths, or provider errors on public health/logs.

No production worker flag is changed in this phase.

11. Frontend controller extension

Extend, do not fork, the R4A1 controller.

11.1 Action identity and stage

Generate the send action UUID once before stage initialization so stage and Send share one identity.

File selection creates/reuses exactly one stage operation for that action/scope.

Retry of a failed/ambiguous stage or Send reuses the same action and frozen file/stage identity where safe.

Editing/removing/replacing the file before Send explicitly abandons the old uncommitted stage and creates a new action identity according to the controller contract; never mutate the fingerprint under an existing action.

11.2 Memory and file handling

Keep browser File objects only in bounded current-scope memory until staging completes or is abandoned.

Never persist file bytes/name/stage receipt/action in local/session storage or module-global queues.

After verified staging, retain only the bounded stage receipt needed for Send; release raw file memory where possible.

Account/Verse/target change cannot move a file/stage into another scope.

Client cancellation does not claim the private object was deleted; expiry/cleanup remains server truth.

11.3 View-model states for R4B

Expose validated safe states:

no attachment;

selected/local validation;

staging/uploading;

verifying;

verified/ready;

stage retryable failure;

terminal type/size/policy rejection;

abandoned/cleanup pending;

sending/finalizing;

committed/replayed;

access descriptor after canonical reconciliation.

Expose progress only when the actual transport/provider supplies truthful bounded progress. Never fabricate percentages.

11.4 Integration boundary

R4A2 remains dormant. Do not mount the controller or enable Attach in SwitchboardRuntime. R4B receives the combined text+attachment controller and will activate it once.

12. Migration requirements

Create a new R4A2 migration after the unchanged R4A1 migration.

It must be:

additive/forward-only;

transaction-wrapped;

bounded by lock/statement timeouts;

clean-install/upgrade/reapply safe;

explicit about obsolete R4A1 function signatures if the wrapper evolves;

service-role-only for required wrappers;

forced-RLS/no-client-policy for backend tables;

exact-grant and search-path sealed;

zero-DML against existing production rows unless a verifying no-op is unavoidable;

checksum-recorded.

The full future production apply order must be recorded:

R4A1 reliable-send migration;

R4A2 attachment-lifecycle migration.

Do not fold R4A2 into or edit the recorded R4A1 SQL.

13. Required disposable PostgreSQL proof

Run the combined R4A1→R4A2 chain on clean and production-shaped upgrade fixtures. Prove:

clean install;

upgrade zero-change for existing rows;

reapply idempotency;

final function/signature inventory and obsolete overload absence;

exact ACL/RLS/default-privilege posture;

stage allocation uniqueness;

stage same action/same immutable upload replay behavior where supported;

same action/different file fingerprint conflict;

exact actor/Verse/room/channel/action binding;

verified/unexpired stage positive;

initiated/uploaded/unverified/expired/failed/foreign stage denial;

atomic message+receipt+binding+committed-stage create;

reliable replay with no second message/binding/stage transition;

concurrent identical Send;

concurrent cleanup versus commit—committed object wins protection;

failure injection at message, receipt, binding, and stage-update boundaries rolls back relational state;

committed stage cannot bind to another message/action;

cleanup claim excludes committed stage;

message read joins only committed attachment metadata;

no signed URL/object key leaks from SQL/API result;

existing R4A1 text-only send still creates/replays correctly;

legacy messages and R1–R4A1 security/config privileges remain unchanged.

Use real disposable PostgreSQL, not mocked transaction claims.

14. Required disposable storage/failure proof

Use an injected disposable local/fake private-object adapter that models the provider contract without contacting production.

Prove:

server-generated opaque key;

configured-private-provider required;

no local/public fallback;

type/size validation before durable success;

actual bytes/hash verification;

successful stage upload and verified receipt;

provider failure after stage allocation leaves cleanup-safe state;

verifier/hash/type failure rejects and cleans/expires safely;

client abort before/after upload does not claim false deletion/commit;

same stage retry does not create unbounded objects;

Send replay performs zero provider write/delete/sign operation;

access signing occurs only after read authority;

signed capability is short-lived/no-store and not persisted/logged;

expired uncommitted object cleanup;

storage-delete failure remains retryable;

concurrent cleanup/finalization cannot delete committed object;

object-already-absent cleanup is idempotent;

foreign object key/stage cannot be selected or deleted;

worker batch/lease/backoff/shutdown behavior;

aggregate-safe observability.

15. Security/adversarial matrix

At minimum cover:

actor/Verse/room/channel/action swaps;

private-room outsider and write-policy denial;

inactive/archived target;

body action key different from stage action;

client-chosen object key/bucket/URL fields rejected;

malformed/overflow coordinates;

MIME header versus actual bytes mismatch;

extension spoofing;

over-limit bytes/count;

stage replay with changed bytes/metadata;

stage from another actor/Verse/target;

expired/unverified/failed/committed stage reuse;

same stage in two messages;

reliable Send conflict after file replacement;

response loss after stage upload;

response loss after message commit;

account/Verse/channel change during stage/upload/Send;

cleanup race with Send commit;

unauthorized attachment read/access;

stale/removed message access according to current policy;

signed capability leakage/caching;

legacy public/local attachment lane remains isolated from reliable stages.

No denial may reveal filename, object key, URL, hash, profile, message content, or foreign target identity.

16. Test and regression architecture

Required layers:

A. Pure lifecycle/controller contracts

State transitions, action/file freezing, stage retry, scope switches, memory bounds, no persistence, view model, progress truth, Send integration, receipt replay, canonical reconciliation, and abandonment.

B. Backend handler/service/model contracts

Authority ordering, stage/upload/access routes, strict input, no actor from body, no side effect before authority, provider injection, typed errors, reliable-service evolution, and legacy compatibility.

C. Real PostgreSQL proof

Combined chain, concurrency, failure injection, RLS/grants/signatures, zero-change.

D. Disposable storage proof

Every lifecycle and cleanup/access failure boundary from §14.

E. Worker proof

Bounded claims, non-overlap, backoff, committed protection, shutdown, health privacy.

F. Source/bundle nonactivation proof

combined controller remains unmounted;

Switchboard Send/Retry/Attach controls remain unavailable;

reliable storage code/provider secret never enters frontend bundle;

no direct browser Supabase client;

no signed URL/object key in fixtures, logs, storage, or durable frontend state;

no legacy uploader imported into reliable controller;

legacy sender remains reachable.

G. Regression floor

All R4A1 suites plus R1–R3, Channel Hub security/account/moderation/runtime, message/read/presence, Resource/private-storage, Config Provider, worker health, lint, syntax, build, visual source isolation, and PostgreSQL suites.

R3A/R3B visual evidence need not be regenerated because the composer remains inactive, but production build and source gates must prove no visual/runtime activation.

17. Observability and privacy

Use existing content-free conventions.

Allowed:

coarse stage/upload/verify/commit/cleanup/access outcome;

count/byte/duration buckets;

provider-available boolean;

cleanup scanned/succeeded/failed counts;

retry/backoff category;

created/replayed truth.

Forbidden:

filename;

content/hash;

object key/bucket;

signed URL;

stage/action/message/user/Verse/channel IDs;

message body;

profile/permission/config;

raw provider/database errors;

token/service credentials.

Public health may expose only aggregate-safe worker status/count/timestamps consistent with existing worker health.

18. Explicit non-actions

Do not:

apply R4A1 or R4A2 migration to production;

create/change a production bucket;

deploy backend/frontend;

commit/push/change flags/presentation values;

mount or visually activate the composer;

redesign Switchboard;

implement multi-file attachments;

reuse the legacy public/local fallback in the reliable lane;

persist signed URLs;

implement message deletion/purge/quarantine beyond existing behavior;

invent malware scanning certification;

begin R4B/R5/R6/R7.

19. Exit gates

R4A2 may promote R4A overall to GREEN only if:

private provider/fail-closed/no-fallback design is implemented;

one attachment is actor/Verse/target/action bound;

actual bytes/type/hash are server verified;

no client path/bucket/public/signed URL is trusted or persisted;

stage lifecycle and exact transitions are proven;

reliable fingerprint includes immutable verified attachment truth;

message+receipt+binding+stage commit is relationally atomic;

replay performs zero duplicate message/bind/storage work;

cleanup safely handles expired uncommitted objects;

cleanup cannot delete committed objects under race;

authorized read/access uses current Chat read authority and short-lived capability;

controller extension preserves one action/key/frozen payload and exact-scope memory;

no second sender/message store/poller/storage authority is introduced;

R4A1 text-only path and legacy sender remain functional;

combined migrations pass clean/upgrade/reapply/signature/privilege/zero-change/concurrency/failure proof;

disposable storage and worker failure matrices pass;

all relevant regressions/build/source gates pass;

composer remains inactive until R4B;

no production/commit/push/deploy occurred;

R4B receives an exact combined text+attachment handoff.

Verdict rules:

RED: cross-scope object access, trusted client storage identity, public fallback, duplicate/partial committed attachment, cleanup deletes committed object, signed URL persistence/leak, authority after side effect, or legacy/reliable regression.

YELLOW: private lifecycle is safe but a bounded non-P0 capability/proof remains incomplete.

GREEN: every gate above passes.

20. Required report

Write a complete report under docs/reports/self-verse-variant-layer/ with doc key:

variant_layer_phase_04a_r4a2_codex_private_attachment_lifecycle_report

Include at least:

Executive verdict and whether R4A overall becomes GREEN.

Baseline/lineage/dirty-worktree classification.

R4A1 migration checksum verification and unchanged-byte proof.

Sources read and pre-edit storage map.

Product defaults applied and any stricter repository truth.

Threat model.

Final relational schema/state machine.

Stage/upload route and authority order.

Private provider/no-fallback design.

Actual type/size/hash verification.

Stage receipt and typed errors.

Reliable Send fingerprint/RPC evolution.

Atomic create/replay/conflict/failure semantics.

Message attachment read descriptor.

Authorized signed-access route.

Cleanup worker/lease/backoff/committed protection.

Frontend controller extension and memory bounds.

Combined migration ledger/order/checksums.

Final functions/tables/indexes/triggers/privileges/RLS inventory.

Clean/upgrade/reapply/zero-change PostgreSQL results.

PostgreSQL concurrency/failure-injection results.

Disposable storage failure matrix.

Worker proof.

Security/privacy/adversarial matrix.

R4A1/legacy compatibility.

Pure/backend/frontend/source tests.

Full regression/lint/syntax/build results.

Files changed and ownership classification.

Deviations/bounded decisions.

Findings by severity and residual risks.

Exact production prerequisites, without executing them:

private bucket/config;

migration order;

backend-before-frontend compatibility;

worker flag/default;

rollback/forward-fix posture.

Exact R4B handoff:

imports/controller lifecycle;

attachment picker and file validation events;

stage/upload/progress/view-model states;

Send/retry/cancel/abandon semantics;

canonical message reconciliation;

attachment descriptor/access event;

focus/keyboard/phone requirements;

required fixture/browser states;

forbidden duplication;

exact regression floor.

No-commit/no-push/no-deploy/no-production statement.

R4A2 and combined R4A gate recommendation.

21. Production timing—binding clarification

Do not apply either migration before or during R4B development.

R4B can and should use injected transports, deterministic browser fixtures, and disposable/local databases/storage. Production application is a later release gate.

If the owner wants to minimize deployments, R4A1 + R4A2 migrations, backend code, R4B frontend code, and later approved Channel Hub work may be batched into one controlled release after the desired local phase boundary. When live certification is authorized, the minimum order is:

verify exact migration checksums and production preflight;

configure/create the sanctioned private bucket without public fallback;

apply R4A1 then R4A2 migrations;

verify schema/ACL/RLS/functions/zero unintended data change;

deploy compatible backend code;

verify backend health and reliable endpoints while Switchboard remains unselected;

deploy R4B frontend code;

select Switchboard only on an isolated private certification Verse;

certify create/replay/lost response/attachment/access/cleanup and legacy fallback;

broaden rollout only after success.

Migration without compatible backend leaves dormant schema. Backend without migration makes the reliable endpoint unavailable. Frontend without both must keep controls unavailable. Do not partially enable the feature.

22. Final instruction

Complete the private attachment lifecycle as an extension of R4A1. Preserve the recorded text-send migration, reliable action identity, canonical message source, authority fences, legacy lane, and dormant composer.

Make storage private, identity-bound, verified, replay-safe, short-lived on read, and safely cleanable. Prove the cleanup-versus-commit race. Do not use public/local fallback or persist a signed URL.

Then stop with the R4A2 report. Do not commit, push, deploy, mutate production, or begin R4B.