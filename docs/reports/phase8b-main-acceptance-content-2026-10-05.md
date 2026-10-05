# Main acceptance content follow-up — 2026-10-05

Status: source and isolated current-schema verification complete for parking2 §7.1 items 1–3. Production integration, live author fixture verification, deployment, and phone acceptance remain with the coordinator. This does not declare READY_MAIN or final cohort C.

## F1: predefined Aesthetic author detail

Historical Android evidence: mr.jj/user 30 created post 3470 in predefined Verse 1 at 17:27:20Z; `/verses/aesthetic/posts/get` answered `404 Post not found` at 17:28:14Z and 17:30:36Z with explicit and omitted coordinates, while `/verses/feed/item` returned the author's post. The historical post was subsequently deleted. This report does not claim a new production request against that deleted row.

Read-only production catalog inspection at 18:38:39Z found `get_verse_post(integer,bigint)` unchanged: it selects only the requesting author's `scope='verse'` row. Its definition hash is `2943e622feeb8ab5b09f9c8831a8f6ca`. The SQL returns the author's row; it is deliberately not expanded to other authors.

The service then treated every numeric stored `verse_id` as a self-Verse. Current Aesthetic composers store numeric predefined Verse 1. The self-Verse authority explicitly rejects `is_predefined=true`, causing the author's 404 after the RPC succeeded. `resolvePostPrivateAccess` now consults the existing `verseIsPredefined` boundary before invoking self-Verse membership authorization. Contact, persona privacy, moderation, lifecycle and classification filters still run. A failed predefined lookup resolves to the existing self-Verse deny path. The detail handler also rejects the RPC's null-id composite result and passes its normalized single row to the moderation filter.

The isolated proof used the actual composer, middleware context, models, current SQL and PostgREST to create a numeric predefined fixture. The published baseline service from `ad9c5d83` returned 404 even though the author RPC returned that exact row. The corrected handler returned 200 with type/id, id only, and inferred coordinates. A real edit followed by detail returned the edited text. Outsider, other member, blocked viewer and missing id retained 404; self-Verse wrong-seat and departed-member cases remained denied. Held author detail retained `under_review_notice`; Main held/private/blocked read denials remained intact. No SQL migration or permission change was required.

## Main create and retry response contract

`POST /rora/main/content/create` keeps HTTP 201 and the existing MainContentRow fields. New creates, receipt-before-insert retries, and unique-conflict retries all add:

```json
{"review":{"status":"in_review","reason":"awaiting_human_review"}}
```

The reason comes from current canonical `moderation_subject_state.metadata.publicationGate.holdReason`, with `awaiting_human_review` as fallback. The marker exists only for `decision_state='pending_review'` and visibility `soft_hidden` or `quarantined`.

This is CURRENT-state feedback. The idempotency receipt proves the original operation committed and identifies its current stored row. It does not freeze the original hold decision. A currently cleared retry omits `review` even if the row's original `metadata.moderationGate.hold` remains true. Marker absence by itself is not a general authorization claim. Unreadable required moderation state follows the existing create failure contract (HTTP 500), so no successful response silently omits the marker; retrying the same committed operation recovers its id and current feedback. Refusal remains HTTP 422 with no inserted post.

The shared helper `moderation/publicationReview.js` is also re-exported under the existing recipe helper name; Reader/Showcase semantics are unchanged. Proofs exercised a new held create, early lost-response retry, simultaneous creates with one observed PostgREST unique conflict, clear-before-retry, approved create, refused create, unavailable-state replay and successful recovery. Each duplicate create persisted one post.

## S8: unambiguous UTC post timestamps

Production catalog evidence confirms `rora_posts.created_at` and `updated_at` are `timestamp without time zone` with `CURRENT_TIMESTAMP` defaults. The server timezone is UTC from its configuration file, and there are no role/database timezone overrides. `rora_comments.created_at/edited_at` are already timestamptz. The existing Verse candidate SQL independently documents these post columns as UTC storage and uses `AT TIME ZONE 'UTC'`.

The new column-specific formatter qualifies those proven UTC post values at Main-native row projection and joined-Verse packet projection. The reported `2026-10-05T17:27:21.134227` becomes `2026-10-05T17:27:21.134227Z`, displaying 12:27:21 in America/Chicago on that date. It preserves six-digit fractional precision and existing explicit offsets. It does not reinterpret arbitrary timezone-free fields or alter comments. Composite database cursors remain byte-for-byte raw timestamps plus id, preserving existing pagination precision and comparisons.

The actual joined feed plus Main create/list/detail were exercised through their handlers and PostgREST. Independent UTC and America/Chicago Node processes agreed on the instant; Chicago spring-forward and fall-back transitions changed the display correctly while elapsed time remained one second. PostgreSQL `timestamp AT TIME ZONE 'UTC'` epochs matched the serializer under both UTC and America/Chicago database sessions, including those DST boundaries. The clone's composer default timestamp also matched current UTC time. No data rewrite or type migration was performed. Future writer/session changes must preserve the established UTC-storage contract.

## Verification and limits

- `vitest run backend-logic/tests/postTimestamp.test.mjs backend-logic/tests/publicationGateEdits.test.mjs`: 56 tests passed across two files. Includes existing Reader/Showcase retry and recipe publication regressions.
- `sg docker -c 'node --experimental-test-module-mocks tests/mainAcceptanceContent.pgproof.mjs --state=... --out=...'`: all 13 scenario cells passed against a fresh `main_acceptance_content_proof` clone of the coordinator's current-schema environment, PostgreSQL 17 and PostgREST v14.12.
- The proof invokes real route handlers with real runtime-context middleware and synthetic authenticated principals. It does not claim an installed-device or live Express session test. External inbox/friend fan-out is doubled, and the embed worker has no configured endpoint; policy, moderation, authority, persistence, RPC and response shaping run unchanged. No provider requests, production writes, deployment or environment changes were made.
- Dedicated proof PostgREST removed; coordinator retains and cleans up the shared environment and clone. All fixture rows are synthetic. No personal production rows were read.

Evidence: `phase8b-main-acceptance-content-2026-10-05-evidence/production-catalog.json` and `content-pgproof.json`. No migration receipt is needed because no migration was written. Source rollback is a revert of the scoped commit; production validation and legal/build binding refresh belong to the coordinator.
