# Aesthetic Tracker V2: Implementation Notes (DB Calibration Handoff)

## What Was Built
- Upgraded tracker computation to V2 dual-layer model:
  - `core` (long-term identity)
  - `lately` (short-term pulse from recent feed events)
- Snapshot now includes:
  - `layers.core`, `layers.lately`, `layers.relationship`
  - `timelines.core`, `timelines.lately`, `timelines.timezone`
  - `widget` summary with core-milestone priority over short-term updates
  - backward-compatible top-level fields (`identity`, `signals`, `history`)
- Added short-term event aggregation from `verse_feed_events` with:
  - recency decay
  - event-type weights (from centralized config)
  - feature-vector first, metadata fallback (`seedTags`, `seedText`, `primaryAesthetic`)
- Details payload now returns V2 sectioned structure:
  - `Your Aesthetic` (core + lately)
  - `Evolution / Timeline` (core + lately timelines)
  - `Meet Like-Minded People` (core + lately matches)
  - `Stuff You Might Be Into` (core + lately boards/posts/creators)
- Added timezone-aware tracker fetch/refresh support via `timezone` param and `x-timezone` header fallback.
- Preserved tracker-driven global chat routing and extended routing compatibility with core-first + configurable lately fallback.

## Key Files Changed
- `backend-logic/verseArch/aestheticTrackerConfig.js`
- `backend-logic/verseArch/aestheticTrackerEngine.js`
- `backend-logic/verseArch/verseModel.js`
- `backend-logic/verseArch/verseService.js`
- `rora-frontend/src/blocks/features/aestheticTrackerCard.jsx`
- `rora-frontend/src/blocks/features/overlays/aestheticTrackerOverlay.jsx`
- `rora-frontend/src/verse.css`

## Inferred Schema / Contract Assumptions
- `verse_feed_user_profiles.taste_vec` is long-horizon user taste state.
- `verse_feed_events` contains reliable recent interaction stream with `event_type`, `weight`, `meta`, and `created_at`.
- `verse_feed_post_features.aesthetic_vec` is available for a meaningful subset of interacted posts.
- `verse_sub_accounts.acc_settings` can safely cache tracker snapshot payloads.
- `verse_aesthetics_seed` values populate dynamic aesthetic registry used for labels/themes.
- `verse_chat_messages.channel_key` supports tracker-routed global channels.

## Uncertain Areas Requiring DB Verification
- Production density/coverage of `verse_feed_post_features.aesthetic_vec` for recent events.
- Distribution and quality of `verse_feed_events.meta.seedTags/seedText/primaryAesthetic` for fallback vectoring.
- Safe payload size ceiling for `acc_settings.aesthetic_tracker` and timeline/history growth.
- Presence/quality of indexes for:
  - `verse_feed_events(subaccount_id, verse_type, created_at)`
  - `verse_feed_user_profiles(verse_type, updated_at)`
  - `verse_feed_post_features(post_id, verse_type)`
- Real-world timezone preference source in user/account settings (currently inferred from request first).

## Calibration Surfaces (Centralized)
Primary tuning surface: `backend-logic/verseArch/aestheticTrackerConfig.js`

Tune these first:
- Core readiness and stability:
  - `v2.core.minReadyInteractions`
  - `v2.core.minReadyConfidence`
  - `v2.core.stableDelta`
  - `v2.core.changingDelta`
  - `v2.core.driftHintMin`
- Lately readiness and responsiveness:
  - `v2.lately.minReadyInteractions`
  - `v2.lately.recencyHalfLifeHours`
  - `v2.lately.minimumSignalWeight`
- Timeline cadence:
  - `v2.time.coreCadenceHours`
  - `v2.time.latelyCadenceHours`
  - `v2.time.shortWindowDays`
- Widget priority behavior:
  - `v2.widget.prioritizeCoreMilestones`
  - `v2.widget.coreMilestoneTtlMs`
- Chat routing gates:
  - `chatRouting.minConfidence`
  - `chatRouting.minInteractions`
  - `chatRouting.allowLatelyFallback`
  - `chatRouting.latelyMinConfidence`

## Observability Added
Structured tracker logs now include:
- `compute_started`
- `compute_inputs`
- `compute_completed`
- `compute_failed`
- `details_fetch`
- `details_build_completed`
- `details_build_failed`
- chat routing logs in message/presence endpoints

Notably logged (non-sensitive):
- core/lately statuses
- primary IDs and confidences
- relationship state
- widget priority/event type
- stale/fresh source
- routing source and resolved channel key
- timezone used for timeline/day bucketing

## DB-Aware Validation Checklist
1. Validate core flip frequency over a 30-day cohort.
2. Validate lately responsiveness over 24-72h windows.
3. Compare recommended posts CTR for core vs lately sections.
4. Measure match quality for people discovery (core/lately) by manual sampling.
5. Verify fallback rates:
   - core forming
   - lately forming
   - chat fallback routing
6. Verify timeline progression at local midnight across diverse timezones.
7. Verify snapshot payload size and read/write latency in `acc_settings`.

## Query/Index Optimization Checks
- `listRecentFeedEventsForSubAcc` should be tested under high activity users.
- If slow, add/verify composite indexes on `verse_feed_events` by `(subaccount_id, verse_type, created_at desc)`.
- Validate `chunkedGetFeedPostFeatures` call sizes and potential cache opportunities.

## Timeline / Timezone Edge Cases to Verify
- Users crossing timezones between sessions.
- Invalid timezone strings from client (currently sanitized to configured default).
- DST boundaries affecting day-key generation.
- Missing `created_at` values in events (currently guarded with fallback timestamps).

## Core vs Lately Stability Checks
- Ensure core does not oscillate under sparse interactions.
- Ensure lately does update under active daily interactions.
- Validate drift narrative (`aligned`, `drifting`, `diverging`) against sampled users.

## Chat Grouping / Filtering Checks
- Global chat alias requests (`global`, `aesthetics-global`) resolve to tracker-routed channels.
- Forming users route to fallback global channel.
- Core-assigned users route to core channel unless confidence drop triggers sticky behavior.
- If enabled, lately fallback routing is only used when core is below assignment gates.

## Known Tradeoffs in This Pass
- Lately match discovery for other users uses profile taste vectors as a proxy (no per-user short-term vectors persisted yet).
- Recommendation candidate pool still depends on current feed retrieval behavior (`getVersePostsForSubaccount`).
- Timeline histories are snapshot-backed; no dedicated DB history table introduced in this pass.

## Future Hook Ready Points
- `v2` config block supports further ML-driven inference tuning.
- `details.sections` shape supports richer storytelling cards and seasonal wrapped views.
- Snapshot structure supports adding deeper prediction and compatibility features without breaking existing consumers.
