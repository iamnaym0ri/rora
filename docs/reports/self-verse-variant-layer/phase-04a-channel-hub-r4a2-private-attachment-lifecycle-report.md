# Variant Layer Phase 4A-R4A2 — Private Attachment Lifecycle Report

**doc_key:** `variant_layer_phase_04a_r4a2_codex_private_attachment_lifecycle_report`

> **R4B bounded correction (2026-07-22):** the doc key above was corrected to append the canonical `_report` suffix per the R4B brief §4.1. No R4A2 implementation, evidence, or verdict is altered by this metadata fix.

**Status:** GREEN for the bounded local implementation and disposable proof; production migration, bucket provisioning, worker enablement, deployment, and R4B presentation activation are intentionally not performed

**Prepared:** 2026-07-22 PDT

**Binding brief:** `docs/parkingLot.md`

**Baseline branch / HEAD:** `main` / `29a940c695ee466640317282e194dcf522d47e15`

## 1. Executive verdict

R4A2 closes the attachment gap identified by R4A. Channel Hub now has a complete private attachment substrate with:

- one file per deliberate reliable-send action;
- a 10 MiB ceiling;
- a narrow, byte-verified type set;
- SHA-256 and stored-byte verification after upload;
- server-generated opaque object keys in a required private Supabase bucket;
- no public URL, public bucket, legacy uploader, or permanent local-file fallback;
- actor, Verse, room, channel, sender subaccount, action UUID, and ordinal binding;
- a durable 24-hour stage state machine;
- one PostgreSQL transaction for message, reliable receipt, immutable attachment binding, and stage commit;
- replay with no second message, binding, object upload, or lifecycle mutation;
- moderation-safe message metadata with no URL, object key, bucket, or hash;
- short-lived signed access only after the existing exact message-read authority and moderation gate;
- a leased, bounded, disabled-by-default cleanup worker that rechecks relational commit truth immediately before deletion;
- a memory-only, target-scoped frontend staging controller that reuses the same action identity for stage, send, and retry; and
- continued Switchboard dormancy: Send, Retry, and Attach remain honestly unavailable until R4B mounts the controller.

The R4A predecessor SQL file remains byte-frozen at SHA-256:

`aff50426418e75736e80f1e5170c0960056b098a081f44f3225ce32fad0f4e76`

> **R4B bounded correction (2026-07-22):** the R4A2 migration's own checksum was omitted here. Recorded now per the R4B brief §4.2 —
> `backend-logic/scripts/sql/2026-07-22_variant_layer_phase4a_r4a2_private_attachment_lifecycle.sql`
> SHA-256: `58088531936f13807e47cddde2c5e435858b05585c2ce23123d213cb9c34ed9c` (verified `sha256sum`, 2026-07-22). This is a release-ledger record only; the migration is not applied or modified.

No production database or object storage was accessed. No migration was applied outside disposable local PostgreSQL. No private bucket was created, no worker flag was enabled, no deploy occurred, no composer control was activated, and no commit or push occurred.

## 2. Scope and conflict resolution

The implementation followed `docs/parkingLot.md` as the direct R4A2 source of truth, then the supplied repository `AGENTS.md`, the accepted R4A/R3/security reports, and verified source behavior.

The repository's general preference to apply small/medium Supabase changes directly did not control here. R4A2 is security- and lifecycle-critical, the binding brief explicitly prohibited production access, and durable migration lineage was required. The result is a new additive repository migration after R4A, proved only against disposable PostgreSQL.

The following remained out of scope:

- production SQL or storage changes;
- creating or changing a Supabase bucket;
- R4B composer mounting;
- attachment presentation in the Switchboard message list;
- multiple files;
- permanent attachment deletion or user-triggered remote removal;
- changing the legacy `/verses/chat/send` behavior;
- changing Resource Core authority;
- claiming malware scanning exists; and
- deploying, committing, pushing, or enabling flags.

## 3. Worktree and predecessor preservation

The worktree was already materially dirty with accepted/uncommitted R1–R4A predecessor implementation, reports, harnesses, and unrelated owner changes. Those changes were preserved.

R4A2 intentionally extended these predecessor-owned seams only where required:

- `backend-logic/verseArch/verseController.js` for the additive routes;
- `backend-logic/verseArch/verseService.js` for safe post-moderation attachment descriptors;
- `backend-logic/middlewares/multer.js` for a dedicated bounded parser;
- `backend-logic/verseArch/channelHub/send/` for the attachment-stage extension of the existing action transaction;
- the locked backend/frontend send contract implementations without changing their request vocabulary;
- the existing memory-only reliable-send controller; and
- `SwitchboardRuntime.jsx` only to replace the obsolete “pending storage decision” explanation with accurate prepared-but-unmounted R4B wording.

The following were not changed by R4A2:

- the frozen R4A migration;
- the legacy multipart route or its service implementation;
- the accepted R3A composer component behavior;
- the R3B stage adapter's intentional omission of attachments;
- existing Channel Hub chat authority primitives;
- Resource Core access policy; and
- production configuration.

## 4. Threat model and enforced invariants

R4A2 assumes the client can alter every supplied filename, MIME hint, target coordinate, UUID, request order, retry, and timing signal. It also assumes object-store responses can be lost, Node processes can restart, two workers can race, membership/policy can change, cleanup can overlap a send, and an HTTP abort does not prove remote rollback.

Enforced invariants:

1. Actor identity comes only from authenticated server context.
2. Exact Verse/room/channel/sender authority is checked before durable storage upload and repeated inside PostgreSQL before lifecycle/send mutation.
3. One attachment belongs to one actor+Verse+action+ordinal scope.
4. Object keys are server-generated and opaque.
5. The browser's filename/MIME fields in the locked send contract are hints only; committed metadata comes from the verified stage.
6. Parsed bytes and stored bytes must independently match the allowed signature/type/extension and SHA-256 truth.
7. A reliable-send replay performs no object-store call and no relational mutation.
8. Message, receipt, attachment binding, and stage commit are one transaction.
9. A stage claimed for cleanup is no longer sendable.
10. A successfully committed stage is never cleanup-eligible.
11. Cleanup rechecks for a committed message/binding under a row lock immediately before external deletion.
12. Message reads expose metadata only after existing read authority and moderation; signed URLs are minted through a separate access request.
13. No private object gets a public or permanent local fallback.
14. Raw `File` objects remain bounded, scoped, memory-only, and are released after verification, terminal rejection, scope departure, removal, or disposal.
15. R4A2 does not activate the live Switchboard composer.

## 5. State machine

The durable stage states are:

| State | Meaning | Sendable | Cleanup eligible |
|---|---|---:|---:|
| `initiated` | immutable actor/action/target/object identity allocated | no | after expiry |
| `uploaded` | provider object was re-read after upload | no | after expiry |
| `verified` | stored bytes match server inspection/hash truth | yes, until expiry | after expiry |
| `committed` | message receipt and immutable binding committed | replay only | never |
| `cleanup_pending` | leased by cleanup; commit fence is active | no | current lease owner only |
| `cleaned` | external delete completed/idempotently accepted | no | no |
| `failed` | terminal verification failure; expiry advanced | no | yes |

Nonterminal provider failures retain the current pre-commit state and original object key so a retry with the same action and bytes can resolve an ambiguous upload without allocating another object.

## 6. Database implementation

New migration:

`backend-logic/scripts/sql/2026-07-22_variant_layer_phase4a_r4a2_private_attachment_lifecycle.sql`

### 6.1 Private stage ledger

`channel_hub_attachment_stages` stores backend-only lifecycle truth:

- actor, Verse, room, channel, sender subaccount;
- action UUID and ordinal zero;
- provider, private bucket, opaque key;
- sanitized display name;
- media class and verified MIME;
- size and SHA-256;
- state, 24-hour expiry, committed message;
- bounded failure category; and
- cleanup lease, attempts, and next-attempt timing.

Its uniqueness boundary is `(actor_user_id, verse_id, action_id, ordinal)`. The object key is independently unique. Status and committed message truth are constrained so only `committed` can carry a committed message ID.

### 6.2 Immutable message binding

`channel_hub_message_attachments` stores an immutable committed snapshot linked to the canonical message and stage. It reserves ordinal zero but has `(message_id, ordinal)` uniqueness suitable for a future multiplicity decision. It stores no URL, bucket, or object key.

### 6.3 Reliable receipt extension

`channel_hub_send_receipts` gains a nullable, unique `attachment_stage_id`. Text receipts remain null and preserve their existing wire response.

The obsolete nine-argument `apply_channel_hub_message_send` overload is explicitly dropped. The replacement adds `p_attachment_stage_id uuid DEFAULT NULL`, allowing existing text-only callers to omit it while avoiding ambiguous overloads.

### 6.4 Atomic send

For a new attachment send, the replacement wrapper:

1. validates the request/fingerprint/body-or-attachment shape;
2. repeats exact current relational write authority;
3. validates the reply target;
4. serializes actor+Verse+action with the R4A advisory transaction lock;
5. returns the durable original receipt for an exact replay;
6. row-locks the exact unexpired `verified` stage;
7. inserts `verse_chat_messages` with no `media_url` or `media_type`;
8. inserts the durable send receipt;
9. inserts the immutable attachment binding; and
10. changes the stage to `committed` with the canonical message ID.

Any exception, including an injected binding failure, rolls back the message, receipt, binding, and stage transition together.

### 6.5 SQL authority and grants

The migration creates an internal relational write-authority helper with no API-role grant. All externally callable lifecycle functions are `SECURITY DEFINER`, have pinned search paths, revoke `PUBLIC`, `anon`, and `authenticated`, and grant execute only to `service_role`. Both lifecycle tables enable and force RLS, and `service_role` has no direct table privilege.

The service-only functions cover allocation, uploaded/verified/failure transitions, atomic send, safe descriptor listing, internal access-target loading, cleanup claim, cleanup recheck, cleanup completion, and cleanup retry.

## 7. Upload and stored-byte verification

The dedicated multer configuration accepts one `attachment` part, at most five scalar fields, and at most 10 MiB. It uses memory storage only as a bounded parser; it is not a persistence fallback.

Allowed types are intentionally narrow:

- JPEG;
- PNG;
- WebP;
- GIF;
- PDF; and
- UTF-8 plain text without NUL or disallowed control characters.

The server checks:

- sanitized basename and compatible extension;
- normalized claimed MIME in the allowlist;
- signature/magic bytes, or strict safe UTF-8 for text;
- exact size; and
- SHA-256.

After authority and stage allocation, the service uploads to the configured private bucket at:

`channel-hub/stages/<server-stage-uuid>/<128-bit-random-hex>`

It then downloads that exact object and repeats inspection. Only the re-read bytes can move the stage to `verified`.

If the upload response is lost, the service reads the same server-generated key. A matching object completes verification; a missing/unavailable object records a retryable category without allocating a second key. A byte mismatch records a terminal failure, advances expiry, and attempts immediate best-effort removal; the cleanup worker remains the idempotent backstop.

## 8. Private storage posture

`SUPABASE_CHANNEL_HUB_PRIVATE_BUCKET` is required. Missing configuration fails closed with `PRIVATE_STORAGE_NOT_CONFIGURED`.

The storage adapter:

- uses the backend service-role Supabase client;
- validates the opaque key grammar on upload/download/sign/delete;
- uploads with `upsert: false`;
- never calls `getPublicUrl`;
- never uses the Resource public bucket;
- never uses the legacy `mediaUpload` helper;
- never writes `/uploads/...` local files; and
- never exposes bucket/key values to client receipts or message reads.

The signed-access TTL defaults to 120 seconds and is clamped to 30–300 seconds. This is stricter than the brief's five-minute default ceiling. The access response is `private, no-store`.

## 9. Read, moderation, and signed access

The existing explicit room/channel chat read still owns actor and exact target authority. After the existing moderation filter returns, R4A2 requests attachment bindings only for messages whose moderation visibility is `full`, `full_audit`, or `own_content` and that are not removed shells.

The message descriptor contains only:

- attachment ID;
- display name;
- media class;
- MIME;
- size; and
- `{ access: { available: true } }`.

It contains no signed URL, bucket, object key, SHA-256, actor binding, cleanup state, or permission projection.

Signed access uses:

`GET /verses/:id/channel-hub/messages/:messageId/attachments/:attachmentId/access`

The service loads the exact committed message/binding internally, requires the path Verse to match, reruns the shared Channel Hub read authority for its exact room/channel, reruns moderation for that message, and only then asks storage to mint a short-lived URL. Removed, quarantined/pending-review, inaccessible, foreign, uncommitted, missing, or mismatched attachment targets never reach signing.

## 10. Cleanup and race safety

The worker is integrated with the existing in-process worker framework but controlled by its own `CHANNEL_HUB_ATTACHMENT_CLEANUP_ENABLED` environment flag. Missing/false means no cleanup query or storage operation.

Each enabled tick:

1. claims at most 100 expired, uncommitted stages;
2. uses `FOR UPDATE SKIP LOCKED` so concurrent workers do not duplicate claims;
3. assigns a bounded lease token/expiry and moves the row to `cleanup_pending`;
4. immediately before each external delete, calls a second SQL wrapper that row-locks and rechecks no committed message and no binding;
5. deletes only when that recheck returns true;
6. marks `cleaned` after success; or
7. releases the lease with bounded backoff and a content-free category after failure.

The `cleanup_pending` status is itself a commit fence: atomic send accepts only `verified`. If send locks and commits first, cleanup cannot claim it. If cleanup claims first, send cannot commit it. Therefore a successful message commit always prevents deletion.

Worker logs and observability contain aggregate counts/categories only. No stage ID, action ID, object key, URL, filename, message content, or hash is logged. The worker prevents overlapping ticks, its timers are unreferenced, and the stop path clears timers and drains an active cleanup tick.

## 11. Frontend controller

The existing dormant reliable-send controller now owns a separate attachment sub-state machine:

- selected/validating;
- staging/uploading;
- verifying;
- ready;
- retryable failure;
- terminal rejection;
- abandoned/cleanup pending;
- finalizing;
- committed; and
- replayed.

The controller generates the action UUID at selection, not at message dispatch. The same UUID is sent to stage allocation, atomic send, stage retry, and message retry. The frozen R1 request attachment shape remains:

`{ clientAttachmentId, name, mediaType }`

`clientAttachmentId` is the server stage UUID. Name/MIME are safe display hints; the backend ignores them for committed truth.

The controller:

- accepts one file only;
- performs a client-side 10 MiB/type convenience check;
- reports upload progress only from real transport progress events;
- keeps the raw `File` only until verification, retryable failure resolution, removal, scope departure, or terminal rejection;
- retains no file or receipt in local/session storage;
- binds state to account+Verse+room+channel;
- clears inaccessible state on account/Verse changes;
- aborts stale in-flight work by generation and `AbortController`;
- allows safe replacement/removal before message dispatch;
- locks replacement/removal while the current send action is active;
- supports attachment-only messages;
- freezes one send request and reuses it for ambiguous retries; and
- still waits for the canonical selected-stage message UUID before considering the send settled.

## 12. Presentation boundary

R4A2 adds no attachment presentation to the accepted Switchboard UI.

- `SwitchboardRuntime` still does not import or instantiate the reliable-send controller.
- Live Send, Retry, and Attach controls remain `honestly_unavailable`.
- `SwitchboardComposerFrame` still disables Attach unless a future real control is supplied.
- `stageAdapter.js` still intentionally omits live attachment details/URLs.
- The reliable-send frontend entrypoint remains excluded from the live runtime barrel and production bundle.

R4B owns activation and sanctioned presentation.

## 13. Routes and trust order

New routes:

- `POST /verses/:id/channel-hub/attachments/stage`
- `GET /verses/:id/channel-hub/messages/:messageId/attachments/:attachmentId/access`

Both are declared `auth_only`, use existing auth/rate-limit/runtime-context patterns, and remain under global CSRF behavior where applicable.

Stage order:

`auth -> rate limit -> bounded memory parser -> strict multipart field validation -> runtime context -> server inspection -> shared write authority -> active recipe identity -> stage allocation -> private upload -> stored-byte verification -> verified receipt`

Access order:

`auth -> rate limit -> runtime context -> exact committed binding lookup -> shared read authority -> moderation visibility -> signed URL -> no-store response`

The legacy `/verses/chat/send` route remains reachable and unchanged.

## 14. Verification evidence

### 14.1 Disposable PostgreSQL

`channelHubPrivateAttachmentPgProof.mjs` passed **32/32** checks against PostgreSQL 18:

- clean install;
- upgrade install;
- idempotent R4A2 reapply;
- predecessor-row preservation;
- obsolete overload removal;
- exact stage binding and 24-hour expiry;
- stage replay and conflict;
- cross-actor/Verse/sender authority denial;
- uploaded/verified transitions;
- stored-hash mismatch refusal;
- attachment-only atomic send;
- receipt/binding/stage commit;
- no media URL on the message;
- exact replay;
- idempotency conflict;
- injected binding failure rollback;
- stage restoration after rollback;
- expired-only cleanup claim;
- final cleanup recheck;
- committed-stage exclusion;
- late-binding delete prevention;
- concurrent `SKIP LOCKED` claims;
- forced RLS;
- no direct service-role table access;
- service-only wrapper grants; and
- safe metadata projection.

The frozen R4A standalone PostgreSQL proof was rerun and passed **40/40** checks.

### 14.2 Backend contracts

- R4A2 lifecycle/storage/service/access/projection/worker/handler: **12/12**.
- R4A reliable-send service regression: **14/14**.
- R4A reliable-send handler regression: **5/5**.
- Channel Hub authority handler Vitest suite: **19/19**.
- Variant Layer operational worker contract: **5/5**.
- Privilege route/realtime suites: **100/100** across four files.
- Backend syntax script: passed.

### 14.3 Frontend contracts

- R4A2 controller and multipart transport: **7/7**.
- R4A2 source/isolation/checksum contract: **16/16**.
- R4A reliable-send controller regression: **23/23**.
- R4A reliable-send isolation regression: **16/16**.
- R1 adapter/send reservation regression: **12/12**.
- R3B runtime controller regression: **21/21**.
- R3B runtime isolation: passed.
- Targeted ESLint on changed frontend runtime/contract files: passed.
- Vite production build: passed.

The build retained existing stylesheet parse warnings from prose-like text in the combined CSS and the existing large-chunk warning. R4A2 adds no CSS and its dormant controller remains excluded from the production bundle.

## 15. Outcome classification

### 15.1 Fixed

- Missing private staging lifecycle.
- Missing actor/Verse/target/action/ordinal binding.
- Client-trusted attachment metadata at commit.
- No post-upload stored-byte verification.
- No durable 24-hour expiry/cleanup state.
- No atomic attachment extension of reliable send.
- No replay-safe attachment binding.
- No committed-object cleanup fence.
- No moderation-safe metadata projection.
- No authority-gated short-lived signed access.
- No bounded cleanup worker.
- No memory-only attachment controller/retry/replace/remove state.
- Obsolete R4A “attachment unavailable pending storage decision” posture.

### 15.2 Partially fixed / operationally unactivated

- The cleanup worker is implemented and proved but remains disabled by default.
- Storage integration is implemented but production bucket provisioning is unverified and intentionally untouched.
- Routes are mounted, but the live Switchboard has no control that calls them before R4B.
- Signed access is implemented, but no R4A2 presentation renders an access affordance.

### 15.3 Deferred

- Production migration application.
- Production private bucket creation/policy verification.
- Enabling and observing the cleanup worker in production.
- R4B controller mounting and composer UI.
- Attachment presentation/open/download UI.
- Multi-file semantics and future ordinals.
- Malware scanning/quarantine integration. R4A2 does not claim this exists.
- User-driven permanent deletion or retention-policy deletion of committed attachments.
- Image transcoding, metadata stripping, previews, thumbnails, and content-disposition policy.

### 15.4 Audit mismatches / existing debt

- The legacy chat uploader still supports broad media types, a public Supabase path, and a permanent local fallback. R4A2 does not reuse it and does not change its compatibility contract.
- Existing production CSS emits two minifier parse warnings and large bundle chunks; R4A2 adds no CSS/live bundle code.
- The repository has extensive pre-existing uncommitted predecessor/owner work. R4A2 preserved it and did not attempt cleanup.

## 16. Production handoff and rollback notes

No production action is authorized by this report. A future operator-controlled rollout should, at minimum:

1. provision a genuinely private Supabase bucket and set `SUPABASE_CHANNEL_HUB_PRIVATE_BUCKET`;
2. verify service-role upload/download/remove/sign while anonymous/public reads fail;
3. apply the frozen R4A migration if absent, then apply the R4A2 migration;
4. deploy backend code before exposing any R4B control;
5. keep `CHANNEL_HUB_ATTACHMENT_CLEANUP_ENABLED` off while staging/access smoke tests run;
6. verify safe message descriptors and 120-second signed access;
7. verify expired disposable stages in a controlled environment;
8. enable cleanup deliberately and monitor aggregate last-success/failure evidence; and
9. let R4B separately activate the frontend control.

Do not reapply the old R4A migration after R4A2; it would recreate the obsolete nine-argument overload. R4A2 itself is safe to reapply.

For application rollback, turn cleanup off first. The new ten-argument send function keeps the attachment argument defaulted, so text-only R4A callers can continue to omit it. Retain the new tables/functions during an application rollback; they are backend-only and dormant without the new routes/worker. Do not delete storage objects or drop lifecycle rows as a rollback shortcut.

## 17. Final gate

Within the authorized local scope, R4A2 is complete and GREEN. It closes the R4A attachment-system gap with a private, verified, replay-safe, atomically committed, authority-gated, and cleanup-safe lifecycle.

The broader production feature remains deliberately unactivated until operators provision/apply the infrastructure and R4B mounts the sanctioned composer/presentation path.
