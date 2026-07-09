# Discovery Loop Phase 5 — Live E2E + Adaptive Ranking Safety Hardening Report

## 0. Context

- **Date:** 2026-07-08
- **Executor:** Claude (Opus 4.8)
- **Branch:** `main`
- **Commit:** `e9d0094f` (+ uncommitted Phase 5 working tree)
- **Scope:** first guarded adaptive ranking blend (behavioral 4A + media/vector 4B), moderation cleanup on post removal, a real-worker + multi-member live E2E, and full regression/blueprint cross-check.
- **Files changed:**
  - New — backend subsystem `backend-logic/verseArch/discoveryLoop/`:
    - `discoveryLoopRankingService.js` — the guarded ranker (Strategy B).
    - `discoveryLoopModerationCleanup.js` — write-time adaptive-footprint cleanup.
  - New — tests:
    - `backend-logic/tests/discoveryLoopRankingServiceContract.mjs` (18 checks)
    - `backend-logic/tests/discoveryLoopModerationCleanupContract.mjs` (10 checks)
  - New — live proof:
    - `backend-logic/scripts/discoveryLoopPhase5AdaptiveLiveProof.mjs` (37 checks, self-cleaning)
  - Modified — backend:
    - `backend-logic/verseArch/selfVerseSignals/selfVerseSignalModel.js` (3 backend-private reads/writes: `listTargetSignalStatsForTargets`, `listRecentPositiveTargetIdsForViewer`, `setTargetSignalStatsSafetyState`)
    - `backend-logic/verseArch/selfVerseMediaFeatures/selfVerseMediaFeatureModel.js` (`listTargetFeatureVectorsByTargets`, `skipTargetFeaturesForPost`, `skipFeatureJobsForPost`, **+ the `caption`→`text_content` bug fix in `fetchFeatureTargetPost`**)
    - `backend-logic/moderationArch/privilege/privilegeRouter.js` (fire-and-forget cleanup call in the clear/soft-hide/quarantine/remove + bulk action handlers)
  - **NOT touched:** `embed-worker/rora_embed_worker.py`, any legacy Aesthetic Verse table/RPC/script, any frontend file, `docs/blueprint.md`, `docs/designSpecs.html`.
- **Tests run:** 28 new Phase 5 checks + 37-check live E2E + Phase 4A (58+44+79) + Phase 4B (35+73) + Discovery Loop 1–4 (241+99+88+158+21+29) + Reader/Showcase/Collection Atlas/Builder/Resource regressions + privilege (29 node + 92 vitest) + `check:syntax` (exit 0) + real-worker HTTP proofs.

## 1. Executive Verdict

- **Overall verdict: 🟢 GREEN.**
- **Live E2E status:** GREEN — `discoveryLoopPhase5AdaptiveLiveProof.mjs` 37/37, zero residue, real Supabase + real local OpenCLIP worker, two throwaway verses, two viewers.
- **Real embedding worker status:** GREEN — a real OpenCLIP `ViT-B-32/laion2b_s34b_b79k` worker was stood up locally (`uvicorn rora_embed_worker:app`) and reached over HTTP; `/embed/text` and `/embed/image` both return exactly 512-dim, L2-normalized (‖v‖=1.0000) vectors; distinct images → distinct vectors (cos≈0.52), identical → 1.0.
- **Signal persistence status:** GREEN — real `self_verse_signal_events` rows with server-owned weights; scope/viewer/recipe correct.
- **Vector persistence status:** GREEN — real feature jobs processed end to end into `self_verse_target_features` (status `ready`, `embedding_dim=512`, model + `source_hash` set, pgvector literal present); source-hash idempotence proven.
- **Profile/stat status:** GREEN — `self_verse_interest_profiles` learned tag/media affinities; `self_verse_target_signal_stats` accumulated positive/negative scores.
- **KNN isolation status:** GREEN — `self_verse_related_targets` stayed inside `verse_id + recipe_key`, excluded self, and an identical image in Verse B never leaked into Verse A.
- **Cross-viewer isolation status:** GREEN — Member A's hide was private; Member B unaffected; profiles diverged.
- **Cross-verse isolation status:** GREEN — Verse A signals/stats/vectors/clusters never appeared under Verse B scope.
- **Adaptive ranking status:** GREEN (guarded, Strategy B) — `getDiscoveryLoopRankedFeed` blends owner/freshness/community/viewer-affinity/real-vector-similarity/suppression/moderation with server-owned frozen weights; degrades to transparent order on sparse data; **not exposed in the UI** (default `DISCOVERY_LOOP_RANKING_ENABLED=off`).
- **Moderation cleanup status:** GREEN — removing a post skips its feature rows + jobs and flips aggregate safety_state; the ranker excludes moderated targets even when featured.
- **Command/runtime/setup/resource status:** GREEN — Phase 4 command/backend-wiring/resource-pack contracts unchanged (88 / 21 / 29).
- **Blueprint/design cross-check status:** GREEN with a minor recommended doc note (see §3). No frontend change → Signal Room surface intact, no forbidden copy.
- **Zero-residue status:** GREEN — every created row deleted in `finally`; residue=0 verified across posts, all six self_verse tables, clusters, moderation state, memberships, subaccounts, verses.
- **Regression status:** GREEN.
- **Phase 6 readiness:** READY. The adaptive foundation is now live-tested and production-defensible; Phase 6 owns visual/device polish and any product decision to surface the ranker with honest copy.

## 2. Check → Fix → Recheck Log

### Bug 1 — `fetchFeatureTargetPost` read a non-existent `caption` column (real prod bug; the headline Phase 5 catch)
- **Bug:** `selfVerseMediaFeatureModel.fetchFeatureTargetPost` selected `id, verse_id, caption, media, …`. `rora_posts` has **no `caption` column** — the caption text lives in `text_content` (the same convention Reader / Collection Atlas already use; see the Collection Atlas memory note). PostgREST returns `column rora_posts.caption does not exist`.
- **Impact:** HIGH, latent. In production, `resolveSelfVerseFeatureTargetAccess` → `fetchFeatureTargetPost` would error → every feature job resolves `target_not_found` → **skipped** → **no vectors are ever generated for any real Discovery Loop post.** Every Phase 4B contract passed because they use in-memory fakes and the 4B live smoke used a synthetic post; a real post fetch never ran until this phase. Exactly the "in-memory GREEN ≠ real-DB working" gap ([[self-verse-verification-gap]]).
- **Fix:** aliased the column in the read — `select("… , caption:text_content, …")` — so the extractor's `row.caption` keeps working with no extractor change.
- **Verification:** re-ran the live E2E; feature jobs went from all-skipped to `done=13, failed=0`, and real `ready` 512-dim rows landed in `self_verse_target_features`.
- **Adjacent regressions re-run:** `selfVerseMediaFeatureServiceContract` 35/35, `selfVerseMediaFeatureFoundationContract` 73/73, `discoveryLoopBackendWiringContract` 21/21 — all green.

### Bug 2 — ranker treated candidate-side vectors as "adaptive data" (fallback mislabel)
- **Bug:** `buildDiscoveryLoopRankingContext` set `hasVectorData = vectorByTarget.size > 0`, i.e. true whenever the *candidates* carried embeddings. A brand-new viewer with no reference vectors was therefore never flagged as sparse `fallback`.
- **Impact:** MEDIUM. The `fallback` signal (and any future UI that keys copy off it) would falsely claim adaptive personalization for a viewer the ranker knows nothing about.
- **Fix:** `hasVectorData = (positiveRefVecs.length + negativeRefVecs.length) > 0` — adaptive vector input means the *viewer* has reference vectors, not that candidates have embeddings.
- **Verification:** live E2E "brand-new viewer in an unsignaled verse degrades to transparent fallback" now passes; the engaged Member A still reports `fallback=false`.
- **Adjacent regressions re-run:** `discoveryLoopRankingServiceContract` 18/18 (including the existing "sparse data → transparent order, fallback flagged" and "context builder computes positive vector sim" checks).

### Fix 3 — live-proof harness (not product code): moderation state seed needed required columns
- **Bug:** the E2E first seeded `moderation_subject_state` with only `{subject_type, subject_id, visibility_state, decision_state}`; the table requires `origin_architecture`/`owner_user_id`, so the upsert silently failed and the ranker saw no removed state.
- **Impact:** test-only false negative.
- **Fix:** the proof now calls the **real** `repository.upsertSubjectState({ originArchitecture:"verse", ownerUserId, visibilityState:"removed", … })`.
- **Verification:** "featured-but-removed A5 no longer ranks (moderation beats featured)" now passes; A5's feature rows are `skipped`.

**Stress loop discipline:** the E2E was run three times; each failure was traced to a root cause, fixed, and the exact check plus adjacent contracts re-run until 37/37 held with residue=0.

## 3. Blueprint / Design Spec Cross-Check

**Blueprint (`docs/blueprint.md`) — verified against source, all consistent:**
- `media_social.discovery_loop`, product name Discovery Loop ✓ (compiler emits `manifest.recipe.key = discovery_loop`, `defaultSurface = feed`, `isDiscoveryLoopManifest` true — confirmed live).
- Post-backed entries in `rora_posts` + `metadata.discoveryLoop`, projection key `discoveryLoop` ✓.
- Resource Core `verse.library`, existing `verse-post` share type, no new tables for the MVP surface ✓.
- The **honesty rule** (line 34: no `For You`/`Personalized`/`Adaptive`/`Learns from you`; `loopScore` never client-owned) ✓ — the ranker reads no client score, uses frozen server weights, and its restrained reason labels are audited against a forbidden-copy wall.
- "Adaptive v1 (separate, gated)" generic `self_verse_*` foundation, keyed by `verse_id + recipe + viewer`, not the aesthetic `verse_feed_*` stack ✓ — Phase 5 consumes exactly that.

**Recommended blueprint note (report-only, not applied — per the parking brief):** add that (a) the Phase 4A + 4B `self_verse_*` schema is **applied live**, and (b) Phase 5 shipped a **guarded** ranker (`discoveryLoopRankingService`, Strategy B, default off) + moderation cleanup, with the UI still on transparent lanes. No blueprint contradiction exists; this is an additive status update.

**Design spec broad check:** Phase 5 changed **zero frontend files** (confirmed: the only modified `rora-frontend/*` and `designSpecs.html` entries in `git status` are pre-existing Phase 3/4 work, untouched by this phase). Therefore the Signal Room surface, full-bleed `discoveryLoop` block, tuner lanes, mosaic, detail, composer, resource shelf, `/feed` default surface, and command routing are all unchanged from the GREEN Phase 3/4 state. No adaptive copy, debug id, vector, or profile field was introduced into any UI. Deep visual/device polish remains **Phase 6**.

## 4. Live E2E Setup

- **Actors:** real user id `28` as the FK anchor for all posts; **Member A** and **Member B** are two distinct viewer subaccount ids (the isolation key); public posts are signalable by any viewer, so viewer identity is exercised purely on the key the system isolates on. A brand-new viewer id tested sparse fallback.
- **Verses:** `Verse A` and `Verse B`, both real compiled `discovery_loop` verses in the `97xxxxxxx` throwaway test band, each with owner membership + author subaccount.
- **Posts (real `create_verse_post` RPC):** A1 image(yellow), A2 image(grid), A3 text-only, A4 video-without-thumbnail, A5 image+featured, A6 image(twin of A1); B1 image(**same image as A1** — the cross-verse fence), B2 image(grid). Media served locally so the worker fetches real images.
- **Resources / feature jobs / signal events:** feature jobs enqueued + processed through the real worker; signals recorded via the real `recordSelfVerseSignal` / `suppressSelfVerseTargetForViewer` with traits resolved through the **real** access resolver.
- **Cleanup strategy:** every created post/mod-state/self_verse row/membership/subaccount/verse deleted in `finally`, residue re-counted per table per verse. **No secrets** are printed.

## 5. Real Embedding Worker Proof

- **Worker env/config:** the worker's dependencies (CPU torch 2.13.0, torchvision 0.28.0+cpu, open_clip 3.3.0, numpy, pillow) were installed into an isolated venv; `uvicorn rora_embed_worker:app` was run on `127.0.0.1:8099`; the backend adapter was pointed at it via `EMBED_WORKER_URL`. `/debug/imports` confirms torch/open_clip/PIL load (psycopg is intentionally absent — only the unused legacy `/process` queue needs it). The worker file was **not modified**.
- **Text embedding proof:** `POST /embed/text` → 512 floats, ‖v‖=1.0000.
- **Image embedding proof:** `POST /embed/image` on two real local JPEGs → 512 floats each, ‖v‖=1.0000; cos(distinct)=0.5158, cos(identical)=1.0.
- **Vector dimension proof:** every persisted `self_verse_target_features` row has `embedding_dim=512`; the adapter rejects any non-512 response.
- **Feature job processing proof:** `done=13, skipped=0, failed=0` across both verses; ready rows carry `embedding_model`, `source_hash`, and the pgvector literal.
- **source_hash / idempotence proof:** re-enqueuing + reprocessing A1 left the row count unchanged (2 → 2); the ready-row + same-hash short-circuit held.
- **Video limitation proof:** A4 (video, no thumbnail) received **`clip_text` only** — no `clip_image`/`thumbnail_image`. No video-understanding claim anywhere. A3 (text-only) likewise produced `clip_text` only.

## 6. Signal / Profile / Target Stat Proof

- **Signal events recorded:** Member A's `open_detail/dwell/tag_filter/save/share` all landed with the server-owned weights (`save`=1.5 exactly, not client-set), correct `recipe_key`, `verse_id`, `viewer_subaccount_id`, target.
- **Profile rows updated:** Member A's `interest_tags.film`≈4.525 and `media_type_weights.image`>0 after engaging film/image posts.
- **Target stats updated:** A1 `positive_score`≈2.625.
- **Suppression behavior:** hiding A2 + marking A4 not-interested put both on Member A's suppression list.
- **Unhide behavior:** unhiding A2 cleared the suppression entry **while preserving** `negative_signals["post:<A2>"]` history.
- **Privacy checks:** the only viewer-derived data any route returns is the caller's own suppression list; profiles/stats are backend-private (no route exposes them); no raw vector is ever in a response shape.

## 7. Vector / KNN / Cluster Proof

- **Feature rows:** real `ready` rows for A1 (`clip_image`+`clip_text`), text/video posts (`clip_text` only), across both verses.
- **KNN checks:** `self_verse_related_targets(A1, clip_image)` returned only Verse A targets, excluded A1 itself, and returned zero for an unsupported recipe.
- **Related-target checks:** the identical image in **B1 (Verse B) never appeared** in Verse A's related results — the cross-verse vector fence held against a genuine near-duplicate.
- **Cluster checks:** clustering Verse A's `clip_image` vectors created Verse A clusters and **zero** Verse B cluster rows.
- **Cross-verse / cross-recipe isolation:** Member A has no profile under Verse B; Verse A target stats don't exist under Verse B scope; `related(B1)` returns only Verse B targets.
- **No raw vector exposure:** RPC results carry target ids + similarity only; all service summaries are allowlisted; the safe ranked shape is `{targetType, targetId, reason}`.

## 8. Adaptive Ranking Blend

- **Strategy chosen:** **Strategy B (guarded)**. Rationale: 4B only just proved vectors live; a conservative first blend should be provable end to end without changing visible copy. The ranker is fully built and live-proven, but gated behind `DISCOVERY_LOOP_RANKING_ENABLED` (default off) and is **not consumed by any UI**. The visible Signal Room keeps its transparent lanes; the endpoint honors the flag while the service still computes for tests/ops.
- **Service files:** `backend-logic/verseArch/discoveryLoop/discoveryLoopRankingService.js`. Exports: `scoreDiscoveryLoopCandidate` (pure), `rankDiscoveryLoopCandidates` (pure), `buildDiscoveryLoopRankingContext` (async reads), `getDiscoveryLoopRankedFeed` (orchestration + safe shape), `buildDiscoveryLoopRankingReason`, `computeFreshnessScore`, `buildViewerAffinityContext`, `isDiscoveryLoopRankingEnabled`, and frozen `DISCOVERY_LOOP_RANKING_WEIGHTS` / `_TUNING` / `_REASONS` / `_FORBIDDEN_COPY`.
- **Score factors:** owner `pinned`(6.0)/`featured`(3.0) boosts; `freshness` (48h half-life); saturating community `targetPositive`/`targetNegative`; normalized viewer `tag`/`prompt`/`mediaType` affinity; real `vectorPositive` (max cosine to the viewer's recent strong-positive targets) and `vectorNegative` (max cosine to the viewer's hidden/not-interested targets), noise-floored at 0.15. Negatives outweigh their positive twins.
- **Fallback behavior:** with no viewer signal, no viewer vector refs, and no community stats the blend collapses to `pinned > featured > freshness` — the transparent order — and reports `fallback: true`.
- **Exploration behavior:** a deterministic quota (`EXPLORATION_QUOTA=0.2`) reserves page slots for fresh, low-signal candidates so the loop never tunnel-visions and new posts can always enter; swaps never displace pinned/featured.
- **Suppression / moderation behavior:** suppressed-for-viewer targets are **excluded for that viewer only**; moderation-non-visible targets are **excluded before scoring**, so featured/pinned can never resurface them.
- **Copy restrictions:** reason labels ∈ {"Pinned in the loop","Featured in the loop","Balanced by loop signals","Fresh in the loop","In the loop"} — all audited against `DISCOVERY_LOOP_FORBIDDEN_COPY`; a contract test fails if any label ever contains banned copy.
- **Exposed to UI?** No — internally guarded, documented decision.

## 9. Moderation Cleanup

- **Hooks inspected:** `moderationArch/privilege/privilegeRouter.js` action handlers (`clear`, `soft-hide`, `quarantine`, `remove`, and the bulk-action route) — the write path for `moderation_subject_state.visibility_state`; `moderationHooks.js`; `moderation/readFilter.js`.
- **Cleanup implemented:** a new `discoveryLoopModerationCleanup.cleanupSelfVerseTargetOnModeration()` is invoked **fire-and-forget** from every action handler. On remove/quarantine/soft-hide it sets the post's `self_verse_target_features` rows to `skipped` (inert — excluded from KNN/cluster/rank inputs, never self-re-armed), skips pending/processing jobs, and best-effort flips aggregate `safety_state` to `removed`. On clear/restore it re-`stale`s the rows (so the next update re-embeds) and clears safety_state.
- **Feature/job/stat behavior on removal (live-proven):** removing featured A5 → 2 feature rows `skipped`; the ranker then excluded A5 (moderation beats featured).
- **Ranking exclusion behavior:** the ranker's read-time moderation check is the **authoritative** guard (fail-closed: an unresolved moderation lookup excludes the candidate); the write-time cleanup is defense in depth.
- **Properties:** non-blocking + fail-safe (a moderation action never fails because the adaptive layer is down); a no-op for non-post / non-self-verse / main-post subjects (their scope matches zero rows).
- **Remaining follow-ups:** the cleanup fires on the **privileged** moderation router; owner/mod in-verse moderation surfaces (if any add distinct removal paths) should call the same helper. Auto-quarantine at write-time already yields a non-visible state the ranker/KNN exclude at read time.

## 10. Commands / Runtime / Setup / Resources

- **Commands checked:** `discoveryLoopCommandsContract` 88/88 — provider registration, runtime bridge (`DISCOVERY_LOOP_RUNTIME_ACTION` → `rora:discovery-loop-action`), block listener actions, feature/pin safety — unchanged.
- **Runtime bridge / backend wiring:** `discoveryLoopBackendWiringContract` 21/21.
- **Setup / starter pack:** `discoveryLoopResourcePackContract` 29/29 (`discovery-loop-starter-kit` import path intact).
- **Resource Core / share / focus / report:** no code path in these areas changed; the signal/media-feature controllers (manager-only ops routes) are untouched by Phase 5. Share/focus/report contracts covered by the unchanged frontend-source + backend-wiring suites.

## 11. Zero-Residue Verification

- **Created test data:** 2 verses, 2 memberships, 2 subaccounts, 8 posts, 13 feature rows, feature jobs, signal events for 2+ viewers, interest profiles, target stats, 1 cluster, 1 moderation_subject_state row.
- **Cleanup performed:** explicit deletes in `finally` — posts by id, moderation state by (type,id), all six `self_verse_*` tables by `verse_id` for both verses, then subaccounts/memberships/verses.
- **Cleanup checks:** residue re-counted for `rora_posts` + all six self_verse tables per verse + `verses` + moderation state.
- **Residue count:** **0** (printed `✅ zero-residue check: residue=0`), on every run including the failing intermediate runs (cleanup is in `finally`, so no run ever left trash).

## 12. Tests

- **Added:** `discoveryLoopRankingServiceContract.mjs` **18/18**; `discoveryLoopModerationCleanupContract.mjs` **10/10**; `discoveryLoopPhase5AdaptiveLiveProof.mjs` **37/37** (live, self-cleaning).
- **Run (all green):** Phase 4A 58+44+79; Phase 4B 35+73; Discovery Loop 1–4 241+99+88+158+21+29; Reader 59+66; Showcase 106+63; Collection Atlas 160+97; Builder Catalog 591; Resource Packs 56; privilege 29 (node) + 92 (vitest); `npm run check:syntax` exit 0; real-worker HTTP proofs (text/image dims).
- **Live proofs:** the 37-check E2E is the primary live gate; the worker HTTP dims are a separate direct proof.
- **Known environmental notes:** `npm test` (`confidence.mjs`) has the two pre-existing `backend-logic/migrations/`-ENOENT failures documented since Phase 4A (unrelated to this diff). The local worker/image-server are dev fixtures, not committed infra.
- **Untested areas:** ranking under very large candidate volumes (Phase 5 reads all ready vectors for the scope in one query — bounded and fine for instance scale; a targeted `listTargetFeatureVectorsByTargets` keeps it to the candidate+ref set); an ambient job-runner/cron (still manager-route + CLI only).

## 13. Regressions Checked

Discovery Loop Phases 1/2/3/4/4A/4B — all green. Reader, Showcase, Collection Atlas, base `media_social` (via catalog/compiler + metadata), Builder Catalog, Resource Core / Resource Packs — all green. Aesthetic Verse / legacy vector systems — **preserved by construction**: no legacy table/RPC/script/worker change; the media-feature foundation contract's forbidden-ops wall still passes (73/73). Privilege router — 29 node + 92 vitest green after the cleanup wiring.

## 14. Deferrals (Phase 6)

- Deep visual/device polish of the Signal Room (Phase 6 owns this).
- Any product decision to **expose** the ranker (flip `DISCOVERY_LOOP_RANKING_ENABLED`, add a `getDiscoveryLoopRankedFeed`-backed lane) — must ship with restrained honest copy and a fresh visual review.
- Fresh-user UX refinements, wording polish, non-blocking setup polish.
- Blueprint status note (§3) — recommended, report-only.
No logic/safety gap is deferred.

## 15. Risks / Follow-Ups

- **No ambient job runner:** features appear when a manager hits the process route or ops runs the CLI. Fine for the guarded phase; add a cron/worker kick when the ranker is productized.
- **Worker availability in prod:** the adapter degrades honestly (`worker_unconfigured`/`worker_timeout` → durable jobs, no fake vectors). Production must point `EMBED_WORKER_URL` at the deployed worker for vectors to generate. **The `caption`→`text_content` fix (Bug 1) is required for any real feature generation to succeed** — before it, prod would have silently produced zero vectors.
- **Cluster quality:** greedy centroid grouping is order-sensitive and unlabeled — foundation-grade; revisit before any cluster-driven surface.
- **Ranking exposure:** intentionally guarded; the UX/copy design for surfacing it is Phase 6+ product work.

## 16. Final Recommendation

- **Phase 5 is 🟢 GREEN.** All 34 acceptance-gate items hold, including the real-worker gate (worker reached + used), live vector/signal/profile/stat persistence, KNN + cross-viewer + cross-verse isolation, the guarded server-owned ranking blend with safe fallback and moderation/suppression exclusion, moderation cleanup, and zero-residue cleanup. The one real production bug on the path (`caption`→`text_content`) was caught by the live proof, fixed, and re-verified.
- **Phase 6 can start.** The adaptive foundation is now live-tested and production-defensible: behavioral memory (4A) + media/vector memory (4B) cooperating under a guarded, viewer-safe, moderation-safe ranker.
- **Adaptive ranking stays guarded** (Strategy B, default off) until a Phase 6/product review opts in with honest copy.
- **Blueprint correction: minor, recommended** (record 4A/4B applied-live + the guarded Phase 5 ranker) — report recommendation only, no edit applied.
