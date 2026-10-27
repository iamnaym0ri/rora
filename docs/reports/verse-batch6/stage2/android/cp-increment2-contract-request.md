# CP-04 contract request: people, roles, reports and access

26 October 2026 UTC / 25 October laptop time. Task `android-incorporate-server`, execution `android-mvohs54v-a1ibp`, causation server-source #806 / `8e6d8f6f-e1b2-4529-b2a0-fe3912ae7fb9`.

**Request CP04-CONTRACT-01 is bound to latest server-source `ce9961cdcfc1e4e55339491ed49ff795db66fdcc`.** Client documentation base is `86a9781b093edfebb9a758d49e1b199518bbae94`; the full pushed documentation commit is in the handoff. These are request labels, not new canonical register IDs. No shared-client, native, backend, freeze, legal or migration file changed this turn.

The coordinator requested contract preparation before increment 2 UI. Parity has passed; the **design gate has not passed**. Increment 1 is still source/prototype only, awaiting CP03-FREEZE-01 from #807. No independent client verdict arrived after that request. No build or phone operation was warranted. This document is one batched request, including the existing freeze dependency; it does not request another review of unchanged code.

## 1. Inputs consumed and current limits

Fetched `server/verse-b6-s2` and read exact `ce9961cd` blobs. All nine supplied #806 artifact hashes match; see `cp-increment2-contract-evidence/input-verification.json`. Contracts S2-6/S2-7, governance fixtures, actual HTTP schemas/handlers and current client consumers were inspected without running any server or database. Source inspection is **C**, not an end-to-end pass. Supplied server isolated/disposable results are attributed evidence, not rerun here.

| Input | Disposition |
|---|---|
| C6-S2-GOV-ASSIGN/RANK/RESTRICTION | Already published: custom role IDs through HTTP, structured refusal reasons, operator-only `restriction.mutedUntil`. Consume these; do not invent another role API. |
| C6-S2-GOV-ROLES | Stable identity and holder counts are published. **SR-D55-01 is still open**: #805 found the missing-function fallback can erase concurrent timeout/reassignment. `ce9961cd` still contains that fallback. Do not rely on the documentation's either-deploy-order safety claim until the server corrects it. |
| #805 independent server review | SR-D55-02/03/04 and SR-C00-01/02/03/04 reviewed within their stated scopes; carry those results. Overall removal remains incomplete. No client/install/owner-acceptance promotion follows. |
| C6-S2-RES-PENDING / HEALTH S2-6 | First-increment follow-up: `pendingMineState=unavailable` with `pendingMine:null` needs its own notice, not an empty result. Current resources component only renders a nonempty pending array. Consume this delta and `monitoring.reason/lastCheckInBefore` alongside the freeze response before publishing increment 1; no CP-05 page family is started here. |
| C6-S2-WORK-HELD S2-7 | **Queued for increment 3 / CP-05**, per coordinator. Only the work author receives `image.reason=media_held` and `_moderation`; use “Waiting for a review” / “Being checked” / “Not accepted”. Other viewers and failed review reads retain `media_unavailable`. No new UI now. |
| Resource Core custom-role writes/packs S2-7 | Server source repair recorded for CP-05. Earlier projection-only proof did not prove writes; do not repeat that claim. |
| Migrations #1/#2/#3, W-2, release proposal | Source/proof only; not deployed. Keep maxFiles=1 until the live receipt. No SQL, production read, environment change or deployment through this task. |

## 2. Deliverable requested from the server

Publish one successor server-source with the incremental `cp-v1` contracts, actual serializer/HTTP-layer fixture captures, declaration changes and server-owned freeze reconciliation needed below. Preserve existing endpoint signatures and identity domains. Where the source already supplies an answer, document/capture it rather than create a parallel API. Mark source, fixture, disposable-DB and live evidence separately.

### R0 — unblock the existing foundation/prototype first

Carry **CP03-FREEZE-01 (#807)** for exact client `86a9781b093edfebb9a758d49e1b199518bbae94`; rebind this combined request to `ce9961cd`. Its machine-readable old/new inventories are in `android/cp-increment1-evidence/freeze-request.json` at the client commit.

- `sheets.commandPanel`: add `accepted`, `unavailable`, `intentOutcome`, `isSilentCommandOutcome`; remove `completed`.
- `embedded.controlSurface`: add `commandOutcome`, `intentOutcome`; remove `completed`, `failed`.
- `embedded.resources`: add `commandOutcome`.

Only helper inventories change; direct HTTP methods/paths and declarations in that product delta are unchanged. The server's #806 9603/9603 result was against Android `0e53d65d`, **before** this product delta. It does not clear the current 9600/9603 result. Also reconcile the literal source assertion in `commandPanelExecution.contract.mjs:224`, preserving the four unrelated baseline failures. Do not regenerate/bypass the freeze on Android. If future declarations need prospective client provider changes, separate the reviewed increment-1 freeze from those later changes so the design gate can proceed on a buildable composition.

### R1 — O1/O2 Reports and member Report entry, all supported recipes

Canonical IDs: LG-ALL-AUD-03, LG-ALL-mod-01, LG-ALL-mod-08, LG-ALL-members-10, LG-R-mod-06, LG-S-mod-07, LG-C-mod-02/03/05; UX-ALL-AUD-05, UX-ALL-members-06, UX-R-moderation-01, UX-C-moderation-01/02/04.

**Declarations and exposure.** Supply the versioned declaration change for Showcase Reports and its member Report row; Reader uses the same queue with Reader targets. In `diversityCatalog.cjs:2330`, Reader already has `moderation:true` but only the `reader:report-archive` form as its reporting control; at `:2601`, Showcase has `moderation:false` and only its publishing operational control. Existing Hub `moderation:queue` is the reusable client destination; member Report uses `OPEN_REPORT_TARGET_SHEET`. Publish the exact recipe flags, command IDs, destinations, capability predicates and compatibility behavior for existing stored manifests. Do not simply enable all communication/chat controls to get reports or invites. No production manifest rewrite is requested here.

Queue read and decision authority must be explicit and independently testable. The current `moderationRoutes.js:82` helper checks `MODERATION_REVIEW` and is reused by both GET and PATCH (`:237`). The client `ModerationReportsPage.jsx:24` also uses review authority. The role catalog separately declares `verse.moderation.resolve`. **Reconcile this source-level discrepancy:** a custom role with review but no resolve must not gain a decision control or a successful decision HTTP call. Supply a real HTTP validation/authorization negative plus the resulting code; do not widen authority to match today's UI. This is a contract gap, not a newly proven runtime exploit.

**Request identities.** Publish a supported-target/action matrix per recipe, including the exact identifier field:

| Target | Current schema carrier; requested confirmation |
|---|---|
| Verse | `target_type:"verse"`; route Verse ID. Member entry must not become owner self-report. |
| Member | `target_type:"user", reported_user_id`; explicitly map the roster's account ID to this field. It is **not** `subaccountId`, which member moderation uses. Render the Verse persona from `target_summary`. |
| Reader/Showcase work | `target_type:"post", post_id` (stored in the overloaded message-id column). Confirm the adapter from the native work to the accepted post target. Never substitute a Main Feed ID. |
| Ordinary resource | `target_type:"resource", message_id:<resource UUID>, context?`; placement context is not the target. |
| Hub message/channel | `message_id` / `channel_id` with the corresponding type. Do not expose these targets in Reader/Showcase. |

Confirm which native discussion/comment targets are supported and their existing intake/destination; do not invent a `comment` target in this schema or route an unsupported comment as a work. The existing create schema lists reasons `spam|harassment|hate|sexual_content|violence|scam|off_topic|other`, details max 2000, and optional severity. State the allowed recipe-specific set and where each report is actually reviewed before the form promises a destination.

**Wire answers and refusal contract.** Preserve and capture:

- POST `/verses/:id/moderation/reports`: `201 {report,available:true,traceId}`; duplicate `200 {...,duplicate:true}`. Include created and existing-open outcomes, cross-Verse/inaccessible target, validation, revoked-member and rate-limit responses. Existing create/PATCH service refusals often serialize only `error/available/traceId`; add stable `code`/`reason` where a distinct recovery action is required. Client copy must not parse an English `error` string.
- GET queue: `{reports,nextCursor,available,traceId}`; GET one: `{report,available,traceId}`. Keep C6-S2-GOV-REPORTS `target_summary` and reporter privacy; capture empty, second page, held/gone/null context, review-only custom role, member denial and unavailable reads (`503 REPORTS_READ_FAILED` / `REPORT_READ_FAILED`; `404 REPORT_NOT_FOUND`).
- PATCH one: `{status?,resolution_note?,resolution_action?}`; response `{report,resourceModeration,available,traceId}`. Publish the real transition matrix, including owner-only escalated decisions and same-state retry semantics. Retain `resolution_action=remove_target|restore_target` **only for supported resource targets**; the current service does not remove a Reader/Showcase work or Hub message with this field. Label a report-only resolve accordingly.
- Capture `resourceModeration` successful, failed/partial and null/unsupported cases, including `requested`, `resourceId`, resulting target state and any safe refusal code. A resolved report plus failed removal must never read “Removed”. A held resource must not become visible through Restore; expose the actual authority/refusal boundary.
- Document the authoritative fresh read for both report and target after a lost answer. A report status alone cannot confirm the target transition. Include history/action records and whether a read endpoint returns them. Keep drafts and the existing operation record until recovery settles; no blind second report or decision.

Requested proof: create → authorized queue/detail → decision → target state + history → fresh read, through route/DB fixtures; report-only, remove, restore, partial and denied custom-role cases. Existing passes carry by exact source equality.

### R2 — O3 invites through the existing capability

Canonical IDs: LG-ALL-members-11, LG-uxb-09, LG-C-recipe-04; UX-C-members-01.

Expose Reader/Showcase invite management through the same `verse.access.manage` authority and existing `comms:invite`, `comms:invite-people`, `access:invite-links` destinations. Supply the exact catalog flags/surfaces and saved-manifest adaptation. Do not gate everything on `isOwner` if the endpoint already permits a custom role; do not expand grants-management authority with invite authority.

Existing endpoints are `POST/GET /verses/:id/invites`, `DELETE /verses/:id/invites/id/:inviteId` (the list's safe revoke path). Please capture the real shapes and caps:

- Create body `{expires_in_days?,max_uses?,recipient_user_id?}`; response `201 {token,invite_url,expires_at,max_uses,recipient_user_id,inbox_emitted,traceId}`. State accepted constraints/defaults. Use the returned URL directly. A created link with `inbox_emitted:false` is not a delivered invitation. Raw token/URL must stay out of telemetry, reports and fixture evidence; use explicit nonfunctional placeholders in sanitized captures.
- List `{invites,active_count,traceId}`: each row's ID, expiry, uses/max, status, safe creator label; no raw token. Confirm list limit/pagination and whether an old link can be shared again (do not imply that the list can recover a one-time raw token).
- Revoke `200 {revoked:true,id,traceId}`, including already revoked, and cross-Verse 404; 401/403 authority revocation, 400/422 validation and typed rate limits `INVITE_RATE_LIMIT_ACTOR`/`INVITE_RATE_LIMIT`. Include unavailable and contact-policy refusals if directed invites are exposed.
- Confirm uncertain-create recovery: what can a fresh list establish without an operation ID/link returned? No automatic create retry, no fabricated share URL. Use the existing unified Share for intentional delivery.

The supplied I1–I5 disposable proof (hash-only storage, member403, idempotent revoke, cross-Verse404) carries as **server-provided** evidence. Add missing serializer fixtures instead of rerunning unchanged proofs.

### R3 — O7 member actions, stable roles, owner notes and bounded history

Canonical IDs: LG-ALL-members-01/02/03/04/05/06/07/08/09, LG-uxb-01; UX-ALL-members-01/02/03/04/05. SR-D55-01 maps to members-05 and the server's proposed members-14; the coordinator controls that proposed register addition.

**Already sufficient:** member action POST `/verses/:id/members/:subaccountId/moderate`; custom assignment `action:"set_role",targetRole:<immutable ID>`; O7 fixture is **HTTP403 `{error,reason:"rank_peer_or_higher",traceId}`**, C6-S2-RS `refused_permission`. Android will say “Only the owner can change another moderator.” No retry or permission bypass. Owner/self/inactive/unknown/removed-role reasons already published remain distinct. No replacement endpoint requested.

Complete the fixture set for built-in and custom moderator peers, owner, self, expired timeout, departed target, revoked actor, `role_removed` and subsequent GET roles/roster. Include the real moderation request constraints (duration and note), response membership IDs/role/metadata, and the fresh-read restriction expiry. Preserve member absence of `restriction`, owner-only notes, and custom-role metadata when applying another action. Supplied M1–M4 proofs carry.

**Role editing/removal:** capture GET roles (`roles`, nullable holder counts, grantable catalog, limit) and PUT `{roles:[{id,label,capabilities}],removeRoleIds?}` success/refusals. Lock IDs after creation. Keep `ROLE_IN_USE`, `ROLE_ID_HAS_HOLDERS`, `REMOVE_ROLE_ID_NOT_REMOVED`, `ROLE_HOLDERS_UNAVAILABLE` and partial results distinct. Address #805 SR-D55-01 before claiming removal safe: atomic/conflict-checked behavior or typed refusal **before governance writes** without the migration function; timeout/reassignment interleavings must preserve both rows and receipts. Correct the contract's fallback claim and publish the exact new refusal shape. Android does not compensate with a local lock or blind retry.

**Permission copy/applicability:** publish truthful recipe-applicable labels. Current `grantableCapabilities` includes “Manage invites and access requests” although request decisions remain owner-only, and “Read audit history and diagnostics” although member history is owner-only. A switch must describe the authority actually granted; no relaxing those endpoints to repair the words. Identify chat-only grants for Hub so Reader/Showcase do not show meaningless switches. Preserve unknown existing capabilities when editing a different field.

**Owner notes/history:** POST `/members/:subaccountId/notes {note}` currently returns `201 {ok:true,auditEventId,traceId}`; GET `/audit/events?limit&cursor&type` is owner-only, returning `{events,nextCursor,available,error,traceId}`. Capture successful write→fresh event, persistence failure, denied moderator and unavailable history. State limits/order/filter semantics and note length. Current client reads latest 100 Verse events then filters by member: that cannot be called complete member history or prove absence of older notes. Give a truthful window/count/continuation contract (existing pagination is preferred) and an event-ID recovery path if available. Do not fetch these rows for non-owners. No account-deletion policy decision is requested from Android.

### R4 — O9 one ChannelAccessPage, approve / decline / withdraw access

Canonical IDs: LG-C-members-12/13, LG-C-mod-04; UX-C-moderation-03.

Keep `ChannelAccessPage` as the one owner tool; retire/redirection of the dismiss-only declared queue belongs in the versioned declaration map. **Withdraw means revoke an existing channel grant**, as the current page and `withdrawChannelAccess` implement. It does not mean requester cancellation; C6-S2-GOV-ACCESS explicitly has no self-withdraw route. No new route or moderator access grant is requested.

Publish/capture these exact existing shapes and recovery reads:

| Operation | Contract needed |
|---|---|
| Read | `recipeState.access_requests` (snake-case request IDs/channel/user fields, status, note, safe `member`) and `channel_grants` (camel-case `channelId/userId/accessRequestId`, status, safe `member`). State history retention/caps/paging. An absent row in a capped list is not proof of revocation. |
| Member request | POST `/channels/:channelId/accessRequests {note?}`; confirm response, 240-character handling, `409 ACCESS_ALREADY_GRANTED` / `REQUEST_PENDING`, revoked/ineligible member. No owner notification promise. |
| Approve | PATCH `/accessRequests/:requestId {status:"approved"}` → `{request:{…,status:"approved"},grant:{id,channelId,userId,status:"active"},replayed?,traceId}`. A status flip without a grant is never success. |
| Decline | Same PATCH with `status:"denied"` → `{request,traceId}`; future client label “Decline request”, existing wire value stays `denied`. Document owner `cancelled` separately, never as member self-withdraw. |
| Withdraw access | DELETE `/channels/:channelId/grants/:userId` → confirmed `{revoked:true,grant:{…,status:"revoked"},traceId}`. Explain that ordinary channel permissions still apply. |
| Refusals | `409 ACCESS_APPROVAL_UNSUPPORTED`, `404 ACCESS_REQUEST_UNAVAILABLE`, `CHANNEL_GRANT_NOT_FOUND` with its actual HTTP status; owner-only401/403, malformed400, rate429, typed unavailable and unknown transport. Distinguish vanished target from revoked actor; re-read without discarding unrelated permissions. |

Include approve→fresh grant, decline→fresh request, revoke→fresh grant state, approval replay, channel/room/member gone, cross-Verse IDs and denied custom-access-manager. Keep C6-CH-GRANT transaction/recovery semantics and source-equal prior proofs. No new notification system or own-request cancellation is part of this request.

## 3. Acceptance and sequencing

1. Server responds to R0 and R1–R4 with exact source/contracts/fixtures and freeze deltas. Retain existing signatures and all original negative evidence; unresolved routes/codes are named, not guessed by Android.
2. Android first completes increment 1 delta consumption, ordinary gated build and isolated A16 proof, then publishes its coherent `client-round`. iMac touch/keyboard, server contract labels, coordinator critique and one owner review decide the design gate.
3. Only after **DESIGN GATE PASSED** does Android implement CP-04 pages using the response. Verify declaration→tier/capability→destination→HTTP authorization→persistence→fresh read→receipt→Back/re-entry. Use fixtures/disposable DB for writes, including custom roles with review-only, no analytics, resources-only and revoked authority. No real social/moderation/invite/report/role writes.
4. CP-05 consumes held-work and resource-pack changes once, in increment 3. W-2 remains disabled pending live migration receipt. No new release or owner-acceptance claim follows this request.

## 4. Register, evidence and skills

**Proposed register disposition:** all listed CP-04 rows retain their existing reported/reproduced status; contract preparation does not make a setting source-fixed. CP03-FREEZE-01 remains pending server. The authority/copy and fallback gaps above are explicit dependencies under their existing canonical rows. Earlier scoped source fixes and independent review results carry with exact-source limits. No canonical register edit was made.

**Verification:** nine supplied artifact SHA256 checks match; exact fixture metadata and source tree fingerprints retained in `input-verification.json`; `git diff --check` clean. Product/backend/native/legal trees remain byte-identical to Android base86a9781b. No product suite was rerun for documentation-only work. Earlier increment1 56/56 and 53 browser captures remain attributed to that commit; execution144/149, freeze9600/9603 and four inherited legal issues remain failures/limits, not renamed PASS. P2: none new; I: no new executable product proof; C: source/fixture/hash reconciliation; D/O: none.

**Skills-used:** Impeccable `08d5b470`, SKILL + clarify (“Errors and permissions”, “Actions and navigation”) changed the requested contracts to distinguish report resolution from target removal, link creation from delivery, and withdrawal of a grant from cancellation of a request. Harden (“Concurrent operations”, “Permission states”, “Server-side validation”) made review-only custom-role denials, fallback interleavings and lost-answer fresh reads explicit. Artifact: R1–R4 above; validation: comparison with exact schemas, routes, fixtures and current consumers. Text-only use; no launcher, installer or hooks; no UI edits requiring craft-floor.

**MAIN UI TOUCHED: none this turn.** Prior Q13 remains unchanged in increment1. **VERSE DIRECTION: none this turn**; the request preserves D-check constraints without claiming new device proof. No owner action is blocking this task. Server owns contract/freeze follow-up; coordinator owns the design gate.

CONTEXT FILE: `docs/batch6/agent-context/android.md` @ this pushed documentation commit (full SHA in handoff).

C:/rw/main-b4/docs/reports/verse-batch6/stage2/android/cp-increment2-contract-request.md
C:/rw/main-b4/docs/reports/verse-batch6/stage2/android/cp-increment2-contract-evidence/input-verification.json
C:/rw/main-b4/docs/batch6/agent-context/android.md
