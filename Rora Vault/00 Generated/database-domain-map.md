---
source: generated
type: mechanical-map
status: implemented
generated_at: 2026-05-14T22:33:47.500Z
---
# Database Domain Map

Source: live production database via backend .env credentials. Table grouping is name-based and should be treated as a navigation map, not a substitute for domain ownership docs.

## Identity Auth Sessions

- call_sessions (13 columns)
- oauth_identities (6 columns)
- privileged_sessions (12 columns)
- session (3 columns)
- user_blocks (4 columns)
- user_case_notes (9 columns)
- user_connectors (15 columns)
- user_presence (6 columns)
- user_profiles (7 columns)
- user_verse_activity_events (7 columns)
- username_reservation_requests (17 columns)
- username_reservations (25 columns)
- verse_feed_user_profiles (8 columns)
- verse_user_settings (6 columns)
- verse_user_tag_weights (4 columns)
- verse_user_verse_stats (15 columns)

## Main Feed Content Social

- bug_report_comments (6 columns)
- content_reports (13 columns)
- feedback_responses (6 columns)
- feedback_submissions (11 columns)
- friend_content_seen (4 columns)
- notifications (11 columns)
- rora_comments (7 columns)
- rora_post_likes (4 columns)
- rora_post_shares (4 columns)
- rora_post_views (3 columns)
- rora_posts (26 columns)
- saved_content (12 columns)
- verse_feed_events (9 columns)
- verse_feed_impressions (6 columns)
- verse_feed_post_features (13 columns)
- verse_feed_score_tripwire (6 columns)
- verse_likes (3 columns)

## Messaging DMs Calls

- call_events (5 columns)
- call_participants (7 columns)
- call_webhook_events (7 columns)
- dm_members (4 columns)
- dm_messages (9 columns)
- dm_threads (10 columns)
- main_message_participants (4 columns)
- main_message_threads (6 columns)
- main_messages (7 columns)
- verse_chat_channel_reads (7 columns)
- verse_chat_channels (17 columns)
- verse_chat_memberships (5 columns)
- verse_chat_messages (11 columns)
- verse_chat_presence (4 columns)
- verse_chat_room_members (6 columns)
- verse_chat_rooms (9 columns)

## Moderation Reports Appeals

- appeal_events (6 columns)
- appeal_submissions (14 columns)
- bug_report_events (11 columns)
- bug_reports (21 columns)
- moderation_events (16 columns)
- moderation_policy_versions (7 columns)
- moderation_subject_state (19 columns)

## Other Live Tables

- agent_docs (6 columns)
- connector_activity (9 columns)
- friend_activity_events (6 columns)
- friends (4 columns)
- inbox_events (25 columns)
- rora (16 columns)

## Privilege Audit Emergency Settings

- platform_emergency_state (6 columns)
- privilege_audit_log (11 columns)
- privileged_accounts (13 columns)
- privileged_execution_intents (13 columns)
- privileged_ops_runs (17 columns)
- rora_main_settings (3 columns)
- system_settings (4 columns)

## Verse Engine Self-Verse

- rora_support_service_policies (7 columns)
- verse_activity_events (13 columns)
- verse_aesthetic_builder_runs (14 columns)
- verse_aesthetics_seed (17 columns)
- verse_board_items (7 columns)
- verse_boards (13 columns)
- verse_builder_feature_sources (30 columns)
- verse_canonical_similarity_snapshots (8 columns)
- verse_classification_tripwire (8 columns)
- verse_embedding_jobs (11 columns)
- verse_explore_engagement_tripwire (7 columns)
- verse_global_stats_daily (8 columns)
- verse_hub_events (7 columns)
- verse_invites (9 columns)
- verse_memberships (8 columns)
- verse_metadata (23 columns)
- verse_owner_audit_events (14 columns)
- verse_pair_stats_daily (6 columns)
- verse_search_history (14 columns)
- verse_seed_asset_events (8 columns)
- verse_seed_asset_features (13 columns)
- verse_seed_assets (31 columns)
- verse_seed_embedding_jobs (13 columns)
- verse_seed_fetch_state (13 columns)
- verse_settings (8 columns)
- verse_setup_tasks (4 columns)
- verse_sub_accounts (16 columns)
- verse_taste_update_tripwire (10 columns)
- verse_tracker_tripwire (12 columns)
- verses (12 columns)

## Waitlist Backer Fulfillment

- backer_claim_codes (19 columns)
- email_verification_codes (9 columns)
- pending_signups (11 columns)
- waitlist_signups (7 columns)

