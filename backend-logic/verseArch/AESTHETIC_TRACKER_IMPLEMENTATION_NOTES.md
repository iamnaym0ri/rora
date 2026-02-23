# Aesthetic Tracker: Implementation Notes (Calibration Pass Handoff)

## Inferred Schema Assumptions
- `verse_feed_user_profiles` stores per-subaccount taste state in `taste_vec` and optionally `taste_emb`.
- `verse_feed_events` contains interaction events keyed by `subaccount_id` + `verse_type`.
- `verse_aesthetics_seed` provides canonical/emergent aesthetic metadata (`seed_key`, `title`, `seed_tags`, `kind`, `is_active`).
- `verse_sub_accounts.acc_settings` is safe for lightweight cached tracker snapshot state.
- `verse_chat_messages` and `verse_chat_presence` route users by `channel_key`.

## Uncertain Areas (DB Verification Needed)
- Size limits and long-term retention tolerance for `acc_settings.aesthetic_tracker_history`.
- Whether all environments have `verse_boards.cover_image_url` populated consistently.
- Cardinality/performance behavior of `verse_feed_user_profiles` scans at production scale.
- Any existing DB indexes for `verse_feed_events(subaccount_id, verse_type, created_at)` and `verse_feed_user_profiles(verse_type, updated_at)`.

## Calibration Checks Recommended
- Validate `TRACKER_CONFIG.minReadyInteractions` and confidence gates against real user cohorts.
- Tune blend thresholds (`blendMinShare`, `blendMaxGapFromPrimary`) using qualitative profile reviews.
- Recalibrate distinctiveness normalization (currently population KNN fallback behavior).
- Verify social recommendation quality from cosine windows (`similar`, `nearby`, `contrast`) and adjust ranges.
- Stress-test stale background refresh behavior under chat polling load.

## Chat Routing Assumptions
- Global aliases (`aesthetics-global`, `aesthetic-global`, `global`, `${verseType}-global`) are mapped to tracker-driven channel keys.
- Assigned channel key format is `${verseType}-${primaryAestheticId}-global`.
- Fallback channel key is `${verseType}-global` for forming/low-confidence users.
- Sticky routing keeps prior assigned primary under low-confidence switches to reduce chat churn.

