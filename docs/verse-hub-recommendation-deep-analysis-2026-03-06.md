# Verse Hub Recommendation Engine Deep Analysis (Rora Main)

Date: 2026-03-06  
Scope: Current codebase state only (no production DB snapshot, no runtime telemetry dump)

## 1) Executive Summary

The current Verse Hub recommendation engine is a solid explainable rules engine with some personalization, but it is not yet a scalable learning system for a growing verse ecosystem.

It currently learns from:
- explicit user feedback (enter/join/dismiss/click),
- friend participation/activity,
- aggregated per-verse engagement events,
- static cross-verse relation priors.

It does **not** yet learn in a way that scales automatically as new verses are added. New verses require code updates in the static catalog + relation matrix, and several active user journeys enter verses without recording recommendation feedback signals.

## 2) Architecture and Integration Map

### 2.1 Main Verse Hub UI (active surface)

Main app entry is `MainShell` -> `MainContent` -> `VersesSection`:
- `rora-frontend/src/App.jsx:1-5`
- `rora-frontend/src/main/MainContent.jsx:1-20`
- `rora-frontend/src/main/sections/VersesSection.jsx:39-476`

`VersesSection` integration points:
- Loads hub snapshot: `GET /rora/main/verses/hub` (`:99-123`)
- Records enter feedback: `POST /rora/main/verses/feedback` action `enter` (`:237-246`)
- Joins verse: `POST /rora/main/verses/join` (`:248-261`)
- Dismiss/undismiss recommendation: `POST /rora/main/verses/feedback` (`:280-294`)
- Likes verse: `POST /rora/main/verses/like` (`:263-278`)
- Browse library stats: `GET /rora/main/verses/browse`, `/browse-stats` (`:124-162`)

### 2.2 Backend endpoints

Route surface:
- `backend-logic/roraArch/mainController.js:153-163`

Core handlers:
- `backend-logic/roraArch/services/verseHubService.js`
  - `getVerseHub` (`:433-459`)
  - `getRecommendations` (`:407-431`)
  - `recordFeedback` (`:275-302`)
  - `joinVerse` (`:205-273`)
  - `setDefaultVerse`, `updatePinnedVerse` (`:304-370`)

Recommendation engine:
- `backend-logic/roraArch/services/recommendationService.js:427-651`

Data model queries:
- `backend-logic/roraArch/models/verseHubModel.js`

### 2.3 Verse domain coupling

Main recommendation reads verse-domain tables:
- `verse_sub_accounts` / `sub_accounts`
- `verse_feed_events`
- `verse_activity_events`

See:
- `backend-logic/roraArch/models/verseHubModel.js:47-320`

Subaccount creation is shared:
- Main join flow uses `identityModel.subAccCreation` (`verseHubService.js:238`)
- Verse enter flow also auto-creates subaccounts (`verseService.js:3993-4021`)

## 3) Current Recommendation Model (Main Verse Hub)

### 3.1 Candidate universe

Candidate verses are hardcoded in `VERSE_CATALOG`:
- `backend-logic/roraArch/services/recommendationConfig.js:1-41`

This is currently:
- `aesthetics`, `tech`, `anime`, `car`

### 3.2 Signal inputs

1. User explicit feedback state (stored in settings JSON):
- `intelligenceState.verseSignals` + `hiddenVerses`
- `recommendationService.js:92-216`

Tracked actions:
- `click`, `enter`, `join`, `dismiss`, `undismiss`
- recorded via `recordVerseSignal` (`:400-425`)

2. User engagement by verse (from `verse_feed_events`):
- `verseHubModel.getUserVerseEngagement` (`verseHubModel.js:209-250`)
- normalized in `normalizeEngagement` and `normalizeEngagementRecency` (`recommendationService.js:54-62`, `:219-225`)

3. Friend participation:
- `verseHubModel.getFriendVerseParticipation` (`:145-186`)

4. Global participation:
- `verseHubModel.getGlobalVerseParticipation` (`:188-207`)

5. Recent friend activity:
- `verseHubModel.getRecentFriendVerseActivity` (`:252-320`)

6. Static verse relation prior:
- `VERSE_RELATION_MATRIX` (`recommendationConfig.js:35-40`)

### 3.3 Scoring formula

Per-verse score:
- weighted sum of signals minus dismiss penalty (`recommendationService.js:510-521`)

Weights:
- `relatedUse: 0.24`
- `friendPresence: 0.19`
- `directEngagement: 0.15`
- `ecosystemMomentum: 0.08`
- `exploration: 0.03`
- `feedbackPositive: 0.14`
- `recency: 0.07`
- `friendActivity: 0.06`
- `defaultVerseAffinity: 0.04`
- penalty: `dismiss: 0.26`
- `recommendationConfig.js:53-66`

Recommendation buckets:
- `likelyNext` top 6 by score
- `friendRelevant` where `friendCount > 0`
- `trending` where `ecosystemMomentum >= 0.55`
- `recommendationService.js:320-334`

Explainability:
- human-readable reasons built from triggered signals
- `recommendationService.js:248-296`

## 4) Learning Capability Assessment

### 4.1 What it does well today

- Personalizes by user history and recency, not just static popularity.
- Supports negative signal handling (dismiss + cooldown).
- Supports social context (friend presence + recent friend activity).
- Returns explainable reasons and signal breakdowns (`signals.feedbackByVerse`, `engagementByVerse`).
- `recommendationService.js:620-650`

### 4.2 Current learning limits

1. Hardcoded verse universe and relations
- `VERSE_CATALOG` + `VERSE_RELATION_MATRIX` are static code config.
- Adding verses requires code deploy + manual relation tuning.

2. No model-training loop
- No online model updates beyond heuristic counters.
- No offline retraining, no learned embeddings for verse-to-verse similarity.

3. Weak/imperfect signal capture across active UX
- Main recommendation feedback (`/rora/main/verses/feedback`) is only sent from limited surfaces.
- Active verse entry paths in Overview/Messages bypass feedback:
  - `OverviewSection` enters via `window.location.assign` without feedback (`OverviewSection.jsx:1763-1771`)
  - `MessagesSection` enters verse directly without feedback (`MessagesSection.jsx:1169-1176`)

4. Sparse engagement source for main recommender
- Main recommender depends on `verse_feed_events`.
- In repo code, inserts occur only through `/verses/feed/event` (`verseService.js:6081`).
- Many common interactions (open via view, like, comment, save) update aesthetic taste but do not insert feed events directly (`verseService.js:7725-7733`, `:7784-7792`, `:9133-9139`).

5. Likes are disconnected from ranking
- Verse likes exist (`verseLikeService.js`) but are not used in `buildRecommendationSnapshot`.

6. Metadata recommendation weight is unused
- `verse_metadata.recommendation_weight` is mapped but not consumed by ranking.
- `verseMetadataRegistry.js:290`

## 5) Scalability and Growth Readiness

### 5.1 Major blockers for “as verses grow”

1. Static catalog gate
- `recordVerseSignal` rejects verse types outside static catalog (`recommendationService.js:404-406`).
- `joinVerse` does not pre-validate against catalog before trying subaccount creation (`verseHubService.js:210-273`).
- This creates brittle behavior for newly added metadata verses.

2. Snapshot computes on every request
- `/verses/hub`, `/verses/search`, `/verses/recommendations`, `/verses/directory` all rebuild full snapshot.
- No cache layer or precomputed feature store.

3. Query limits and truncation
- Global participation capped by `limit` (default 10000) (`verseHubModel.js:188-207`).
- Engagement capped at 6000 events (`verseHubModel.js:216-224`), without explicit ordering.
- Friend activity capped at 200 rows (`verseHubModel.js:287-293`).

4. No deactivation filtering in recommendation reads
- Participation/engagement reads do not filter `deactivated_at` subaccounts in model paths.

### 5.2 Data consistency risk

Recommendation feedback is stored inside a full settings JSON blob:
- `settingsModel.upsertSettingsRow` writes full row (`settingsModel.js:62-85`)
- `recordVerseSignal` does read-modify-write without conflict resolution (`recommendationService.js:411-419`)

Concurrent updates can lose increments (last write wins).

### 5.3 Test and observability gaps

- No behavior tests for ranking quality, only structural confidence checks:
  - `backend-logic/tests/confidence.mjs`
- No ranking metric tracking (CTR, join-rate by bucket, dismissal recovery quality).

## 6) Verse-Internal Recommenders (Separate from Main Verse Hub)

There is a second recommendation/intelligence system in verse domain (aesthetic tracker), primarily aesthetics-verse focused:
- Config + thresholds: `verseArch/aestheticTrackerConfig.js`
- Snapshot/details builder: `verseService.js:2321+`
- Endpoints:
  - `/verses/aesthetic/tracker` (`verseService.js:4202+`)
  - `/verses/aesthetic/discovery` (`verseService.js:8027+`)

This system learns richer post-level taste vectors (`taste_vec`, embeddings), but it is not directly integrated into Main verse-to-verse ranking beyond whatever leaks into shared event tables.

## 7) Current State Verdict

### Can it learn user tastes now?
Yes, partially.

It can personalize by:
- explicit recommendation interactions,
- observed per-verse engagement,
- friend behavior.

But personalization is still heuristic and signal coverage is incomplete.

### Will it automatically recommend better as verse count grows?
Not reliably in current form.

Without foundation upgrades, quality will plateau or degrade as verse count grows because:
- candidate set is static/manual,
- relation priors are manual,
- signal ingestion is uneven,
- and some core data reads are capped/truncated.

## 8) Foundation Plan (Recommended)

### P0 (must-do before adding many new verses)

1. Move candidate catalog from static code to metadata registry (`verse_metadata`) with status gating.
2. Add strict action validation in `recordVerseSignal` (whitelist supported actions).
3. Instrument all verse-entry surfaces to send recommendation feedback consistently.
4. Expand engagement ingestion for main recommender:
   - either write `verse_feed_events` for open/like/comment/save/view consistently,
   - or switch main engagement feature source to richer existing signals.
5. Move recommendation interaction counters out of settings JSON into dedicated table with atomic increments.

### P1 (quality and scale)

1. Incorporate verse likes and metadata recommendation weights in scoring.
2. Add cache/precompute layer for snapshot features.
3. Add pagination and hard budgets for hub payloads.
4. Exclude deactivated subaccounts from participation/activity signals.
5. Add ranking quality metrics + evaluation harness.

### P2 (advanced learning)

1. Replace or augment manual relation matrix with learned verse similarity.
2. Add explore/exploit bandit behavior using real conversion outcomes.
3. Introduce per-user/per-verse latent preference features beyond count heuristics.

## 9) Key Files Reviewed

- `backend-logic/roraArch/services/recommendationService.js`
- `backend-logic/roraArch/services/recommendationConfig.js`
- `backend-logic/roraArch/services/verseHubService.js`
- `backend-logic/roraArch/models/verseHubModel.js`
- `backend-logic/roraArch/services/verseLikeService.js`
- `backend-logic/roraArch/contracts/verseMetadataRegistry.js`
- `backend-logic/roraArch/models/settingsModel.js`
- `backend-logic/roraArch/services/settingsService.js`
- `backend-logic/verseArch/verseService.js`
- `backend-logic/verseArch/verseModel.js`
- `rora-frontend/src/main/sections/VersesSection.jsx`
- `rora-frontend/src/main/MainShell.jsx`
- `rora-frontend/src/main/sections/OverviewSection.jsx`
- `rora-frontend/src/main/messages/MessagesSection.jsx`
- `rora-frontend/src/pages/Verses.jsx` (legacy surface)
