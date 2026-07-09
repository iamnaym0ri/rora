# Discovery Loop Phase 4A — Generic Self-Verse Signal Foundation Report

## 0. Context

- Date: 2026-07-08
- Executor: Claude (Fable 5)
- Branch: `main`
- Commit: `e9d0094f` (working tree; Phase 1–4 Discovery Loop work uncommitted alongside)
- Scope: install Rora's first durable, reusable, instance-native self-verse behavioral signal foundation (events + viewer interest profiles + target aggregate stats + viewer-scoped suppression), consumed first by `media_social.discovery_loop`, with zero user-facing adaptive claims and zero Aesthetic Verse regression.
- Files changed:
  - **New — schema**
    - `backend-logic/scripts/sql/2026-07-08_self_verse_signals.sql`
  - **New — backend subsystem** (`backend-logic/verseArch/selfVerseSignals/`)
    - `selfVerseSignalModel.js` (DB layer, injectable `db`, graceful missing-table degradation)
    - `selfVerseSignalService.js` (taxonomy, server-owned weights, normalize/validate/sanitize, pure profile/stat folds, fail-closed target access resolver, orchestration)
    - `selfVerseSignalController.js` (HTTP boundary: manifest-resolved recipe, Mode-2 identity, access deps wiring)
    - `selfVerseSignalRoutes.js` (authed + rate-limited + zod-validated routes)
  - **New — schema validation**
    - `backend-logic/verseArch/schemas/selfVerseSignalSchema.js`
  - **Modified — route mount only**
    - `backend-logic/verseArch/verseController.js` (+12 lines: import + `router.use` + comments; legacy routes byte-identical)
  - **New — frontend signal client**
    - `rora-frontend/src/blocks/features/discovery-loop/discoveryLoopSignals.js` (pure emitter module)
  - **Modified — frontend surface**
    - `rora-frontend/src/blocks/features/discoveryLoopBlock.jsx` (emitter wiring, dwell tracking, viewer-scoped suppression + undo)
    - `rora-frontend/src/blocks/features/discovery-loop/DiscoveryLoopDetail.jsx` (Hide / Not interested viewer controls)
    - `rora-frontend/src/blocks/features/discovery-loop/discoveryLoopKit.jsx` (adds the `eyeOff` icon)
    - `rora-frontend/src/verse-discovery-loop.css` (toast flex + `.undo` affordance; width-guarded per the global `button{width:fit-content}` trap)
  - **New — tests**
    - `backend-logic/tests/selfVerseSignalServiceContract.mjs` (58 checks)
    - `backend-logic/tests/selfVerseSignalFoundationContract.mjs` (44 checks)
    - `backend-logic/tests/discoveryLoopSignalFrontendContract.mjs` (79 checks)
- Tests run: the 3 new contracts (181/181), all Discovery Loop Phase 1–4 contracts, Reader, Showcase, Collection Atlas, Builder Catalog/Compiler/Preview, Resource Core R1/R4/R6, Resource Packs XR-R1/XR-R2, Hybrid Club HC-R2, recipe-instance helpers, privilege contract, backend `check:syntax`, full verse router import smoke, and the frontend production build. Full matrix in §9.

## 1. Executive Verdict

- **Overall verdict: GREEN.**
- Schema status: **GREEN** — exact idempotent SQL artifact produced under the repo's established `scripts/sql/` workflow; code degrades honestly until it is applied.
- Service status: **GREEN** — generic `selfVerseSignalService` with server-owned weights, pure folds, safe summaries.
- Endpoint status: **GREEN** — new explicit `POST /verses/:id/self-verse/signals` + `GET …/suppressions` (Option B); legacy `/verses/feed/event` untouched.
- Frontend signal integration status: **GREEN** — conservative, throttled emits at the approved interaction points; no impression firehose; dwell clamped with unmount cleanup.
- Profile status: **GREEN** — backend-private per-(verse, recipe, viewer-subaccount) interest profiles; only the viewer's own suppression list is ever exposed.
- Target stats status: **GREEN** — per-(verse, recipe, target_type, target_id) aggregates with safety state.
- Suppression status: **GREEN** — durable, viewer-scoped hide/not-interested with undo (`unhide`); proven not to affect other viewers.
- Moderation/privacy status: **GREEN** — fail-closed access gates (moderation, instance scope, visibility, Resource Core); report is safety-only; no profile/event/session data leaves the backend.
- Regression status: **GREEN** — every existing contract passes; the only `npm test` failures are the two documented pre-existing environmental ones (`backend-logic/migrations/` absent in this checkout).
- Phase 4B readiness: **READY** — signal memory + target stats + trait affinities now exist for the vector layer to stand on.

## 2. Strategic Source Audit

### Existing feed/event systems inspected

- `POST /verses/feed/event` → `verseService.logFeedEvent` (verseService.js:10435). It is inseparably coupled to the Aesthetic Verse taste pipeline: it computes `aesthetic_vec` blends, writes `verse_feed_user_profiles` (keyed `subaccount_id + verse_type`), touches `verse_feed_post_features`, and marks `verse_feed_impressions`.
- `feedEventSchema` is narrow (`postId/eventType/verseType/verseId/dwellMs`) and — because `validate()` replaces `req.body` with the Zod-parsed result — **already strips `sessionId`, `weight`, and `meta` before the handler reads them**. Widening it would change legacy behavior for every old client.
- `feedInteractionService.resolveSubaccount` still resolves by `user_id + versetype` `limit(1)` — exactly the Mode-1 ambiguity this codebase has already been burned by (self-verse feed 0-posts bug).
- `recommendationService` is the non-vector verse recommender; not a signal store.
- Conclusion: **Option B (new explicit endpoint) chosen.** The Phase -1D recon's verdict ("Do not reuse a bad abstraction just because it exists") held up under direct source inspection. The legacy path stays byte-identical for the predefined Aesthetic Verse.

### Identity strategy chosen

- Source truth: `verseModel.fetchSubAccountUser` Mode 2 resolves the viewer's subaccount through the **active `verse_memberships` row** keyed `(user_id, verse_id)` — the Phase-10B-fenced, instance-native identity. Mode 1 (versetype-only) is ambiguous for self-verses and is never used here.
- Therefore: `viewer_subaccount_id` (bigint, NOT NULL) is the profile primary key; `viewer_user_id` (bigint, NOT NULL) is stored alongside for erasure sweeps; `actor_role` comes from `verses.owner_user_id` + `membership.role`.
- Deliberate consequence: **signals require an active membership.** Visitors browsing a public loop are never recorded (privacy-friendlier, and there is no durable instance-native identity for them anyway). Deviation from the brief's nullable viewer columns → both NOT NULL, documented in the SQL header.
- The recipe key is resolved **server-side** from `verses.compiled_payload.manifest.recipe.key` (same source of truth as `isDiscoveryLoopVerseContext`); a client-submitted recipe key is never trusted. Predefined verses have no manifest → never supported.

### Migration/schema strategy chosen

- This checkout has no `backend-logic/migrations/` folder and the DB layer disables raw SQL. The established repo workflow (Resource Core R1, XR-R1, prompt engine, cadence…) is a documented idempotent SQL artifact under `backend-logic/scripts/sql/` applied via the Supabase SQL editor / `psql`. Followed exactly, including the graceful-degradation contract (PGRST205/42P01 → honest `recorded:false, reason:"signal_store_absent"`, never a 500) so code can ship before the SQL is applied.

### Main risks discovered

- Post-level `followers`/`private` visibility is enforced inside the `all_verse_posts_with_users_and_likes_v2` RPC and the follow-graph, not in reusable Node code. Replicating follow-graph logic for signal gating would be error-prone → **fail-closed rule** instead (§8).
- Profile/stat updates are read-modify-write upserts (no atomic increment RPC without a migration); concurrent-write races can drop an increment. Low severity for instrumentation; noted for Phase 5 hardening.

## 3. Schema / Persistence

One SQL artifact: `backend-logic/scripts/sql/2026-07-08_self_verse_signals.sql` (idempotent; `NOTIFY pgrst` at the end; rollback documented).

### `self_verse_signal_events`

- Durable event log. `id uuid PK`; scope `verse_id bigint NOT NULL + recipe_key text NOT NULL (+ recipe_instance_id uuid NULL)`; target `target_type + target_id` (text, CHECK-constrained to `post|resource|tag|prompt|lane|loop`); viewer `viewer_user_id + viewer_subaccount_id` (both bigint NOT NULL) + `actor_role`; event `event_type` (CHECK-constrained to the 17-event taxonomy), `event_value`, server-owned `weight`, `dwell_ms`/`duration_ms` (CHECK ≤ 300000, same ceiling as the legacy schema), `session_id`, sanitized `metadata jsonb`, `created_at`.
- Indexes: `(verse_id, recipe_key, viewer_subaccount_id, created_at desc)`, `(…, viewer_user_id, …)`, `(…, target_type, target_id, …)`, `(…, event_type, …)` — exactly the brief's four scope indexes.

### `self_verse_interest_profiles`

- **PK `(verse_id, recipe_key, viewer_subaccount_id)`** + `viewer_user_id NOT NULL`.
- jsonb affinity maps (key → cumulative server weight, service-capped at 64 entries): `interest_tags`, `media_type_weights`, `creator_affinities`, `prompt_affinities`; plus `negative_signals` (targetKey → magnitude), `suppression_summary` (`{ targets: { "type:id": {kind, at} }, count }`, capped at 500 with oldest-first eviction), `profile` (version + counters), `last_event_at`.
- Backend-private by contract and by construction (no route returns the row).

### `self_verse_target_signal_stats`

- **PK `(verse_id, recipe_key, target_type, target_id)`**; `aggregate_signals` (event_type → count), `positive_score`, `negative_score`, `trend_score` (reserved, 0), `freshness_score` (reserved, NULL), `safety_state` (`NULL | 'reported'`), timestamps; scope index `(verse_id, recipe_key, updated_at desc)`.
- Implemented now (not deferred) because Phase 4B ranking needs it — per the brief's preference.

### Deviations from the brief

- `viewer_*` identity columns are NOT NULL (membership-gated recording; see §2).
- `surface` defaults `'feed'`; `target_type`/`event_type` are CHECK-enforced enums rather than free text (defense in depth against a service bug).
- Affinity columns hold weight MAPS (`{"tag": weight}`) rather than arrays — same conceptual contract, queryable and boundable.

## 4. Service Layer

`backend-logic/verseArch/selfVerseSignals/selfVerseSignalService.js` — pure helpers do no DB work; orchestration takes injectable `deps.model` (defaults to the real model), mirroring `discoveryLoopMetadata.js`'s injected-dependency discipline.

- Exported surface: `SELF_VERSE_SIGNAL_EVENT_TYPES` / `TARGET_TYPES` / `SUPPORTED_RECIPES` / `WEIGHTS` / `LIMITS` / `META_ALLOWLIST`, `isSelfVerseSignalSupportedRecipe`, `normalizeSelfVerseSignalPayload`, `validateSelfVerseSignalTarget`, `sanitizeSelfVerseSignalMetadata`, `computeSelfVerseSignalWeight`, `extractDiscoveryLoopSignalTraits` / `extractSelfVerseSignalTraits`, `foldSelfVerseInterestProfile`, `foldSelfVerseTargetSignalStats`, `buildSelfVerseSignalSummary`, `resolveSelfVerseSignalTargetAccess`, `recordSelfVerseSignal`, `suppressSelfVerseTargetForViewer`, `getSelfVerseViewerSuppressions`, `getSelfVerseViewerProfile` (backend-private), `getSelfVerseTargetSignalStats` (backend-private).
- **Event taxonomy** (17): the brief's 16 + `unhide` (suppression clear, weight 0) so undo flows through the same validated/logged path.
- **Weights are server-owned and frozen**: impression 0.05 · view 0.10 · open_detail 0.35 · dwell `clamp(0.10 + 0.90·ms/120000, 0.10, 1.00)` · lane_open 0.05 · tag_filter 0.15 · prompt_open 0.15 · like 1.00 · comment 1.25 · save 1.50 · share 1.75 · resource_open 0.50 · hide −2.00 · not_interested −3.00 · skip −0.40 · report 0 · unhide 0. The zod schema has **no weight/score field**, `validate()` strips unknown keys, and metadata sanitization is allowlist-structural — three independent walls against client-owned scores.
- **Normalization**: event/target enums enforced; post ids must be numeric strings; tag/prompt/lane ids slug-normalized (canonical profile keys); `loop` canonicalizes to one id; dwell clamped [0, 300000] and required for `dwell`; eventValue clamped [−5, 5] (stored, reserved); sessionId ≤ 80; surface slug ≤ 40; metadata → allowlist `{lane, tag, promptKey, mediaType, source}`, ≤ 6 keys, values ≤ 80 chars, scalars only.
- **Traits are server-derived only**: for `discovery_loop`, `extractDiscoveryLoopSignalTraits` reads the post row through the Phase 1 `projectDiscoveryLoopMetadata` projection (so score/vector junk structurally cannot appear) → `{tags, promptKey, mediaType, creatorId}`. Registry pattern (`TRAIT_EXTRACTORS`) for future recipes.
- **Profile fold**: positive events fold traits + direct tag/prompt targets into the affinity maps (capped 64 by |weight|); the viewer's own posts never inflate their own creator affinity; negative events accumulate `negative_signals` and (hide/not_interested) set suppression — never positive taste; `unhide` clears suppression but keeps negative history; `report` bumps a safety counter only.
- **Target stat fold**: per-event counts, positive/negative score accumulation (report excluded), `safety_state='reported'` on report. Aggregates are stats, not suppression.
- **Safe return shape**: `{ ok, recorded, eventType, targetType, targetId, weight?, suppressed?, reason? }` — proven to never include profile internals or session ids.

## 5. Endpoint / Routing

- **Option B — new explicit endpoint** (rationale in §2):
  - `POST /verses/:id/self-verse/signals` — `requireAuth` → per-user rate limit (180/min) → `validate(selfVerseSignalSchema)` → controller.
  - `GET /verses/:id/self-verse/signals/suppressions` — `requireAuth` → rate limit (60/min) → the viewer's OWN suppression list only.
- Mounted as a sub-router in `verseController.js` beside the resource routers; the `/:id/self-verse/*` prefix collides with nothing.
- Controller trust chain: verse id from the route param → recipe key from the **persisted compiled manifest** (unsupported/predefined → honest `recorded:false, reason:"unsupported_recipe"`, nothing written) → **Mode-2 membership subaccount** (none → 403 `SIGNAL_MEMBERSHIP_REQUIRED`) → role (owner row + membership) → target shape validation → **fail-closed access resolution** (§8) → best-effort `recipe_instance_id` stamp → service. Bad payloads 400 with structured zod details; internal failures one 500 envelope.
- **Legacy preservation**: `POST /verses/feed/event`, `POST /verses/feed/seed-event`, `feedEventSchema`, `logFeedEvent`, `verse_feed_events`, `verse_feed_user_profiles` — all byte-identical (contract-asserted).

## 6. Frontend Integration

New pure module `discoveryLoopSignals.js` (node-testable; axios injected):

- `createSignalEmitter` — fire-and-forget (all failures swallowed), **per-(event,target) throttled** (open_detail 30s, tag_filter/prompt_open/resource_open 15s, share 5s, suppression 2s), no-op without a `verseId`. No payload can carry weight/score/profile fields.
- `clampDwellMs` — [3000, 300000]; sub-threshold dwells are dropped entirely.
- `fetchViewerSuppressions` — resolves to an empty set on any failure (visitor 403, tables absent, network).

Block wiring (approved emit points only):

- `open_detail` — tile/detail open (throttled), including the share-landing `focusPostId` open.
- `dwell` — one tracker for the open detail; flushed on back, lane switch, next open, and **unmount** (`useEffect(() => endDwell, …)`); clamped client- and server-side.
- `tag_filter` — tag selection (not deselection); `prompt_open` — prompt rail pick + banner "Tune in".
- `share` — post share (public-gated path) and loop share.
- `resource_open` — **only after a successful open** (link/text/gated file access granted); a denied access never becomes a signal.
- **NOT emitted in 4A** (deliberate): `impression` (spam risk without a sampling design), `view`, `lane_open`, `like`/`save`/`comment` (Phase 3 intentionally left those mutations unwired — none invented), `report` (submission happens in the global moderation sheet outside this surface; Phase 5 may hook it server-side).

Hide / Not interested:

- Two neutral ghost buttons in the Media Detail (all members; hidden entirely when no self-verse instance). Copy is exactly the approved plain set: "Hide", "Not interested", "Hidden for you" (+ "Not interested — hidden for you"), with an "Undo" affordance in the toast that emits `unhide`.
- Suppression is applied locally at once (`visibleSignals` filter), persists via the backend profile, and reloads on mount. Lane lists, tag cloud, prompts, counts, and related-shelf all derive from `visibleSignals`; setup-task derivation and the command-bridge feature-safety check deliberately keep the unfiltered list.
- **No adaptive copy guarantee**: contract-audited (comments and the parking3-required honest denial excluded; "Hidden for you" allowed; anything affirmative fails the suite). No visual redesign — one toast affordance and two ghost buttons in an existing action row.

## 7. Profile / Suppression Semantics

- Viewer profile key: `(verse_id, recipe_key, viewer_subaccount_id)` — the membership-linked instance identity. Two verses sharing a template produce two unrelated rows; two viewers in one verse produce two unrelated rows (both contract-proven).
- Profile fields: tag/media-type/creator/prompt affinity maps + negative signals + suppression summary + counters (see §3/§4).
- Negative handling: hide (−2.0) / not_interested (−3.0) / skip (−0.4) accumulate per-target negative magnitude; positive affinities are never touched by a negative event.
- Suppression scope: `verse_id + recipe_key + viewer + target`. One viewer's hide **cannot** suppress a target for anyone else — suppression lives inside the viewer's own profile row, and the suppression read endpoint only ever resolves the caller's own Mode-2 subaccount. Aggregate `negative_score` on the target is stats for future ranking, not suppression.
- Cross-viewer isolation: mandatory contract tests prove viewer A's hide leaves viewer B's suppression list empty and that the two profiles diverge under different behavior.

## 8. Moderation / Privacy

Fail-closed access gates, enforced before anything is written (`resolveSelfVerseSignalTargetAccess`, dependency-injected and unit-proven):

- **Post targets**: must exist; must belong to THIS verse (cross-verse ids answer exactly like missing ids — no existence leak); `moderation_subject_state` must be visible (removed/quarantined/hidden → skip; **a moderation lookup failure also skips** — stricter than the legacy logFeedEvent, which proceeds); visibility gate — `public`, the viewer's own post, or a manager read; `followers`/`private` posts are conservatively **skipped for plain members** (no follow-graph replication in 4A; honest signal loss, Phase 5 refinement if follower signals matter).
- **Resource targets**: ride the certified Resource Core viewer gate (`getResource` → `canViewResource`); denial or failure → skip; the signal path never returns resource data, so no access leak is possible through it.
- **Report** is a safety event: never taste, never suppression; flips target `safety_state` to `'reported'`.
- If a target becomes moderated after signals exist: future consumers must ignore/downrank via `safety_state` + moderation-state joins; automatic stat/profile cleanup on moderation actions is a **Phase 5 hook** (documented deferral — current hooks don't reach into recipe-scoped stats).
- Privacy: no route returns raw events, profiles, session ids, another viewer's suppressions, or owner-facing per-viewer analytics. Owner aggregate analytics deferred entirely (no thresholded aggregate read pattern exists in source to reuse safely).

## 9. Tests

New (all green):

| Suite | Checks | Covers |
| --- | ---: | --- |
| `selfVerseSignalServiceContract.mjs` | 58 | validation, clamps, allowlist sanitization, server weights, traits, profile/stat folds, suppression + unhide round-trip, report safety semantics, safe-summary privacy, store-absent degradation, **mandatory verse/recipe/viewer/target isolation**, fail-closed access matrix (moderation states, cross-verse, private/followers, author/manager, resource gate), affinity caps |
| `selfVerseSignalFoundationContract.mjs` | 44 | SQL tables/keys/CHECKs/indexes/idempotency, endpoint + mount wiring, server-side recipe resolution, Mode-2 identity, **legacy `/feed/event` + `feedEventSchema` byte-preservation**, forbidden-table/4B/verse-type walls (comment-aware), no adaptive copy in backend |
| `discoveryLoopSignalFrontendContract.mjs` | 79 | emitter throttling/no-spam, dwell clamp + threshold, fire-and-forget, no-op without verseId, payload safety (no client weight/score), suppression fetch resilience, block emit-point wiring, dwell unmount cleanup, viewer-scoped hide+undo, plain copy, **copy audit** (Phase-3-style comment/denial-aware + approved "Hidden for you") |

Regressions run (all green):

- Discovery Loop: metadata 241/241 · backend wiring 21/21 · catalog/compiler 99/99 · frontend source 158/158 · commands 88/88 · resource pack 29/29
- Reader: metadata 59/59 · catalog/compiler 66/66 · work adapter 26/26
- Showcase: metadata 106/106 · backend wiring 8/8 · catalog/compiler 63/63 · commands 45/45 · work adapter 37/37
- Collection Atlas: metadata 160/160 · backend wiring 17/17 · catalog/compiler 97/97 · commands 57/57 · frontend source 68/68 · resource pack 24/24
- Builder: catalog 591/591 · catalog/compiler consistency 99/99 · compile preview 56/56
- Resources: R1 116/116 · R4 moderation 23 · R6 private storage 27 · XR-R1 packs 56/56 · XR-R2 file-backed 32/32 · HC-R2 adapters 27/27
- Recipe instance helpers 35/35 · privilege contract 29/29
- Backend `npm run check:syntax` — pass; full verse router import smoke — pass
- Frontend `vite build` — pass (pre-existing chunk-size warning only)

Known environmental failures (pre-existing, unchanged): `npm --prefix backend-logic test` (confidence.mjs) fails 2/9 on RLS-migration inventory checks because `backend-logic/migrations/` is absent in this checkout — exactly as documented in the Phase 4A brief.

Untested areas: live DB behavior of the three new tables (SQL not applied in this environment — see §11/§12); Playwright device pass for the new Hide/Undo affordances (visual design unchanged; deferred with Phase 5 live E2E).

## 10. Regressions Checked

- Discovery Loop Phases 1/2/3/4 — all contracts green; `verseService.js` untouched by this phase.
- Reader / Showcase / Collection Atlas — green.
- Base `media_social` — compiler/catalog contracts green; no compiler or block-payload change in this phase.
- Aesthetic Verse / legacy feed systems — `logFeedEvent`, `feedEventSchema`, `verse_feed_events`, `verse_feed_user_profiles`, `verse_feed_post_features`, `verse_feed_impressions`, `verse_embedding_jobs`, embed worker: **zero edits** (contract-asserted byte-level for the route lines and schema; forbidden-table wall asserted for the whole new subsystem).
- Resource Core / Resource Packs / Hybrid Club adapters — green.

## 11. Deferrals

Explicitly NOT implemented in Phase 4A:

- Vector/media feature foundation (`self_verse_target_features`), generic KNN, clustering (`self_verse_media_clusters`), any Python embed-worker change, any `output_sink` work → **Phase 4B**.
- User-facing adaptive ranking, "For You"/personalized copy, profile-driven feed reordering, adaptive explanation chips — the loop remains fully transparent; `personalization:false` / `adaptiveSignals:false` unchanged in the block payload.
- `impression` / `view` / `lane_open` emits (need a sampling design before they're worth their noise).
- like/save/comment signal emits (mutations intentionally unwired since Phase 3; not invented).
- Server-side `report` signal hook from the moderation sheet; moderation-action cleanup of existing stats/profiles (safety_state covers the read side).
- Follower-visibility positive signals for non-author members (fail-closed skip for now).
- Owner aggregate analytics (would need a thresholding design).
- Live multi-member E2E (Phase 5; this checkout did not apply the SQL to a live DB).

## 12. Risks / Follow-Ups

- **SQL must be applied** (Supabase SQL editor / `psql`) before any signal persists; until then every emit resolves to the honest `signal_store_absent` no-op. Requires operator authorization for prod.
- **Phase 5 must live-test multi-member signals** — this repo's own "self-verse verification gap" lesson: in-memory-green ≠ real-DB-working. The live probe should mirror `hybridClubResourceAdaptersLiveProof` (self-cleaning, zero residue).
- Phase 4B must build the generic vector/media feature layer (`verse_id + recipe_key + feature_kind` keying per the -1D recon) before ANY adaptive claim; profiles/stats here are one half of that brain.
- Moderation-hook cleanup: wire a "clear stats / drop suppression rows on remove" hook when moderation actions land (documented, not blocking).
- Profile/stat upserts are read-modify-write; add an atomic-increment RPC in a future migration if event volume makes lost increments measurable.
- Endpoint hardening candidates: per-verse (not just per-user) rate limiting; resource-target signal currently validates viewability but not per-post attachment.

## 13. Final Recommendation

- **Phase 4A is GREEN.** Durable schema path, generic instance-native service, explicit isolated endpoint, conservative frontend emits, viewer-scoped suppression, fail-closed moderation/privacy, and mandatory isolation proofs are all in place; every prior surface still passes its contracts.
- **Phase 4B can start.** The behavioral half of the adaptive brain (signals + profiles + target stats) now exists with the exact keying (`verse_id + recipe_key + viewer + target`) the vector half must match.
- **Blueprint correction: none required.** The staged gating (4A signals → 4B vectors → only then adaptive language) is exactly what the blueprint and the -1D recon prescribe; this report is the 4A completion record. The only operational note worth adding to the runbook is the SQL apply step above.
