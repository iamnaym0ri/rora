---
source: generated
type: mechanical-map
status: implemented
generated_at: 2026-05-14T22:33:47.500Z
---
# Database Schema

Source: live production database via backend .env credentials.

- Tables: 103
- Columns: 1056
- Constraints/relations rows: 1038

### agent_docs

| Column | Type | Nullable | Default |
|---|---|---:|---|
| id | bigint | NO | nextval('agent_docs_id_seq'::regclass) |
| doc_type | text | NO |  |
| doc_key | text | NO |  |
| content | text | NO |  |
| created_at | timestamp with time zone | NO | now() |
| updated_at | timestamp with time zone | NO | now() |

Constraints/relations:
- CHECK: 2200_135060_1_not_null
- CHECK: 2200_135060_2_not_null
- CHECK: 2200_135060_3_not_null
- CHECK: 2200_135060_4_not_null
- CHECK: 2200_135060_5_not_null
- CHECK: 2200_135060_6_not_null
- PRIMARY KEY: id -> agent_docs.id
- UNIQUE: doc_key -> agent_docs.doc_key

### appeal_events

| Column | Type | Nullable | Default |
|---|---|---:|---|
| id | uuid | NO | gen_random_uuid() |
| appeal_id | uuid | NO |  |
| event_type | text | NO |  |
| actor_account_id | uuid | YES |  |
| notes | text | YES |  |
| created_at | timestamp with time zone | NO | now() |

Constraints/relations:
- CHECK: 2200_112025_1_not_null
- CHECK: 2200_112025_2_not_null
- CHECK: 2200_112025_3_not_null
- CHECK: 2200_112025_6_not_null
- FOREIGN KEY: actor_account_id -> privileged_accounts.id
- FOREIGN KEY: appeal_id -> appeal_submissions.id
- PRIMARY KEY: id -> appeal_events.id

### appeal_submissions

| Column | Type | Nullable | Default |
|---|---|---:|---|
| id | uuid | NO | gen_random_uuid() |
| appellant_user_id | bigint | NO |  |
| appellant_subaccount_id | bigint | YES |  |
| subject_type | text | NO |  |
| subject_id | text | NO |  |
| original_decision | text | NO |  |
| original_reason_codes | jsonb | YES | '[]'::jsonb |
| appellant_statement | text | NO |  |
| status | text | NO | 'open'::text |
| reviewed_by | uuid | YES |  |
| review_notes | text | YES |  |
| created_at | timestamp with time zone | NO | now() |
| updated_at | timestamp with time zone | NO | now() |
| resolved_at | timestamp with time zone | YES |  |

Constraints/relations:
- CHECK: 2200_112004_12_not_null
- CHECK: 2200_112004_13_not_null
- CHECK: 2200_112004_1_not_null
- CHECK: 2200_112004_2_not_null
- CHECK: 2200_112004_4_not_null
- CHECK: 2200_112004_5_not_null
- CHECK: 2200_112004_6_not_null
- CHECK: 2200_112004_8_not_null
- CHECK: 2200_112004_9_not_null
- FOREIGN KEY: reviewed_by -> privileged_accounts.id
- PRIMARY KEY: id -> appeal_submissions.id

### backer_claim_codes

| Column | Type | Nullable | Default |
|---|---|---:|---|
| id | bigint | NO | nextval('backer_claim_codes_id_seq'::regclass) |
| code_hash | text | NO |  |
| code_prefix | text | YES |  |
| code_last4 | text | YES |  |
| badge_tier | text | NO | 'kickstarter_gradient'::text |
| grant_source | text | NO | 'kickstarter_code_v1'::text |
| status | text | NO | 'active'::text |
| claimed_by_user_id | bigint | YES |  |
| claimed_at | timestamp with time zone | YES |  |
| reserved_for_signup_token | text | YES |  |
| reserved_at | timestamp with time zone | YES |  |
| reservation_expires_at | timestamp with time zone | YES |  |
| issued_to_email | text | YES |  |
| issued_to_kickstarter_backer_id | text | YES |  |
| metadata | jsonb | NO | '{}'::jsonb |
| revoked_at | timestamp with time zone | YES |  |
| revoke_reason | text | YES |  |
| created_at | timestamp with time zone | NO | now() |
| updated_at | timestamp with time zone | NO | now() |

Constraints/relations:
- CHECK: 2200_140594_15_not_null
- CHECK: 2200_140594_18_not_null
- CHECK: 2200_140594_19_not_null
- CHECK: 2200_140594_1_not_null
- CHECK: 2200_140594_2_not_null
- CHECK: 2200_140594_5_not_null
- CHECK: 2200_140594_6_not_null
- CHECK: 2200_140594_7_not_null
- CHECK: backer_claim_codes_status_check -> backer_claim_codes.status
- PRIMARY KEY: id -> backer_claim_codes.id
- UNIQUE: code_hash -> backer_claim_codes.code_hash

### bug_report_comments

| Column | Type | Nullable | Default |
|---|---|---:|---|
| id | uuid | NO | gen_random_uuid() |
| bug_report_id | uuid | NO |  |
| author_account_id | uuid | NO |  |
| body | text | NO |  |
| created_at | timestamp with time zone | NO | now() |
| edited_at | timestamp with time zone | YES |  |

Constraints/relations:
- CHECK: 2200_111944_1_not_null
- CHECK: 2200_111944_2_not_null
- CHECK: 2200_111944_3_not_null
- CHECK: 2200_111944_4_not_null
- CHECK: 2200_111944_5_not_null
- FOREIGN KEY: author_account_id -> privileged_accounts.id
- FOREIGN KEY: bug_report_id -> bug_reports.id
- PRIMARY KEY: id -> bug_report_comments.id

### bug_report_events

| Column | Type | Nullable | Default |
|---|---|---:|---|
| id | uuid | NO | gen_random_uuid() |
| bug_report_id | uuid | NO |  |
| event_type | text | NO |  |
| actor_type | text | NO | 'system'::text |
| actor_id | text | YES |  |
| previous_status | text | YES |  |
| new_status | text | YES |  |
| previous_severity | text | YES |  |
| new_severity | text | YES |  |
| notes | text | YES |  |
| created_at | timestamp with time zone | NO | now() |

Constraints/relations:
- CHECK: 2200_111928_11_not_null
- CHECK: 2200_111928_1_not_null
- CHECK: 2200_111928_2_not_null
- CHECK: 2200_111928_3_not_null
- CHECK: 2200_111928_4_not_null
- FOREIGN KEY: bug_report_id -> bug_reports.id
- PRIMARY KEY: id -> bug_report_events.id

### bug_reports

| Column | Type | Nullable | Default |
|---|---|---:|---|
| id | uuid | NO | gen_random_uuid() |
| reporter_user_id | bigint | YES |  |
| reporter_account_id | uuid | YES |  |
| title | text | NO |  |
| description | text | NO |  |
| category | text | NO |  |
| severity_level | text | NO | 'minor'::text |
| severity_override_by | uuid | YES |  |
| severity_override_at | timestamp with time zone | YES |  |
| steps_to_reproduce | text | YES |  |
| affected_area | text | YES |  |
| verse_type | text | YES |  |
| origin_architecture | text | YES |  |
| status | text | NO | 'open'::text |
| assigned_to | uuid | YES |  |
| resolved_by | uuid | YES |  |
| resolution_notes | text | YES |  |
| attachments | jsonb | YES |  |
| created_at | timestamp with time zone | NO | now() |
| updated_at | timestamp with time zone | NO | now() |
| resolved_at | timestamp with time zone | YES |  |

Constraints/relations:
- CHECK: 2200_111892_14_not_null
- CHECK: 2200_111892_19_not_null
- CHECK: 2200_111892_1_not_null
- CHECK: 2200_111892_20_not_null
- CHECK: 2200_111892_4_not_null
- CHECK: 2200_111892_5_not_null
- CHECK: 2200_111892_6_not_null
- CHECK: 2200_111892_7_not_null
- FOREIGN KEY: assigned_to -> privileged_accounts.id
- FOREIGN KEY: reporter_account_id -> privileged_accounts.id
- FOREIGN KEY: resolved_by -> privileged_accounts.id
- FOREIGN KEY: severity_override_by -> privileged_accounts.id
- PRIMARY KEY: id -> bug_reports.id

### call_events

| Column | Type | Nullable | Default |
|---|---|---:|---|
| id | bigint | NO |  |
| session_id | bigint | NO |  |
| event_type | text | NO |  |
| payload | jsonb | YES | '{}'::jsonb |
| created_at | timestamp with time zone | NO | now() |

Constraints/relations:
- CHECK: 2200_99972_1_not_null
- CHECK: 2200_99972_2_not_null
- CHECK: 2200_99972_3_not_null
- CHECK: 2200_99972_5_not_null
- FOREIGN KEY: session_id -> call_sessions.id
- PRIMARY KEY: id -> call_events.id

### call_participants

| Column | Type | Nullable | Default |
|---|---|---:|---|
| id | bigint | NO |  |
| session_id | bigint | NO |  |
| user_id | bigint | YES |  |
| subaccount_id | bigint | YES |  |
| role | text | NO | 'participant'::text |
| joined_at | timestamp with time zone | NO | now() |
| left_at | timestamp with time zone | YES |  |

Constraints/relations:
- CHECK: 2200_99955_1_not_null
- CHECK: 2200_99955_2_not_null
- CHECK: 2200_99955_5_not_null
- CHECK: 2200_99955_6_not_null
- CHECK: call_participants_identity -> call_participants.user_id
- CHECK: call_participants_identity -> call_participants.subaccount_id
- CHECK: call_participants_role_check -> call_participants.role
- FOREIGN KEY: session_id -> call_sessions.id
- PRIMARY KEY: id -> call_participants.id

### call_sessions

| Column | Type | Nullable | Default |
|---|---|---:|---|
| id | bigint | NO |  |
| creator_user_id | bigint | YES |  |
| scope | text | NO |  |
| verse_key | text | YES |  |
| thread_id | text | YES |  |
| mode | text | NO | 'vc'::text |
| status | text | NO | 'waiting'::text |
| provider | text | YES |  |
| provider_room_id | text | YES |  |
| max_participants | integer | YES | 25 |
| created_at | timestamp with time zone | NO | now() |
| ended_at | timestamp with time zone | YES |  |
| creator_subaccount_id | bigint | YES |  |

Constraints/relations:
- CHECK: 2200_99940_11_not_null
- CHECK: 2200_99940_1_not_null
- CHECK: 2200_99940_3_not_null
- CHECK: 2200_99940_6_not_null
- CHECK: 2200_99940_7_not_null
- CHECK: call_sessions_mode_check -> call_sessions.mode
- CHECK: call_sessions_scope_check -> call_sessions.scope
- CHECK: call_sessions_status_check -> call_sessions.status
- PRIMARY KEY: id -> call_sessions.id

### call_webhook_events

| Column | Type | Nullable | Default |
|---|---|---:|---|
| id | bigint | NO |  |
| provider | text | NO |  |
| event_id | text | NO |  |
| event_type | text | NO |  |
| payload | jsonb | YES | '{}'::jsonb |
| processed | boolean | NO | false |
| created_at | timestamp with time zone | NO | now() |

Constraints/relations:
- CHECK: 2200_99987_1_not_null
- CHECK: 2200_99987_2_not_null
- CHECK: 2200_99987_3_not_null
- CHECK: 2200_99987_4_not_null
- CHECK: 2200_99987_6_not_null
- CHECK: 2200_99987_7_not_null
- PRIMARY KEY: id -> call_webhook_events.id
- UNIQUE: event_id -> call_webhook_events.provider
- UNIQUE: event_id -> call_webhook_events.event_id
- UNIQUE: provider -> call_webhook_events.provider
- UNIQUE: provider -> call_webhook_events.event_id

### connector_activity

| Column | Type | Nullable | Default |
|---|---|---:|---|
| id | bigint | NO | nextval('connector_activity_id_seq'::regclass) |
| user_id | bigint | NO |  |
| connector_type | text | NO |  |
| connector_key | text | NO |  |
| activity_type | text | NO |  |
| summary | text | YES |  |
| detail | jsonb | YES | '{}'::jsonb |
| occurred_at | timestamp with time zone | YES | now() |
| created_at | timestamp with time zone | YES | now() |

Constraints/relations:
- CHECK: 2200_95349_1_not_null
- CHECK: 2200_95349_2_not_null
- CHECK: 2200_95349_3_not_null
- CHECK: 2200_95349_4_not_null
- CHECK: 2200_95349_5_not_null
- FOREIGN KEY: user_id -> rora.id
- PRIMARY KEY: id -> connector_activity.id

### content_reports

| Column | Type | Nullable | Default |
|---|---|---:|---|
| id | uuid | NO | gen_random_uuid() |
| reporter_user_id | bigint | NO |  |
| reporter_subaccount_id | bigint | YES |  |
| subject_type | text | NO |  |
| subject_id | text | NO |  |
| origin_architecture | text | NO |  |
| verse_type | text | YES |  |
| reason_code | text | NO |  |
| details | text | YES |  |
| status | text | NO | 'open'::text |
| resolved_by | uuid | YES |  |
| created_at | timestamp with time zone | NO | now() |
| resolved_at | timestamp with time zone | YES |  |

Constraints/relations:
- CHECK: 2200_111816_10_not_null
- CHECK: 2200_111816_12_not_null
- CHECK: 2200_111816_1_not_null
- CHECK: 2200_111816_2_not_null
- CHECK: 2200_111816_4_not_null
- CHECK: 2200_111816_5_not_null
- CHECK: 2200_111816_6_not_null
- CHECK: 2200_111816_8_not_null
- CHECK: content_reports_origin_architecture_check -> content_reports.origin_architecture
- CHECK: content_reports_reason_code_check -> content_reports.reason_code
- CHECK: content_reports_status_check -> content_reports.status
- CHECK: content_reports_subject_type_check -> content_reports.subject_type
- FOREIGN KEY: resolved_by -> privileged_accounts.id
- PRIMARY KEY: id -> content_reports.id

### dm_members

| Column | Type | Nullable | Default |
|---|---|---:|---|
| thread_id | uuid | NO |  |
| subaccount_id | bigint | NO |  |
| joined_at | timestamp with time zone | NO | now() |
| last_read_at | timestamp with time zone | YES |  |

Constraints/relations:
- CHECK: 2200_41366_1_not_null
- CHECK: 2200_41366_2_not_null
- CHECK: 2200_41366_3_not_null
- FOREIGN KEY: subaccount_id -> verse_sub_accounts.id
- FOREIGN KEY: thread_id -> dm_threads.id
- PRIMARY KEY: subaccount_id -> dm_members.subaccount_id
- PRIMARY KEY: subaccount_id -> dm_members.thread_id
- PRIMARY KEY: thread_id -> dm_members.thread_id
- PRIMARY KEY: thread_id -> dm_members.subaccount_id

### dm_messages

| Column | Type | Nullable | Default |
|---|---|---:|---|
| id | uuid | NO | gen_random_uuid() |
| thread_id | uuid | NO |  |
| sender_subaccount_id | bigint | NO |  |
| content | text | YES |  |
| media_url | text | YES |  |
| media_type | text | YES |  |
| reply_to_message_id | uuid | YES |  |
| created_at | timestamp with time zone | NO | now() |
| attachments | jsonb | YES |  |

Constraints/relations:
- CHECK: 2200_41383_1_not_null
- CHECK: 2200_41383_2_not_null
- CHECK: 2200_41383_3_not_null
- CHECK: 2200_41383_8_not_null
- FOREIGN KEY: reply_to_message_id -> dm_messages.id
- FOREIGN KEY: sender_subaccount_id -> verse_sub_accounts.id
- FOREIGN KEY: thread_id -> dm_threads.id
- PRIMARY KEY: id -> dm_messages.id

### dm_threads

| Column | Type | Nullable | Default |
|---|---|---:|---|
| id | uuid | NO | gen_random_uuid() |
| verse_type | text | NO |  |
| is_group | boolean | NO | false |
| title | text | YES |  |
| created_by_subaccount_id | bigint | NO |  |
| created_at | timestamp with time zone | NO | now() |
| updated_at | timestamp with time zone | NO | now() |
| last_message_text | text | YES |  |
| last_message_at | timestamp with time zone | YES |  |
| last_sender_subaccount_id | bigint | YES |  |

Constraints/relations:
- CHECK: 2200_41343_1_not_null
- CHECK: 2200_41343_2_not_null
- CHECK: 2200_41343_3_not_null
- CHECK: 2200_41343_5_not_null
- CHECK: 2200_41343_6_not_null
- CHECK: 2200_41343_7_not_null
- FOREIGN KEY: created_by_subaccount_id -> verse_sub_accounts.id
- FOREIGN KEY: last_sender_subaccount_id -> verse_sub_accounts.id
- PRIMARY KEY: id -> dm_threads.id

### email_verification_codes

| Column | Type | Nullable | Default |
|---|---|---:|---|
| id | bigint | NO | nextval('email_verification_codes_id_seq'::regclass) |
| email | text | NO |  |
| purpose | text | NO |  |
| code_hash | text | NO |  |
| attempts | integer | NO | 0 |
| max_attempts | integer | NO | 8 |
| expires_at | timestamp with time zone | NO |  |
| consumed_at | timestamp with time zone | YES |  |
| created_at | timestamp with time zone | NO | now() |

Constraints/relations:
- CHECK: 2200_105894_1_not_null
- CHECK: 2200_105894_2_not_null
- CHECK: 2200_105894_3_not_null
- CHECK: 2200_105894_4_not_null
- CHECK: 2200_105894_5_not_null
- CHECK: 2200_105894_6_not_null
- CHECK: 2200_105894_7_not_null
- CHECK: 2200_105894_9_not_null
- PRIMARY KEY: id -> email_verification_codes.id

### feedback_responses

| Column | Type | Nullable | Default |
|---|---|---:|---|
| id | uuid | NO | gen_random_uuid() |
| feedback_id | uuid | NO |  |
| responder_account_id | uuid | NO |  |
| body | text | NO |  |
| is_internal | boolean | NO | false |
| created_at | timestamp with time zone | NO | now() |

Constraints/relations:
- CHECK: 2200_111983_1_not_null
- CHECK: 2200_111983_2_not_null
- CHECK: 2200_111983_3_not_null
- CHECK: 2200_111983_4_not_null
- CHECK: 2200_111983_5_not_null
- CHECK: 2200_111983_6_not_null
- FOREIGN KEY: feedback_id -> feedback_submissions.id
- FOREIGN KEY: responder_account_id -> privileged_accounts.id
- PRIMARY KEY: id -> feedback_responses.id

### feedback_submissions

| Column | Type | Nullable | Default |
|---|---|---:|---|
| id | uuid | NO | gen_random_uuid() |
| reporter_user_id | bigint | NO |  |
| category | text | NO |  |
| subject | text | NO |  |
| body | text | NO |  |
| verse_type | text | YES |  |
| origin_architecture | text | YES |  |
| status | text | NO | 'open'::text |
| assigned_to | uuid | YES |  |
| created_at | timestamp with time zone | NO | now() |
| updated_at | timestamp with time zone | NO | now() |

Constraints/relations:
- CHECK: 2200_111964_10_not_null
- CHECK: 2200_111964_11_not_null
- CHECK: 2200_111964_1_not_null
- CHECK: 2200_111964_2_not_null
- CHECK: 2200_111964_3_not_null
- CHECK: 2200_111964_4_not_null
- CHECK: 2200_111964_5_not_null
- CHECK: 2200_111964_8_not_null
- FOREIGN KEY: assigned_to -> privileged_accounts.id
- PRIMARY KEY: id -> feedback_submissions.id

### friend_activity_events

| Column | Type | Nullable | Default |
|---|---|---:|---|
| id | bigint | NO | nextval('friend_activity_events_id_seq'::regclass) |
| friend_user_id | bigint | NO |  |
| actor_user_id | bigint | NO |  |
| event_type | text | NO |  |
| payload | jsonb | YES | '{}'::jsonb |
| created_at | timestamp with time zone | YES | now() |

Constraints/relations:
- CHECK: 2200_103581_1_not_null
- CHECK: 2200_103581_2_not_null
- CHECK: 2200_103581_3_not_null
- CHECK: 2200_103581_4_not_null
- CHECK: friend_activity_events_event_type_check -> friend_activity_events.event_type
- PRIMARY KEY: id -> friend_activity_events.id

### friend_content_seen

| Column | Type | Nullable | Default |
|---|---|---:|---|
| user_id | bigint | NO |  |
| friend_id | bigint | NO |  |
| last_seen_post_id | bigint | YES |  |
| last_seen_at | timestamp with time zone | YES | now() |

Constraints/relations:
- CHECK: 2200_95391_1_not_null
- CHECK: 2200_95391_2_not_null
- FOREIGN KEY: friend_id -> rora.id
- FOREIGN KEY: user_id -> rora.id
- PRIMARY KEY: friend_id -> friend_content_seen.friend_id
- PRIMARY KEY: user_id -> friend_content_seen.friend_id
- PRIMARY KEY: user_id -> friend_content_seen.user_id
- PRIMARY KEY: friend_id -> friend_content_seen.user_id

### friends

| Column | Type | Nullable | Default |
|---|---|---:|---|
| id | integer | NO | nextval('friends_id_seq'::regclass) |
| user_id | integer | NO |  |
| friend_id | integer | NO |  |
| created_at | timestamp without time zone | YES | CURRENT_TIMESTAMP |

Constraints/relations:
- CHECK: 2200_17484_1_not_null
- CHECK: 2200_17484_2_not_null
- CHECK: 2200_17484_3_not_null
- FOREIGN KEY: friend_id -> rora.id
- FOREIGN KEY: user_id -> rora.id
- PRIMARY KEY: id -> friends.id
- UNIQUE: user_id -> friends.friend_id
- UNIQUE: friend_id -> friends.user_id
- UNIQUE: friend_id -> friends.friend_id
- UNIQUE: user_id -> friends.user_id

### inbox_events

| Column | Type | Nullable | Default |
|---|---|---:|---|
| id | bigint | NO | nextval('inbox_events_id_seq'::regclass) |
| user_id | integer | NO |  |
| actor_id | integer | YES |  |
| event_type | text | NO |  |
| status | text | NO | 'unread'::text |
| message | text | YES |  |
| resolved_message | text | YES |  |
| target_type | text | YES |  |
| target_id | text | YES |  |
| parent_type | text | YES |  |
| parent_id | text | YES |  |
| nav_target | jsonb | YES | '{}'::jsonb |
| actor_username | text | YES |  |
| actor_pfp | text | YES |  |
| actor_display_name | text | YES |  |
| action_payload | jsonb | YES | '{}'::jsonb |
| idempotency_key | text | YES |  |
| created_at | timestamp with time zone | YES | now() |
| read_at | timestamp with time zone | YES |  |
| resolved_at | timestamp with time zone | YES |  |
| bucket | text | YES | 'social'::text |
| source_domain | text | YES | 'main'::text |
| group_key | text | YES |  |
| body_preview | text | YES |  |
| focus_target | jsonb | YES | '{}'::jsonb |

Constraints/relations:
- CHECK: 2200_98756_1_not_null
- CHECK: 2200_98756_2_not_null
- CHECK: 2200_98756_4_not_null
- CHECK: 2200_98756_5_not_null
- CHECK: inbox_events_event_type_check -> inbox_events.event_type
- CHECK: inbox_events_valid_event_type -> inbox_events.event_type
- CHECK: inbox_events_valid_status -> inbox_events.status
- PRIMARY KEY: id -> inbox_events.id

### main_message_participants

| Column | Type | Nullable | Default |
|---|---|---:|---|
| thread_id | bigint | NO |  |
| user_id | bigint | NO |  |
| joined_at | timestamp with time zone | NO | now() |
| last_read_at | timestamp with time zone | NO | now() |

Constraints/relations:
- CHECK: 2200_94106_1_not_null
- CHECK: 2200_94106_2_not_null
- CHECK: 2200_94106_3_not_null
- CHECK: 2200_94106_4_not_null
- FOREIGN KEY: thread_id -> main_message_threads.id
- FOREIGN KEY: user_id -> rora.id
- PRIMARY KEY: user_id -> main_message_participants.user_id
- PRIMARY KEY: thread_id -> main_message_participants.thread_id
- PRIMARY KEY: user_id -> main_message_participants.thread_id
- PRIMARY KEY: thread_id -> main_message_participants.user_id

### main_message_threads

| Column | Type | Nullable | Default |
|---|---|---:|---|
| id | bigint | NO |  |
| kind | text | NO | 'dm'::text |
| title | text | YES |  |
| meta | jsonb | NO | '{}'::jsonb |
| created_at | timestamp with time zone | NO | now() |
| updated_at | timestamp with time zone | NO | now() |

Constraints/relations:
- CHECK: 2200_94094_1_not_null
- CHECK: 2200_94094_2_not_null
- CHECK: 2200_94094_4_not_null
- CHECK: 2200_94094_5_not_null
- CHECK: 2200_94094_6_not_null
- CHECK: main_message_threads_kind_check -> main_message_threads.kind
- PRIMARY KEY: id -> main_message_threads.id

### main_messages

| Column | Type | Nullable | Default |
|---|---|---:|---|
| id | bigint | NO |  |
| thread_id | bigint | NO |  |
| sender_id | bigint | NO |  |
| body | text | NO | ''::text |
| meta | jsonb | NO | '{}'::jsonb |
| created_at | timestamp with time zone | NO | now() |
| attachments | jsonb | YES |  |

Constraints/relations:
- CHECK: 2200_94125_1_not_null
- CHECK: 2200_94125_2_not_null
- CHECK: 2200_94125_3_not_null
- CHECK: 2200_94125_4_not_null
- CHECK: 2200_94125_5_not_null
- CHECK: 2200_94125_6_not_null
- FOREIGN KEY: sender_id -> rora.id
- FOREIGN KEY: thread_id -> main_message_threads.id
- PRIMARY KEY: id -> main_messages.id

### moderation_events

| Column | Type | Nullable | Default |
|---|---|---:|---|
| id | uuid | NO | gen_random_uuid() |
| subject_type | text | NO |  |
| subject_id | text | NO |  |
| event_type | text | NO |  |
| actor_type | text | NO |  |
| actor_id | text | YES |  |
| previous_state | jsonb | YES |  |
| new_state | jsonb | YES |  |
| reason_codes | jsonb | YES | '[]'::jsonb |
| ip_address | text | YES |  |
| session_id | text | YES |  |
| policy_version | uuid | YES |  |
| created_at | timestamp with time zone | NO | now() |
| verdict_sequence | integer | YES |  |
| was_overturned | boolean | YES | false |
| overturned_by_event_id | bigint | YES |  |

Constraints/relations:
- CHECK: 2200_111838_13_not_null
- CHECK: 2200_111838_1_not_null
- CHECK: 2200_111838_2_not_null
- CHECK: 2200_111838_3_not_null
- CHECK: 2200_111838_4_not_null
- CHECK: 2200_111838_5_not_null
- CHECK: moderation_events_actor_type_check -> moderation_events.actor_type
- CHECK: moderation_events_event_type_check -> moderation_events.event_type
- FOREIGN KEY: policy_version -> moderation_policy_versions.id
- PRIMARY KEY: id -> moderation_events.id

### moderation_policy_versions

| Column | Type | Nullable | Default |
|---|---|---:|---|
| id | uuid | NO | gen_random_uuid() |
| version | text | NO |  |
| policy_config | jsonb | NO | '{}'::jsonb |
| created_by | uuid | YES |  |
| is_active | boolean | NO | false |
| created_at | timestamp with time zone | NO | now() |
| activated_at | timestamp with time zone | YES |  |

Constraints/relations:
- CHECK: 2200_111764_1_not_null
- CHECK: 2200_111764_2_not_null
- CHECK: 2200_111764_3_not_null
- CHECK: 2200_111764_5_not_null
- CHECK: 2200_111764_6_not_null
- FOREIGN KEY: created_by -> privileged_accounts.id
- PRIMARY KEY: id -> moderation_policy_versions.id
- UNIQUE: version -> moderation_policy_versions.version

### moderation_subject_state

| Column | Type | Nullable | Default |
|---|---|---:|---|
| id | uuid | NO | gen_random_uuid() |
| subject_type | text | NO |  |
| subject_id | text | NO |  |
| origin_architecture | text | NO |  |
| verse_type | text | YES |  |
| owner_user_id | bigint | YES |  |
| owner_subaccount_id | bigint | YES |  |
| visibility_state | text | NO | 'visible'::text |
| decision_state | text | NO | 'clean'::text |
| reason_codes | jsonb | YES | '[]'::jsonb |
| confidence_scores | jsonb | YES | '{}'::jsonb |
| policy_version | uuid | YES |  |
| actioned_by | uuid | YES |  |
| created_at | timestamp with time zone | NO | now() |
| updated_at | timestamp with time zone | NO | now() |
| assigned_to | uuid | YES |  |
| owner_notified_at | timestamp with time zone | YES |  |
| notification_type | text | YES |  |
| metadata | jsonb | YES | '{}'::jsonb |

Constraints/relations:
- CHECK: 2200_111783_14_not_null
- CHECK: 2200_111783_15_not_null
- CHECK: 2200_111783_1_not_null
- CHECK: 2200_111783_2_not_null
- CHECK: 2200_111783_3_not_null
- CHECK: 2200_111783_4_not_null
- CHECK: 2200_111783_8_not_null
- CHECK: 2200_111783_9_not_null
- CHECK: moderation_subject_state_decision_state_check -> moderation_subject_state.decision_state
- CHECK: moderation_subject_state_origin_architecture_check -> moderation_subject_state.origin_architecture
- CHECK: moderation_subject_state_subject_type_check -> moderation_subject_state.subject_type
- CHECK: moderation_subject_state_visibility_state_check -> moderation_subject_state.visibility_state
- FOREIGN KEY: actioned_by -> privileged_accounts.id
- FOREIGN KEY: assigned_to -> privileged_accounts.id
- FOREIGN KEY: policy_version -> moderation_policy_versions.id
- PRIMARY KEY: id -> moderation_subject_state.id

### notifications

| Column | Type | Nullable | Default |
|---|---|---:|---|
| id | integer | NO | nextval('notifications_id_seq'::regclass) |
| user_id | integer | NO |  |
| sender_id | integer | YES |  |
| type | character varying | YES |  |
| message | text | YES |  |
| link | text | YES |  |
| seen | boolean | YES | false |
| created_at | timestamp without time zone | YES | CURRENT_TIMESTAMP |
| pfp | text | YES |  |
| senders_notification | boolean | YES | false |
| friend_status | character varying | YES |  |

Constraints/relations:
- CHECK: 2200_17489_1_not_null
- CHECK: 2200_17489_2_not_null
- CHECK: friend_status_check -> notifications.type
- CHECK: friend_status_check -> notifications.friend_status
- PRIMARY KEY: id -> notifications.id

### oauth_identities

| Column | Type | Nullable | Default |
|---|---|---:|---|
| id | bigint | NO | nextval('oauth_identities_id_seq'::regclass) |
| user_id | bigint | NO |  |
| provider | text | NO |  |
| provider_user_id | text | NO |  |
| email | text | YES |  |
| created_at | timestamp with time zone | NO | now() |

Constraints/relations:
- CHECK: 2200_105875_1_not_null
- CHECK: 2200_105875_2_not_null
- CHECK: 2200_105875_3_not_null
- CHECK: 2200_105875_4_not_null
- CHECK: 2200_105875_6_not_null
- FOREIGN KEY: user_id -> rora.id
- PRIMARY KEY: id -> oauth_identities.id
- UNIQUE: provider -> oauth_identities.provider_user_id
- UNIQUE: provider_user_id -> oauth_identities.provider_user_id
- UNIQUE: provider_user_id -> oauth_identities.provider
- UNIQUE: provider -> oauth_identities.provider
- UNIQUE: provider -> oauth_identities.user_id
- UNIQUE: user_id -> oauth_identities.user_id
- UNIQUE: user_id -> oauth_identities.provider
- UNIQUE: provider -> oauth_identities.provider

### pending_signups

| Column | Type | Nullable | Default |
|---|---|---:|---|
| token | uuid | NO | gen_random_uuid() |
| flow | text | NO |  |
| email | text | NO |  |
| password_hash | text | YES |  |
| provider | text | YES |  |
| provider_user_id | text | YES |  |
| provider_email_verified | boolean | NO | false |
| email_verified | boolean | NO | false |
| name | text | YES |  |
| created_at | timestamp with time zone | NO | now() |
| expires_at | timestamp with time zone | NO | (now() + '00:30:00'::interval) |

Constraints/relations:
- CHECK: 2200_105906_10_not_null
- CHECK: 2200_105906_11_not_null
- CHECK: 2200_105906_1_not_null
- CHECK: 2200_105906_2_not_null
- CHECK: 2200_105906_3_not_null
- CHECK: 2200_105906_7_not_null
- CHECK: 2200_105906_8_not_null
- PRIMARY KEY: token -> pending_signups.token

### platform_emergency_state

| Column | Type | Nullable | Default |
|---|---|---:|---|
| id | integer | NO | 1 |
| state | text | NO | 'normal'::text |
| activated_by | uuid | YES |  |
| activated_at | timestamp with time zone | YES |  |
| message | text | YES |  |
| updated_at | timestamp with time zone | NO | now() |

Constraints/relations:
- CHECK: 2200_111857_1_not_null
- CHECK: 2200_111857_2_not_null
- CHECK: 2200_111857_6_not_null
- CHECK: platform_emergency_state_id_check -> platform_emergency_state.id
- CHECK: platform_emergency_state_state_check -> platform_emergency_state.state
- FOREIGN KEY: activated_by -> privileged_accounts.id
- PRIMARY KEY: id -> platform_emergency_state.id

### privilege_audit_log

| Column | Type | Nullable | Default |
|---|---|---:|---|
| id | uuid | NO | gen_random_uuid() |
| actor_account_id | uuid | NO |  |
| actor_tier | text | NO |  |
| action_type | text | NO |  |
| target_type | text | YES |  |
| target_id | text | YES |  |
| payload | jsonb | YES | '{}'::jsonb |
| ip_address | text | YES |  |
| session_id | uuid | YES |  |
| step_up_verified | boolean | NO | false |
| created_at | timestamp with time zone | NO | now() |

Constraints/relations:
- CHECK: 2200_111739_10_not_null
- CHECK: 2200_111739_11_not_null
- CHECK: 2200_111739_1_not_null
- CHECK: 2200_111739_2_not_null
- CHECK: 2200_111739_3_not_null
- CHECK: 2200_111739_4_not_null
- CHECK: privilege_audit_log_target_type_check -> privilege_audit_log.target_type
- FOREIGN KEY: actor_account_id -> privileged_accounts.id
- FOREIGN KEY: session_id -> privileged_sessions.id
- PRIMARY KEY: id -> privilege_audit_log.id

### privileged_accounts

| Column | Type | Nullable | Default |
|---|---|---:|---|
| id | uuid | NO | gen_random_uuid() |
| username | text | NO |  |
| password_hash | text | NO |  |
| totp_secret | text | NO |  |
| tier | text | NO |  |
| status | text | NO | 'active'::text |
| linked_user_id | bigint | YES |  |
| ip_allowlist | jsonb | YES | '[]'::jsonb |
| promoted_by | uuid | YES |  |
| created_at | timestamp with time zone | NO | now() |
| last_login_at | timestamp with time zone | YES |  |
| revoked_at | timestamp with time zone | YES |  |
| revoked_by | uuid | YES |  |

Constraints/relations:
- CHECK: 2200_111694_10_not_null
- CHECK: 2200_111694_1_not_null
- CHECK: 2200_111694_2_not_null
- CHECK: 2200_111694_3_not_null
- CHECK: 2200_111694_4_not_null
- CHECK: 2200_111694_5_not_null
- CHECK: 2200_111694_6_not_null
- CHECK: privileged_accounts_status_check -> privileged_accounts.status
- CHECK: privileged_accounts_tier_check -> privileged_accounts.tier
- FOREIGN KEY: promoted_by -> privileged_accounts.id
- FOREIGN KEY: revoked_by -> privileged_accounts.id
- PRIMARY KEY: id -> privileged_accounts.id
- UNIQUE: username -> privileged_accounts.username

### privileged_execution_intents

| Column | Type | Nullable | Default |
|---|---|---:|---|
| id | bigint | NO | nextval('privileged_execution_intents_id_seq'::regclass) |
| intent_token_hash | text | NO |  |
| action_key | text | NO |  |
| target_type | text | YES |  |
| target_id | text | YES |  |
| scope_hash | text | NO |  |
| preview_fingerprint | text | YES |  |
| issued_by_account_id | uuid | NO |  |
| issued_by_session_id | uuid | NO |  |
| issued_at | timestamp with time zone | NO | now() |
| expires_at | timestamp with time zone | NO |  |
| consumed_at | timestamp with time zone | YES |  |
| consumed_by_run_id | bigint | YES |  |

Constraints/relations:
- CHECK: 2200_147067_10_not_null
- CHECK: 2200_147067_11_not_null
- CHECK: 2200_147067_1_not_null
- CHECK: 2200_147067_2_not_null
- CHECK: 2200_147067_3_not_null
- CHECK: 2200_147067_6_not_null
- CHECK: 2200_147067_8_not_null
- CHECK: 2200_147067_9_not_null
- FOREIGN KEY: issued_by_account_id -> privileged_accounts.id
- FOREIGN KEY: issued_by_session_id -> privileged_sessions.id
- PRIMARY KEY: id -> privileged_execution_intents.id
- UNIQUE: intent_token_hash -> privileged_execution_intents.intent_token_hash

### privileged_ops_runs

| Column | Type | Nullable | Default |
|---|---|---:|---|
| id | bigint | NO | nextval('privileged_ops_runs_id_seq'::regclass) |
| command_key | text | NO |  |
| actor_account_id | uuid | NO |  |
| actor_tier | text | NO |  |
| scope | jsonb | NO | '{}'::jsonb |
| scope_hash | text | NO |  |
| preview_fingerprint | text | YES |  |
| intent_id | bigint | YES |  |
| dry_run | boolean | NO | false |
| started_at | timestamp with time zone | NO | now() |
| completed_at | timestamp with time zone | YES |  |
| status | text | NO | 'running'::text |
| summary | jsonb | YES |  |
| error | jsonb | YES |  |
| ip_address | text | YES |  |
| session_id | uuid | YES |  |
| correlation_id | text | YES |  |

Constraints/relations:
- CHECK: 2200_147092_10_not_null
- CHECK: 2200_147092_12_not_null
- CHECK: 2200_147092_1_not_null
- CHECK: 2200_147092_2_not_null
- CHECK: 2200_147092_3_not_null
- CHECK: 2200_147092_4_not_null
- CHECK: 2200_147092_5_not_null
- CHECK: 2200_147092_6_not_null
- CHECK: 2200_147092_9_not_null
- FOREIGN KEY: actor_account_id -> privileged_accounts.id
- FOREIGN KEY: intent_id -> privileged_execution_intents.id
- PRIMARY KEY: id -> privileged_ops_runs.id

### privileged_sessions

| Column | Type | Nullable | Default |
|---|---|---:|---|
| id | uuid | NO | gen_random_uuid() |
| account_id | uuid | NO |  |
| session_token_hash | text | NO |  |
| tier_at_creation | text | NO |  |
| ip_address | text | YES |  |
| user_agent | text | YES |  |
| created_at | timestamp with time zone | NO | now() |
| last_activity_at | timestamp with time zone | NO | now() |
| expires_at | timestamp with time zone | NO |  |
| invalidated_at | timestamp with time zone | YES |  |
| step_up_token_hash | text | YES |  |
| step_up_expires_at | timestamp with time zone | YES |  |

Constraints/relations:
- CHECK: 2200_111721_1_not_null
- CHECK: 2200_111721_2_not_null
- CHECK: 2200_111721_3_not_null
- CHECK: 2200_111721_4_not_null
- CHECK: 2200_111721_7_not_null
- CHECK: 2200_111721_8_not_null
- CHECK: 2200_111721_9_not_null
- CHECK: privileged_sessions_tier_at_creation_check -> privileged_sessions.tier_at_creation
- FOREIGN KEY: account_id -> privileged_accounts.id
- PRIMARY KEY: id -> privileged_sessions.id

### rora

| Column | Type | Nullable | Default |
|---|---|---:|---|
| id | integer | NO | nextval('rora_id_seq'::regclass) |
| username | character varying | NO |  |
| name | character varying | NO |  |
| email | character varying | NO |  |
| password | text | NO |  |
| role | character varying | YES | 'user'::character varying |
| email_verified | boolean | NO | false |
| created_via | text | YES |  |
| last_login_at | timestamp with time zone | YES |  |
| username_changed_at | timestamp with time zone | YES |  |
| created_at | timestamp with time zone | YES | now() |
| is_backer | boolean | NO | false |
| backer_badge_tier | text | YES |  |
| backer_badge_granted_at | timestamp with time zone | YES |  |
| backer_badge_source | text | YES |  |
| backer_ads_disabled | boolean | NO | false |

Constraints/relations:
- CHECK: 2200_17499_12_not_null
- CHECK: 2200_17499_16_not_null
- CHECK: 2200_17499_1_not_null
- CHECK: 2200_17499_2_not_null
- CHECK: 2200_17499_3_not_null
- CHECK: 2200_17499_4_not_null
- CHECK: 2200_17499_5_not_null
- CHECK: 2200_17499_7_not_null
- CHECK: rora_username_trimmed -> rora.username
- PRIMARY KEY: id -> rora.id

### rora_comments

| Column | Type | Nullable | Default |
|---|---|---:|---|
| id | bigint | NO | nextval('rora_comments_id_seq'::regclass) |
| post_id | bigint | YES |  |
| parent_comment_id | bigint | YES |  |
| user_id | bigint | NO |  |
| text | text | NO |  |
| created_at | timestamp with time zone | YES | now() |
| verse_subaccount_id | integer | YES |  |

Constraints/relations:
- CHECK: 2200_17505_1_not_null
- CHECK: 2200_17505_4_not_null
- CHECK: 2200_17505_5_not_null
- FOREIGN KEY: parent_comment_id -> rora_comments.id
- FOREIGN KEY: post_id -> rora_posts.id
- FOREIGN KEY: user_id -> rora.id
- FOREIGN KEY: verse_subaccount_id -> verse_sub_accounts.id
- PRIMARY KEY: id -> rora_comments.id

### rora_main_settings

| Column | Type | Nullable | Default |
|---|---|---:|---|
| user_id | bigint | NO |  |
| settings | jsonb | NO | '{}'::jsonb |
| updated_at | timestamp with time zone | NO | now() |

Constraints/relations:
- CHECK: 2200_94147_1_not_null
- CHECK: 2200_94147_2_not_null
- CHECK: 2200_94147_3_not_null
- FOREIGN KEY: user_id -> rora.id
- PRIMARY KEY: user_id -> rora_main_settings.user_id

### rora_post_likes

| Column | Type | Nullable | Default |
|---|---|---:|---|
| post_id | bigint | NO |  |
| user_id | bigint | NO |  |
| created_at | timestamp with time zone | YES | now() |
| verse_subaccount_id | integer | YES |  |

Constraints/relations:
- CHECK: 2200_17513_1_not_null
- CHECK: 2200_17513_2_not_null
- FOREIGN KEY: post_id -> rora_posts.id
- FOREIGN KEY: user_id -> rora.id
- FOREIGN KEY: verse_subaccount_id -> verse_sub_accounts.id
- PRIMARY KEY: user_id -> rora_post_likes.post_id
- PRIMARY KEY: user_id -> rora_post_likes.user_id
- PRIMARY KEY: post_id -> rora_post_likes.user_id
- PRIMARY KEY: post_id -> rora_post_likes.post_id
- UNIQUE: post_id -> rora_post_likes.user_id
- UNIQUE: post_id -> rora_post_likes.post_id
- UNIQUE: user_id -> rora_post_likes.post_id
- UNIQUE: user_id -> rora_post_likes.user_id

### rora_post_shares

| Column | Type | Nullable | Default |
|---|---|---:|---|
| id | bigint | NO | nextval('rora_post_shares_id_seq'::regclass) |
| post_id | bigint | NO |  |
| user_id | bigint | NO |  |
| created_at | timestamp with time zone | YES | now() |

Constraints/relations:
- CHECK: 2200_17517_1_not_null
- CHECK: 2200_17517_2_not_null
- CHECK: 2200_17517_3_not_null
- FOREIGN KEY: post_id -> rora_posts.id
- FOREIGN KEY: user_id -> rora.id
- PRIMARY KEY: id -> rora_post_shares.id

### rora_post_views

| Column | Type | Nullable | Default |
|---|---|---:|---|
| post_id | bigint | NO |  |
| user_id | bigint | NO |  |
| first_viewed_at | timestamp with time zone | NO | now() |

Constraints/relations:
- CHECK: 2200_53942_1_not_null
- CHECK: 2200_53942_2_not_null
- CHECK: 2200_53942_3_not_null
- FOREIGN KEY: post_id -> rora_posts.id
- FOREIGN KEY: user_id -> rora.id
- PRIMARY KEY: post_id -> rora_post_views.post_id
- PRIMARY KEY: user_id -> rora_post_views.user_id
- PRIMARY KEY: user_id -> rora_post_views.post_id
- PRIMARY KEY: post_id -> rora_post_views.user_id
- UNIQUE: user_id -> rora_post_views.user_id
- UNIQUE: user_id -> rora_post_views.post_id
- UNIQUE: post_id -> rora_post_views.post_id
- UNIQUE: post_id -> rora_post_views.user_id

### rora_posts

| Column | Type | Nullable | Default |
|---|---|---:|---|
| id | bigint | NO | nextval('rora_posts_id_seq'::regclass) |
| user_id | integer | NO |  |
| verse_subaccount_id | integer | YES |  |
| post_type | text | NO |  |
| text_content | text | YES |  |
| media | jsonb | YES |  |
| hashtags | ARRAY | YES |  |
| mentions | ARRAY | YES |  |
| post_location | jsonb | YES |  |
| visibility | text | NO | 'public'::text |
| metadata | jsonb | YES | '{}'::jsonb |
| created_at | timestamp without time zone | YES | CURRENT_TIMESTAMP |
| updated_at | timestamp without time zone | YES | CURRENT_TIMESTAMP |
| like_count | bigint | YES | 0 |
| comment_count | bigint | YES | 0 |
| share_count | bigint | YES | 0 |
| scope | text | NO | 'shell'::text |
| verse_type | text | YES |  |
| verse_id | text | YES |  |
| view_count | integer | NO | 0 |
| save_count | integer | NO | 0 |
| content_family | text | NO | 'image_dominant'::text |
| layout_family | text | NO | 'masonry'::text |
| focus_mode | text | NO | 'gallery'::text |
| composition_mode | text | YES |  |
| video_duration_class | text | YES |  |

Constraints/relations:
- CHECK: 2200_17522_10_not_null
- CHECK: 2200_17522_17_not_null
- CHECK: 2200_17522_1_not_null
- CHECK: 2200_17522_20_not_null
- CHECK: 2200_17522_21_not_null
- CHECK: 2200_17522_22_not_null
- CHECK: 2200_17522_23_not_null
- CHECK: 2200_17522_24_not_null
- CHECK: 2200_17522_2_not_null
- CHECK: 2200_17522_4_not_null
- CHECK: rora_posts_post_type_check -> rora_posts.post_type
- CHECK: rora_posts_visibility_check -> rora_posts.visibility
- CHECK: valid_composition_mode -> rora_posts.composition_mode
- CHECK: valid_content_family -> rora_posts.content_family
- CHECK: valid_focus_mode -> rora_posts.focus_mode
- CHECK: valid_layout_family -> rora_posts.layout_family
- CHECK: valid_video_duration_class -> rora_posts.video_duration_class
- FOREIGN KEY: user_id -> rora.id
- FOREIGN KEY: verse_subaccount_id -> verse_sub_accounts.id
- PRIMARY KEY: id -> rora_posts.id

### rora_support_service_policies

| Column | Type | Nullable | Default |
|---|---|---:|---|
| service_id | text | NO |  |
| platform_enabled | boolean | YES |  |
| note | text | YES |  |
| policy | jsonb | NO | '{}'::jsonb |
| updated_by | text | YES |  |
| updated_at | timestamp with time zone | NO | now() |
| created_at | timestamp with time zone | NO | now() |

Constraints/relations:
- CHECK: 2200_148389_1_not_null
- CHECK: 2200_148389_4_not_null
- CHECK: 2200_148389_6_not_null
- CHECK: 2200_148389_7_not_null
- PRIMARY KEY: service_id -> rora_support_service_policies.service_id

### saved_content

| Column | Type | Nullable | Default |
|---|---|---:|---|
| id | bigint | NO | nextval('saved_content_id_seq'::regclass) |
| user_id | bigint | NO |  |
| content_id | text | NO |  |
| content_type | text | NO |  |
| source_verse_key | text | YES |  |
| source_subaccount_id | bigint | YES |  |
| title_snapshot | text | YES |  |
| media_snapshot | jsonb | YES |  |
| author_username | text | YES |  |
| author_pfp | text | YES |  |
| nav_target | jsonb | YES |  |
| saved_at | timestamp with time zone | YES | now() |

Constraints/relations:
- CHECK: 2200_95373_1_not_null
- CHECK: 2200_95373_2_not_null
- CHECK: 2200_95373_3_not_null
- CHECK: 2200_95373_4_not_null
- FOREIGN KEY: user_id -> rora.id
- PRIMARY KEY: id -> saved_content.id
- UNIQUE: content_id -> saved_content.user_id
- UNIQUE: content_id -> saved_content.content_type
- UNIQUE: content_id -> saved_content.content_id
- UNIQUE: user_id -> saved_content.user_id
- UNIQUE: user_id -> saved_content.content_type
- UNIQUE: content_type -> saved_content.content_id
- UNIQUE: user_id -> saved_content.content_id
- UNIQUE: content_type -> saved_content.content_type
- UNIQUE: content_type -> saved_content.user_id

### session

| Column | Type | Nullable | Default |
|---|---|---:|---|
| sid | character varying | NO |  |
| sess | json | NO |  |
| expire | timestamp without time zone | NO |  |

Constraints/relations:
- CHECK: 2200_105928_1_not_null
- CHECK: 2200_105928_2_not_null
- CHECK: 2200_105928_3_not_null
- PRIMARY KEY: sid -> session.sid

### system_settings

| Column | Type | Nullable | Default |
|---|---|---:|---|
| key | text | NO |  |
| value | jsonb | NO |  |
| updated_by | uuid | YES |  |
| updated_at | timestamp with time zone | NO | now() |

Constraints/relations:
- CHECK: 2200_146428_1_not_null
- CHECK: 2200_146428_2_not_null
- CHECK: 2200_146428_4_not_null
- FOREIGN KEY: updated_by -> privileged_accounts.id
- PRIMARY KEY: key -> system_settings.key

### user_blocks

| Column | Type | Nullable | Default |
|---|---|---:|---|
| id | bigint | NO |  |
| user_id | bigint | NO |  |
| blocked_user_id | bigint | NO |  |
| created_at | timestamp with time zone | NO | now() |

Constraints/relations:
- CHECK: 2200_102404_1_not_null
- CHECK: 2200_102404_2_not_null
- CHECK: 2200_102404_3_not_null
- CHECK: 2200_102404_4_not_null
- PRIMARY KEY: id -> user_blocks.id
- UNIQUE: blocked_user_id -> user_blocks.blocked_user_id
- UNIQUE: blocked_user_id -> user_blocks.user_id
- UNIQUE: user_id -> user_blocks.blocked_user_id
- UNIQUE: user_id -> user_blocks.user_id

### user_case_notes

| Column | Type | Nullable | Default |
|---|---|---:|---|
| id | bigint | NO | nextval('user_case_notes_id_seq'::regclass) |
| user_id | bigint | NO |  |
| author_account_id | uuid | NO |  |
| author_username | text | NO |  |
| author_tier | text | NO |  |
| body | text | NO |  |
| pinned | boolean | NO | false |
| created_at | timestamp with time zone | NO | now() |
| edited_at | timestamp with time zone | YES |  |

Constraints/relations:
- CHECK: 2200_147048_1_not_null
- CHECK: 2200_147048_2_not_null
- CHECK: 2200_147048_3_not_null
- CHECK: 2200_147048_4_not_null
- CHECK: 2200_147048_5_not_null
- CHECK: 2200_147048_6_not_null
- CHECK: 2200_147048_7_not_null
- CHECK: 2200_147048_8_not_null
- FOREIGN KEY: author_account_id -> privileged_accounts.id
- PRIMARY KEY: id -> user_case_notes.id

### user_connectors

| Column | Type | Nullable | Default |
|---|---|---:|---|
| id | bigint | NO | nextval('user_connectors_id_seq'::regclass) |
| user_id | bigint | NO |  |
| connector_type | text | NO |  |
| connector_key | text | NO |  |
| display_name | text | YES |  |
| external_username | text | YES |  |
| linked_at | timestamp with time zone | YES | now() |
| last_sync_at | timestamp with time zone | YES |  |
| status | text | NO | 'linked'::text |
| metadata | jsonb | YES | '{}'::jsonb |
| access_token_enc | text | YES |  |
| refresh_token_enc | text | YES |  |
| scopes | text | YES |  |
| token_expires_at | timestamp with time zone | YES |  |
| updated_at | timestamp with time zone | YES | now() |

Constraints/relations:
- CHECK: 2200_95328_1_not_null
- CHECK: 2200_95328_2_not_null
- CHECK: 2200_95328_3_not_null
- CHECK: 2200_95328_4_not_null
- CHECK: 2200_95328_9_not_null
- CHECK: user_connectors_connector_type_check -> user_connectors.connector_type
- CHECK: user_connectors_status_check -> user_connectors.status
- FOREIGN KEY: user_id -> rora.id
- PRIMARY KEY: id -> user_connectors.id
- UNIQUE: user_id -> user_connectors.user_id
- UNIQUE: connector_key -> user_connectors.user_id
- UNIQUE: connector_key -> user_connectors.connector_type
- UNIQUE: connector_key -> user_connectors.connector_key
- UNIQUE: user_id -> user_connectors.connector_key
- UNIQUE: user_id -> user_connectors.connector_type
- UNIQUE: connector_type -> user_connectors.connector_key
- UNIQUE: connector_type -> user_connectors.user_id
- UNIQUE: connector_type -> user_connectors.connector_type

### user_presence

| Column | Type | Nullable | Default |
|---|---|---:|---|
| user_id | bigint | NO |  |
| status | text | NO | 'offline'::text |
| custom_status | text | YES |  |
| last_heartbeat_at | timestamp with time zone | YES | now() |
| last_active_at | timestamp with time zone | YES | now() |
| updated_at | timestamp with time zone | YES | now() |

Constraints/relations:
- CHECK: 2200_95309_1_not_null
- CHECK: 2200_95309_2_not_null
- CHECK: user_presence_status_check -> user_presence.status
- FOREIGN KEY: user_id -> rora.id
- PRIMARY KEY: user_id -> user_presence.user_id

### user_profiles

| Column | Type | Nullable | Default |
|---|---|---:|---|
| id | integer | NO | nextval('user_profiles_id_seq'::regclass) |
| user_id | integer | NO |  |
| profile_picture | character varying | YES |  |
| banner_picture | character varying | YES |  |
| bio | text | YES | 'Add Bio'::text |
| background_image | text | YES |  |
| privacy_settings | jsonb | YES | '{"banner_visibility": "public", "background_visibility": "public", "friend_list_visibility": "friends", "content_count_visibility": "public", "online_status_visibility": "friends", "saved_content_visibility": "friends", "friends_activity_visibility": "self", "subaccount_count_visibility": "public", "joined_verse_count_visibility": "public"}'::jsonb |

Constraints/relations:
- CHECK: 2200_17537_1_not_null
- CHECK: 2200_17537_2_not_null
- FOREIGN KEY: user_id -> rora.id
- PRIMARY KEY: id -> user_profiles.id
- UNIQUE: user_id -> user_profiles.user_id

### user_verse_activity_events

| Column | Type | Nullable | Default |
|---|---|---:|---|
| id | bigint | NO | nextval('user_verse_activity_events_id_seq'::regclass) |
| user_id | bigint | NO |  |
| verse_key | text | NO |  |
| event_type | text | NO |  |
| surface | text | YES |  |
| context | jsonb | YES | '{}'::jsonb |
| created_at | timestamp with time zone | YES | now() |

Constraints/relations:
- CHECK: 2200_103565_1_not_null
- CHECK: 2200_103565_2_not_null
- CHECK: 2200_103565_3_not_null
- CHECK: 2200_103565_4_not_null
- CHECK: user_verse_activity_events_event_type_check -> user_verse_activity_events.event_type
- PRIMARY KEY: id -> user_verse_activity_events.id

### username_reservation_requests

| Column | Type | Nullable | Default |
|---|---|---:|---|
| id | bigint | NO | nextval('username_reservation_requests_id_seq'::regclass) |
| source | text | NO | 'kickstarter'::text |
| reward_tier | text | NO |  |
| kickstarter_backer_number | integer | NO |  |
| kickstarter_backer_name | text | YES |  |
| kickstarter_email | text | NO |  |
| preferred_username | text | NO |  |
| backup_usernames | jsonb | NO | '[]'::jsonb |
| status | text | NO | 'pending'::text |
| reserved_username | text | YES |  |
| reserved_username_normalized | text | YES |  |
| reservation_id | bigint | YES |  |
| processed_at | timestamp with time zone | YES |  |
| notes | text | YES |  |
| metadata | jsonb | NO | '{}'::jsonb |
| created_at | timestamp with time zone | NO | now() |
| updated_at | timestamp with time zone | NO | now() |

Constraints/relations:
- CHECK: 2200_146245_15_not_null
- CHECK: 2200_146245_16_not_null
- CHECK: 2200_146245_17_not_null
- CHECK: 2200_146245_1_not_null
- CHECK: 2200_146245_2_not_null
- CHECK: 2200_146245_3_not_null
- CHECK: 2200_146245_4_not_null
- CHECK: 2200_146245_6_not_null
- CHECK: 2200_146245_7_not_null
- CHECK: 2200_146245_8_not_null
- CHECK: 2200_146245_9_not_null
- CHECK: username_reservation_requests_reward_tier_check -> username_reservation_requests.reward_tier
- CHECK: username_reservation_requests_status_check -> username_reservation_requests.status
- FOREIGN KEY: reservation_id -> username_reservations.id
- PRIMARY KEY: id -> username_reservation_requests.id

### username_reservations

| Column | Type | Nullable | Default |
|---|---|---:|---|
| id | bigint | NO | nextval('username_reservations_id_seq'::regclass) |
| source | text | NO | 'kickstarter'::text |
| reservation_type | text | NO | 'kickstarter_username'::text |
| reward_tier | text | NO |  |
| kickstarter_backer_number | integer | NO |  |
| reserved_for_email | text | NO |  |
| reserved_for_name | text | YES |  |
| username | text | NO |  |
| username_normalized | text | NO |  |
| claim_code_hash | text | YES |  |
| claim_code_prefix | text | YES |  |
| claim_code_last4 | text | YES |  |
| status | text | NO | 'reserved'::text |
| reserved_at | timestamp with time zone | NO | now() |
| confirmation_sent_at | timestamp with time zone | YES |  |
| opening_invite_sent_at | timestamp with time zone | YES |  |
| claim_window_started_at | timestamp with time zone | YES |  |
| claim_deadline_at | timestamp with time zone | YES |  |
| claimed_by_user_id | bigint | YES |  |
| claimed_at | timestamp with time zone | YES |  |
| released_at | timestamp with time zone | YES |  |
| release_reason | text | YES |  |
| metadata | jsonb | NO | '{}'::jsonb |
| created_at | timestamp with time zone | NO | now() |
| updated_at | timestamp with time zone | NO | now() |

Constraints/relations:
- CHECK: 2200_146266_13_not_null
- CHECK: 2200_146266_14_not_null
- CHECK: 2200_146266_1_not_null
- CHECK: 2200_146266_23_not_null
- CHECK: 2200_146266_24_not_null
- CHECK: 2200_146266_25_not_null
- CHECK: 2200_146266_2_not_null
- CHECK: 2200_146266_3_not_null
- CHECK: 2200_146266_4_not_null
- CHECK: 2200_146266_5_not_null
- CHECK: 2200_146266_6_not_null
- CHECK: 2200_146266_8_not_null
- CHECK: 2200_146266_9_not_null
- CHECK: username_reservations_reward_tier_check -> username_reservations.reward_tier
- CHECK: username_reservations_status_check -> username_reservations.status
- PRIMARY KEY: id -> username_reservations.id
- UNIQUE: claim_code_hash -> username_reservations.claim_code_hash

### verse_activity_events

| Column | Type | Nullable | Default |
|---|---|---:|---|
| id | bigint | NO | nextval('verse_activity_events_id_seq'::regclass) |
| verse_type | text | NO |  |
| recipient_sub_acc_id | bigint | NO |  |
| actor_sub_acc_id | bigint | YES |  |
| activity_type | text | NO |  |
| object_type | text | NO |  |
| object_id | text | NO |  |
| payload | jsonb | NO | '{}'::jsonb |
| dedupe_key | text | YES |  |
| rollup_count | integer | NO | 1 |
| is_read | boolean | NO | false |
| created_at | timestamp with time zone | NO | now() |
| updated_at | timestamp with time zone | NO | now() |

Constraints/relations:
- CHECK: 2200_72570_10_not_null
- CHECK: 2200_72570_11_not_null
- CHECK: 2200_72570_12_not_null
- CHECK: 2200_72570_13_not_null
- CHECK: 2200_72570_1_not_null
- CHECK: 2200_72570_2_not_null
- CHECK: 2200_72570_3_not_null
- CHECK: 2200_72570_5_not_null
- CHECK: 2200_72570_6_not_null
- CHECK: 2200_72570_7_not_null
- CHECK: 2200_72570_8_not_null
- FOREIGN KEY: actor_sub_acc_id -> verse_sub_accounts.id
- FOREIGN KEY: recipient_sub_acc_id -> verse_sub_accounts.id
- PRIMARY KEY: id -> verse_activity_events.id

### verse_aesthetic_builder_runs

| Column | Type | Nullable | Default |
|---|---|---:|---|
| id | uuid | NO | gen_random_uuid() |
| run_id | text | NO |  |
| verse_type | text | NO |  |
| window_hours | integer | YES |  |
| candidates_processed | integer | YES |  |
| clusters_formed | integer | YES |  |
| emergents_created | integer | YES |  |
| emergents_promoted | integer | YES |  |
| emergents_rotated | integer | YES |  |
| duration_ms | integer | YES |  |
| status | text | YES | 'completed'::text |
| error_message | text | YES |  |
| created_at | timestamp with time zone | YES | now() |
| config_snapshot | jsonb | YES |  |

Constraints/relations:
- CHECK: 2200_113256_1_not_null
- CHECK: 2200_113256_2_not_null
- CHECK: 2200_113256_3_not_null
- PRIMARY KEY: id -> verse_aesthetic_builder_runs.id
- UNIQUE: run_id -> verse_aesthetic_builder_runs.run_id

### verse_aesthetics_seed

| Column | Type | Nullable | Default |
|---|---|---:|---|
| id | uuid | NO | gen_random_uuid() |
| verse_type | text | NO |  |
| seed_key | text | NO |  |
| kind | text | NO | 'canonical'::text |
| title | text | NO |  |
| subtitle | text | YES |  |
| seed_text | text | YES |  |
| seed_tags | ARRAY | NO | '{}'::text[] |
| image_url | text | YES |  |
| sample_post_id | uuid | YES |  |
| seed_vec | jsonb | YES |  |
| seed_emb | USER-DEFINED | YES |  |
| n_posts | integer | NO | 0 |
| is_active | boolean | NO | true |
| meta | jsonb | NO | '{}'::jsonb |
| created_at | timestamp with time zone | NO | now() |
| updated_at | timestamp with time zone | NO | now() |

Constraints/relations:
- CHECK: 2200_63466_13_not_null
- CHECK: 2200_63466_14_not_null
- CHECK: 2200_63466_15_not_null
- CHECK: 2200_63466_16_not_null
- CHECK: 2200_63466_17_not_null
- CHECK: 2200_63466_1_not_null
- CHECK: 2200_63466_2_not_null
- CHECK: 2200_63466_3_not_null
- CHECK: 2200_63466_4_not_null
- CHECK: 2200_63466_5_not_null
- CHECK: 2200_63466_8_not_null
- CHECK: verse_aesthetics_seed_kind_check -> verse_aesthetics_seed.kind
- PRIMARY KEY: id -> verse_aesthetics_seed.id
- UNIQUE: seed_key -> verse_aesthetics_seed.seed_key
- UNIQUE: seed_key -> verse_aesthetics_seed.verse_type
- UNIQUE: verse_type -> verse_aesthetics_seed.seed_key
- UNIQUE: verse_type -> verse_aesthetics_seed.verse_type

### verse_board_items

| Column | Type | Nullable | Default |
|---|---|---:|---|
| id | uuid | NO | gen_random_uuid() |
| board_id | uuid | NO |  |
| added_by_subaccount_id | bigint | YES |  |
| note | text | YES |  |
| sort_index | integer | NO | 0 |
| added_at | timestamp with time zone | NO | now() |
| post_id | bigint | NO |  |

Constraints/relations:
- CHECK: 2200_86050_1_not_null
- CHECK: 2200_86050_2_not_null
- CHECK: 2200_86050_6_not_null
- CHECK: 2200_86050_7_not_null
- CHECK: 2200_86050_8_not_null
- FOREIGN KEY: added_by_subaccount_id -> verse_sub_accounts.id
- FOREIGN KEY: board_id -> verse_boards.id
- FOREIGN KEY: post_id -> rora_posts.id
- PRIMARY KEY: id -> verse_board_items.id
- UNIQUE: board_id -> verse_board_items.post_id
- UNIQUE: board_id -> verse_board_items.board_id
- UNIQUE: post_id -> verse_board_items.board_id
- UNIQUE: post_id -> verse_board_items.post_id

### verse_boards

| Column | Type | Nullable | Default |
|---|---|---:|---|
| id | uuid | NO | gen_random_uuid() |
| subaccount_id | bigint | NO |  |
| verse_type | text | NO |  |
| name | text | NO |  |
| description | text | YES |  |
| cover_media_url | text | YES |  |
| is_private | boolean | NO | false |
| sort_index | integer | NO | 0 |
| item_count | integer | NO | 0 |
| created_at | timestamp with time zone | NO | now() |
| updated_at | timestamp with time zone | NO | now() |
| cover_image_url | text | YES |  |
| cover_image_object_key | text | YES |  |

Constraints/relations:
- CHECK: 2200_86029_10_not_null
- CHECK: 2200_86029_11_not_null
- CHECK: 2200_86029_1_not_null
- CHECK: 2200_86029_2_not_null
- CHECK: 2200_86029_3_not_null
- CHECK: 2200_86029_4_not_null
- CHECK: 2200_86029_7_not_null
- CHECK: 2200_86029_8_not_null
- CHECK: 2200_86029_9_not_null
- FOREIGN KEY: subaccount_id -> verse_sub_accounts.id
- PRIMARY KEY: id -> verse_boards.id

### verse_builder_feature_sources

| Column | Type | Nullable | Default |
|---|---|---:|---|
| entity_type | text | YES |  |
| entity_id | text | YES |  |
| verse_type | text | YES |  |
| post_id | bigint | YES |  |
| asset_id | uuid | YES |  |
| img_emb | USER-DEFINED | YES |  |
| txt_emb | USER-DEFINED | YES |  |
| aesthetic_vec | jsonb | YES |  |
| top_aesthetic | text | YES |  |
| top_aesthetics | ARRAY | YES |  |
| emb_model | text | YES |  |
| emb_version | integer | YES |  |
| emb_updated_at | timestamp with time zone | YES |  |
| source_created_at | timestamp with time zone | YES |  |
| source_updated_at | timestamp with time zone | YES |  |
| source_published_at | timestamp with time zone | YES |  |
| thumb_url | text | YES |  |
| image_url | text | YES |  |
| caption_raw | text | YES |  |
| source_platform | text | YES |  |
| source_asset_id | text | YES |  |
| source_page_url | text | YES |  |
| attribution_text | text | YES |  |
| creator_name | text | YES |  |
| creator_url | text | YES |  |
| license_type | text | YES |  |
| license_url | text | YES |  |
| feed_eligible | boolean | YES |  |
| curated_label | text | YES |  |
| moderation_status | text | YES |  |

### verse_canonical_similarity_snapshots

| Column | Type | Nullable | Default |
|---|---|---:|---|
| id | uuid | NO | gen_random_uuid() |
| timestamp | timestamp with time zone | NO | now() |
| wave_version | text | NO |  |
| total_canonicals | integer | YES |  |
| pairs_above_055 | integer | YES |  |
| pairs_above_070 | integer | YES |  |
| full_matrix | jsonb | YES |  |
| warnings | ARRAY | YES |  |

Constraints/relations:
- CHECK: 2200_129667_1_not_null
- CHECK: 2200_129667_2_not_null
- CHECK: 2200_129667_3_not_null
- PRIMARY KEY: id -> verse_canonical_similarity_snapshots.id

### verse_chat_channel_reads

| Column | Type | Nullable | Default |
|---|---|---:|---|
| channel_id | bigint | NO |  |
| user_id | bigint | NO |  |
| verse_id | bigint | NO |  |
| last_read_at | timestamp with time zone | NO | now() |
| muted | boolean | NO | false |
| created_at | timestamp with time zone | NO | now() |
| updated_at | timestamp with time zone | NO | now() |

Constraints/relations:
- CHECK: 2200_149026_1_not_null
- CHECK: 2200_149026_2_not_null
- CHECK: 2200_149026_3_not_null
- CHECK: 2200_149026_4_not_null
- CHECK: 2200_149026_5_not_null
- CHECK: 2200_149026_6_not_null
- CHECK: 2200_149026_7_not_null
- FOREIGN KEY: channel_id -> verse_chat_channels.id
- PRIMARY KEY: channel_id -> verse_chat_channel_reads.channel_id
- PRIMARY KEY: user_id -> verse_chat_channel_reads.user_id
- PRIMARY KEY: user_id -> verse_chat_channel_reads.channel_id
- PRIMARY KEY: channel_id -> verse_chat_channel_reads.user_id

### verse_chat_channels

| Column | Type | Nullable | Default |
|---|---|---:|---|
| id | bigint | NO | nextval('verse_chat_channels_id_seq'::regclass) |
| room_id | bigint | NO |  |
| verse_id | integer | NO |  |
| slug | text | NO |  |
| name | text | NO |  |
| kind | text | NO | 'text'::text |
| topic | text | YES |  |
| write_policy | text | NO | 'members'::text |
| read_policy | text | NO | 'members'::text |
| posting_mode | text | NO | 'free'::text |
| sort_index | integer | NO | 0 |
| status | text | NO | 'active'::text |
| created_by | bigint | NO |  |
| created_at | timestamp with time zone | NO | now() |
| updated_at | timestamp with time zone | NO | now() |
| slow_mode_seconds | integer | NO | 0 |
| pinned_message_ids | jsonb | NO | '[]'::jsonb |

Constraints/relations:
- CHECK: 2200_148903_10_not_null
- CHECK: 2200_148903_11_not_null
- CHECK: 2200_148903_12_not_null
- CHECK: 2200_148903_13_not_null
- CHECK: 2200_148903_14_not_null
- CHECK: 2200_148903_15_not_null
- CHECK: 2200_148903_16_not_null
- CHECK: 2200_148903_17_not_null
- CHECK: 2200_148903_1_not_null
- CHECK: 2200_148903_2_not_null
- CHECK: 2200_148903_3_not_null
- CHECK: 2200_148903_4_not_null
- CHECK: 2200_148903_5_not_null
- CHECK: 2200_148903_6_not_null
- CHECK: 2200_148903_8_not_null
- CHECK: 2200_148903_9_not_null
- CHECK: verse_chat_channels_posting_mode_chk -> verse_chat_channels.posting_mode
- CHECK: verse_chat_channels_read_policy_chk -> verse_chat_channels.read_policy
- CHECK: verse_chat_channels_write_policy_chk -> verse_chat_channels.write_policy
- FOREIGN KEY: room_id -> verse_chat_rooms.id

### verse_chat_memberships

| Column | Type | Nullable | Default |
|---|---|---:|---|
| verse_type | text | NO |  |
| channel_key | text | NO |  |
| subaccount_id | bigint | NO |  |
| joined_at | timestamp with time zone | NO | now() |
| role | text | YES | 'member'::text |

Constraints/relations:
- CHECK: 2200_44802_1_not_null
- CHECK: 2200_44802_2_not_null
- CHECK: 2200_44802_3_not_null
- CHECK: 2200_44802_4_not_null
- FOREIGN KEY: subaccount_id -> verse_sub_accounts.id
- PRIMARY KEY: channel_key -> verse_chat_memberships.verse_type
- PRIMARY KEY: channel_key -> verse_chat_memberships.subaccount_id
- PRIMARY KEY: channel_key -> verse_chat_memberships.channel_key
- PRIMARY KEY: verse_type -> verse_chat_memberships.verse_type
- PRIMARY KEY: verse_type -> verse_chat_memberships.subaccount_id
- PRIMARY KEY: subaccount_id -> verse_chat_memberships.channel_key
- PRIMARY KEY: verse_type -> verse_chat_memberships.channel_key
- PRIMARY KEY: subaccount_id -> verse_chat_memberships.verse_type
- PRIMARY KEY: subaccount_id -> verse_chat_memberships.subaccount_id

### verse_chat_messages

| Column | Type | Nullable | Default |
|---|---|---:|---|
| id | uuid | NO | gen_random_uuid() |
| verse_type | text | NO |  |
| channel_key | text | NO |  |
| sender_subaccount_id | bigint | NO |  |
| content | text | NO | ''::text |
| reply_to_message_id | uuid | YES |  |
| media_url | text | YES |  |
| media_type | text | YES |  |
| created_at | timestamp with time zone | NO | now() |
| room_id | bigint | YES |  |
| channel_id | bigint | YES |  |

Constraints/relations:
- CHECK: 2200_44780_1_not_null
- CHECK: 2200_44780_2_not_null
- CHECK: 2200_44780_3_not_null
- CHECK: 2200_44780_4_not_null
- CHECK: 2200_44780_5_not_null
- CHECK: 2200_44780_9_not_null
- FOREIGN KEY: channel_id -> verse_chat_channels.id
- FOREIGN KEY: reply_to_message_id -> verse_chat_messages.id
- FOREIGN KEY: room_id -> verse_chat_rooms.id
- FOREIGN KEY: sender_subaccount_id -> verse_sub_accounts.id
- PRIMARY KEY: id -> verse_chat_messages.id

### verse_chat_presence

| Column | Type | Nullable | Default |
|---|---|---:|---|
| verse_type | text | NO |  |
| channel_key | text | NO |  |
| subaccount_id | bigint | NO |  |
| last_seen_at | timestamp with time zone | NO | now() |

Constraints/relations:
- CHECK: 2200_44816_1_not_null
- CHECK: 2200_44816_2_not_null
- CHECK: 2200_44816_3_not_null
- CHECK: 2200_44816_4_not_null
- FOREIGN KEY: subaccount_id -> verse_sub_accounts.id
- PRIMARY KEY: subaccount_id -> verse_chat_presence.verse_type
- PRIMARY KEY: subaccount_id -> verse_chat_presence.subaccount_id
- PRIMARY KEY: subaccount_id -> verse_chat_presence.channel_key
- PRIMARY KEY: channel_key -> verse_chat_presence.verse_type
- PRIMARY KEY: channel_key -> verse_chat_presence.subaccount_id
- PRIMARY KEY: channel_key -> verse_chat_presence.channel_key
- PRIMARY KEY: verse_type -> verse_chat_presence.verse_type
- PRIMARY KEY: verse_type -> verse_chat_presence.subaccount_id
- PRIMARY KEY: verse_type -> verse_chat_presence.channel_key

### verse_chat_room_members

| Column | Type | Nullable | Default |
|---|---|---:|---|
| id | bigint | NO | nextval('verse_chat_room_members_id_seq'::regclass) |
| room_id | bigint | NO |  |
| user_id | bigint | NO |  |
| invited_by | bigint | NO |  |
| joined_at | timestamp with time zone | NO | now() |
| status | text | NO | 'active'::text |

Constraints/relations:
- CHECK: 2200_137448_1_not_null
- CHECK: 2200_137448_2_not_null
- CHECK: 2200_137448_3_not_null
- CHECK: 2200_137448_4_not_null
- CHECK: 2200_137448_5_not_null
- CHECK: 2200_137448_6_not_null
- FOREIGN KEY: room_id -> verse_chat_rooms.id
- PRIMARY KEY: id -> verse_chat_room_members.id
- UNIQUE: user_id -> verse_chat_room_members.room_id
- UNIQUE: user_id -> verse_chat_room_members.user_id
- UNIQUE: room_id -> verse_chat_room_members.user_id
- UNIQUE: room_id -> verse_chat_room_members.room_id

### verse_chat_rooms

| Column | Type | Nullable | Default |
|---|---|---:|---|
| id | bigint | NO | nextval('verse_chat_rooms_id_seq'::regclass) |
| verse_id | integer | NO |  |
| name | text | NO |  |
| topic | text | YES |  |
| is_private | boolean | NO | false |
| created_by | bigint | NO |  |
| created_at | timestamp with time zone | NO | now() |
| status | text | NO | 'active'::text |
| sort_index | integer | NO | 0 |

Constraints/relations:
- CHECK: 2200_137427_1_not_null
- CHECK: 2200_137427_2_not_null
- CHECK: 2200_137427_3_not_null
- CHECK: 2200_137427_5_not_null
- CHECK: 2200_137427_6_not_null
- CHECK: 2200_137427_7_not_null
- CHECK: 2200_137427_8_not_null
- CHECK: 2200_137427_9_not_null
- FOREIGN KEY: verse_id -> verses.verse_id
- PRIMARY KEY: id -> verse_chat_rooms.id

### verse_classification_tripwire

| Column | Type | Nullable | Default |
|---|---|---:|---|
| id | uuid | NO | gen_random_uuid() |
| batch_id | text | YES |  |
| timestamp | timestamp with time zone | NO | now() |
| total_processed | integer | YES |  |
| null_count | integer | YES |  |
| distribution | jsonb | YES |  |
| wave_version | text | NO |  |
| notes | text | YES |  |

Constraints/relations:
- CHECK: 2200_129657_1_not_null
- CHECK: 2200_129657_3_not_null
- CHECK: 2200_129657_7_not_null
- PRIMARY KEY: id -> verse_classification_tripwire.id

### verse_embedding_jobs

| Column | Type | Nullable | Default |
|---|---|---:|---|
| id | bigint | NO | nextval('verse_embedding_jobs_id_seq'::regclass) |
| post_id | bigint | NO |  |
| verse_type | text | NO |  |
| status | text | NO | 'pending'::text |
| attempts | integer | NO | 0 |
| locked_at | timestamp with time zone | YES |  |
| locked_by | text | YES |  |
| payload | jsonb | NO | '{}'::jsonb |
| last_error | text | YES |  |
| created_at | timestamp with time zone | NO | now() |
| updated_at | timestamp with time zone | NO | now() |

Constraints/relations:
- CHECK: 2200_57734_10_not_null
- CHECK: 2200_57734_11_not_null
- CHECK: 2200_57734_1_not_null
- CHECK: 2200_57734_2_not_null
- CHECK: 2200_57734_3_not_null
- CHECK: 2200_57734_4_not_null
- CHECK: 2200_57734_5_not_null
- CHECK: 2200_57734_8_not_null
- PRIMARY KEY: id -> verse_embedding_jobs.id
- UNIQUE: post_id -> verse_embedding_jobs.verse_type
- UNIQUE: post_id -> verse_embedding_jobs.post_id
- UNIQUE: verse_type -> verse_embedding_jobs.post_id
- UNIQUE: verse_type -> verse_embedding_jobs.verse_type

### verse_explore_engagement_tripwire

| Column | Type | Nullable | Default |
|---|---|---:|---|
| id | uuid | NO | gen_random_uuid() |
| user_id | uuid | NO |  |
| post_id | uuid | NO |  |
| post_aesthetic | text | YES |  |
| timestamp | timestamp with time zone | NO | now() |
| event_type | text | YES |  |
| was_explore_slot | boolean | YES | true |

Constraints/relations:
- CHECK: 2200_131169_1_not_null
- CHECK: 2200_131169_2_not_null
- CHECK: 2200_131169_3_not_null
- CHECK: 2200_131169_5_not_null
- PRIMARY KEY: id -> verse_explore_engagement_tripwire.id

### verse_feed_events

| Column | Type | Nullable | Default |
|---|---|---:|---|
| id | bigint | NO |  |
| subaccount_id | integer | NO |  |
| verse_type | text | NO |  |
| post_id | bigint | YES |  |
| session_id | text | YES |  |
| event_type | text | NO |  |
| weight | numeric | NO | 1 |
| meta | jsonb | NO | '{}'::jsonb |
| created_at | timestamp with time zone | NO | now() |

Constraints/relations:
- CHECK: 2200_52784_1_not_null
- CHECK: 2200_52784_2_not_null
- CHECK: 2200_52784_3_not_null
- CHECK: 2200_52784_6_not_null
- CHECK: 2200_52784_7_not_null
- CHECK: 2200_52784_8_not_null
- CHECK: 2200_52784_9_not_null
- FOREIGN KEY: post_id -> rora_posts.id
- FOREIGN KEY: subaccount_id -> verse_sub_accounts.id
- PRIMARY KEY: id -> verse_feed_events.id

### verse_feed_impressions

| Column | Type | Nullable | Default |
|---|---|---:|---|
| id | uuid | NO | gen_random_uuid() |
| user_id | uuid | NO |  |
| post_id | uuid | NO |  |
| shown_at | timestamp with time zone | NO | now() |
| feed_position | integer | YES |  |
| engaged | boolean | YES | false |

Constraints/relations:
- CHECK: 2200_131159_1_not_null
- CHECK: 2200_131159_2_not_null
- CHECK: 2200_131159_3_not_null
- CHECK: 2200_131159_4_not_null
- PRIMARY KEY: id -> verse_feed_impressions.id

### verse_feed_post_features

| Column | Type | Nullable | Default |
|---|---|---:|---|
| post_id | bigint | NO |  |
| verse_type | text | NO |  |
| aesthetic_vec | jsonb | NO | '{}'::jsonb |
| top_aesthetics | ARRAY | NO | '{}'::text[] |
| created_at | timestamp with time zone | NO | now() |
| updated_at | timestamp with time zone | NO | now() |
| img_emb | USER-DEFINED | YES |  |
| txt_emb | USER-DEFINED | YES |  |
| emb_model | text | YES |  |
| emb_version | integer | YES |  |
| emb_updated_at | timestamp with time zone | YES |  |
| top_aesthetic | text | YES |  |
| top_aesthetic_sim | real | YES |  |

Constraints/relations:
- CHECK: 2200_52752_1_not_null
- CHECK: 2200_52752_2_not_null
- CHECK: 2200_52752_3_not_null
- CHECK: 2200_52752_4_not_null
- CHECK: 2200_52752_5_not_null
- CHECK: 2200_52752_6_not_null
- FOREIGN KEY: post_id -> rora_posts.id
- PRIMARY KEY: verse_type -> verse_feed_post_features.verse_type
- PRIMARY KEY: post_id -> verse_feed_post_features.post_id
- PRIMARY KEY: post_id -> verse_feed_post_features.verse_type
- PRIMARY KEY: verse_type -> verse_feed_post_features.post_id

### verse_feed_score_tripwire

| Column | Type | Nullable | Default |
|---|---|---:|---|
| id | uuid | NO | gen_random_uuid() |
| user_id | uuid | NO |  |
| timestamp | timestamp with time zone | NO | now() |
| top5_breakdown | jsonb | YES |  |
| wave_version | text | NO |  |
| config_snapshot | jsonb | YES |  |

Constraints/relations:
- CHECK: 2200_131137_1_not_null
- CHECK: 2200_131137_2_not_null
- CHECK: 2200_131137_3_not_null
- CHECK: 2200_131137_5_not_null
- PRIMARY KEY: id -> verse_feed_score_tripwire.id

### verse_feed_user_profiles

| Column | Type | Nullable | Default |
|---|---|---:|---|
| subaccount_id | integer | NO |  |
| verse_type | text | NO |  |
| taste_vec | jsonb | NO | '{}'::jsonb |
| created_at | timestamp with time zone | NO | now() |
| updated_at | timestamp with time zone | NO | now() |
| taste_emb | USER-DEFINED | YES |  |
| taste_emb_updated_at | timestamp with time zone | YES |  |
| last_taste_update_at | timestamp with time zone | YES | now() |

Constraints/relations:
- CHECK: 2200_52768_1_not_null
- CHECK: 2200_52768_2_not_null
- CHECK: 2200_52768_3_not_null
- CHECK: 2200_52768_4_not_null
- CHECK: 2200_52768_5_not_null
- FOREIGN KEY: subaccount_id -> verse_sub_accounts.id
- PRIMARY KEY: verse_type -> verse_feed_user_profiles.verse_type
- PRIMARY KEY: subaccount_id -> verse_feed_user_profiles.subaccount_id
- PRIMARY KEY: subaccount_id -> verse_feed_user_profiles.verse_type
- PRIMARY KEY: verse_type -> verse_feed_user_profiles.subaccount_id

### verse_global_stats_daily

| Column | Type | Nullable | Default |
|---|---|---:|---|
| day | date | NO |  |
| verse_key | text | NO |  |
| impressions | integer | YES | 0 |
| clicks | integer | YES | 0 |
| enters | integer | YES | 0 |
| joins | integer | YES | 0 |
| dismisses | integer | YES | 0 |
| likes | integer | YES | 0 |

Constraints/relations:
- CHECK: 2200_101272_1_not_null
- CHECK: 2200_101272_2_not_null
- PRIMARY KEY: day -> verse_global_stats_daily.day
- PRIMARY KEY: verse_key -> verse_global_stats_daily.verse_key
- PRIMARY KEY: day -> verse_global_stats_daily.verse_key
- PRIMARY KEY: verse_key -> verse_global_stats_daily.day

### verse_hub_events

| Column | Type | Nullable | Default |
|---|---|---:|---|
| id | bigint | NO | nextval('verse_hub_events_id_seq'::regclass) |
| user_id | bigint | NO |  |
| verse_key | text | NO |  |
| event_type | text | NO |  |
| surface | text | YES |  |
| context | jsonb | YES | '{}'::jsonb |
| created_at | timestamp with time zone | YES | now() |

Constraints/relations:
- CHECK: 2200_101235_1_not_null
- CHECK: 2200_101235_2_not_null
- CHECK: 2200_101235_3_not_null
- CHECK: 2200_101235_4_not_null
- PRIMARY KEY: id -> verse_hub_events.id

### verse_invites

| Column | Type | Nullable | Default |
|---|---|---:|---|
| id | bigint | NO | nextval('verse_invites_id_seq'::regclass) |
| verse_id | bigint | NO |  |
| created_by | bigint | NO |  |
| token | text | NO |  |
| expires_at | timestamp with time zone | NO |  |
| max_uses | integer | YES |  |
| use_count | integer | NO | 0 |
| revoked_at | timestamp with time zone | YES |  |
| created_at | timestamp with time zone | NO | now() |

Constraints/relations:
- CHECK: 2200_134892_1_not_null
- CHECK: 2200_134892_2_not_null
- CHECK: 2200_134892_3_not_null
- CHECK: 2200_134892_4_not_null
- CHECK: 2200_134892_5_not_null
- CHECK: 2200_134892_7_not_null
- CHECK: 2200_134892_9_not_null
- FOREIGN KEY: verse_id -> verses.verse_id
- PRIMARY KEY: id -> verse_invites.id
- UNIQUE: token -> verse_invites.token

### verse_likes

| Column | Type | Nullable | Default |
|---|---|---:|---|
| user_id | bigint | NO |  |
| verse_key | text | NO |  |
| created_at | timestamp with time zone | YES | now() |

Constraints/relations:
- CHECK: 2200_95289_1_not_null
- CHECK: 2200_95289_2_not_null
- FOREIGN KEY: user_id -> rora.id
- FOREIGN KEY: verse_key -> verse_metadata.verse_key
- PRIMARY KEY: user_id -> verse_likes.user_id
- PRIMARY KEY: user_id -> verse_likes.verse_key
- PRIMARY KEY: verse_key -> verse_likes.user_id
- PRIMARY KEY: verse_key -> verse_likes.verse_key

### verse_memberships

| Column | Type | Nullable | Default |
|---|---|---:|---|
| id | bigint | NO | nextval('verse_memberships_id_seq'::regclass) |
| verse_id | bigint | NO |  |
| user_id | bigint | NO |  |
| role | text | NO | 'member'::text |
| subaccount_id | bigint | YES |  |
| status | text | NO | 'active'::text |
| joined_at | timestamp with time zone | NO | now() |
| created_at | timestamp with time zone | NO | now() |

Constraints/relations:
- CHECK: 2200_134860_1_not_null
- CHECK: 2200_134860_2_not_null
- CHECK: 2200_134860_3_not_null
- CHECK: 2200_134860_4_not_null
- CHECK: 2200_134860_6_not_null
- CHECK: 2200_134860_7_not_null
- CHECK: 2200_134860_8_not_null
- FOREIGN KEY: subaccount_id -> verse_sub_accounts.id
- FOREIGN KEY: verse_id -> verses.verse_id
- PRIMARY KEY: id -> verse_memberships.id
- UNIQUE: verse_id -> verse_memberships.user_id
- UNIQUE: verse_id -> verse_memberships.verse_id
- UNIQUE: user_id -> verse_memberships.user_id
- UNIQUE: user_id -> verse_memberships.verse_id

### verse_metadata

| Column | Type | Nullable | Default |
|---|---|---:|---|
| verse_key | text | NO |  |
| display_name | text | NO |  |
| description | text | YES |  |
| font_class | text | YES | 'default'::text |
| hero_image_url | text | YES |  |
| hero_background_url | text | YES |  |
| icon_url | text | YES |  |
| accent_color | text | YES |  |
| status | text | NO | 'active'::text |
| popularity_score | numeric | YES | 0 |
| member_count | integer | YES | 0 |
| like_count | integer | YES | 0 |
| recommendation_weight | numeric | YES | 1.0 |
| browse_metadata | jsonb | YES | '{}'::jsonb |
| joined_metadata | jsonb | YES | '{}'::jsonb |
| display_metadata | jsonb | YES | '{}'::jsonb |
| fallback_config | jsonb | YES | '{"icon": "/defaults/verse-icon.png", "hero_image": "/defaults/verse-hero.png", "hero_background": "/defaults/verse-bg.png"}'::jsonb |
| created_at | timestamp with time zone | YES | now() |
| updated_at | timestamp with time zone | YES | now() |
| is_public | boolean | NO | true |
| is_enabled | boolean | NO | true |
| tags | jsonb | YES | '[]'::jsonb |
| assets | jsonb | YES | '{}'::jsonb |

Constraints/relations:
- CHECK: 2200_95269_1_not_null
- CHECK: 2200_95269_20_not_null
- CHECK: 2200_95269_21_not_null
- CHECK: 2200_95269_2_not_null
- CHECK: 2200_95269_9_not_null
- CHECK: verse_metadata_status_check -> verse_metadata.status
- PRIMARY KEY: verse_key -> verse_metadata.verse_key

### verse_owner_audit_events

| Column | Type | Nullable | Default |
|---|---|---:|---|
| id | bigint | NO | nextval('verse_owner_audit_events_id_seq'::regclass) |
| verse_id | bigint | NO |  |
| actor_user_id | bigint | YES |  |
| actor_subaccount_id | bigint | YES |  |
| action_type | text | NO |  |
| target_type | text | YES |  |
| target_id | text | YES |  |
| summary | text | YES |  |
| before_state | jsonb | YES |  |
| after_state | jsonb | YES |  |
| impact | jsonb | YES |  |
| metadata | jsonb | NO | '{}'::jsonb |
| trace_id | text | YES |  |
| created_at | timestamp with time zone | NO | now() |

Constraints/relations:
- CHECK: 2200_148401_12_not_null
- CHECK: 2200_148401_14_not_null
- CHECK: 2200_148401_1_not_null
- CHECK: 2200_148401_2_not_null
- CHECK: 2200_148401_5_not_null
- FOREIGN KEY: verse_id -> verses.verse_id
- PRIMARY KEY: id -> verse_owner_audit_events.id

### verse_pair_stats_daily

| Column | Type | Nullable | Default |
|---|---|---:|---|
| day | date | NO |  |
| verse_key_a | text | NO |  |
| verse_key_b | text | NO |  |
| co_enter | integer | YES | 0 |
| co_join | integer | YES | 0 |
| co_like | integer | YES | 0 |

Constraints/relations:
- CHECK: 2200_101285_1_not_null
- CHECK: 2200_101285_2_not_null
- CHECK: 2200_101285_3_not_null
- CHECK: verse_pair_stats_daily_check -> verse_pair_stats_daily.verse_key_b
- CHECK: verse_pair_stats_daily_check -> verse_pair_stats_daily.verse_key_a
- PRIMARY KEY: verse_key_b -> verse_pair_stats_daily.verse_key_a
- PRIMARY KEY: day -> verse_pair_stats_daily.day
- PRIMARY KEY: day -> verse_pair_stats_daily.verse_key_a
- PRIMARY KEY: day -> verse_pair_stats_daily.verse_key_b
- PRIMARY KEY: verse_key_a -> verse_pair_stats_daily.day
- PRIMARY KEY: verse_key_a -> verse_pair_stats_daily.verse_key_a
- PRIMARY KEY: verse_key_a -> verse_pair_stats_daily.verse_key_b
- PRIMARY KEY: verse_key_b -> verse_pair_stats_daily.day
- PRIMARY KEY: verse_key_b -> verse_pair_stats_daily.verse_key_b

### verse_search_history

| Column | Type | Nullable | Default |
|---|---|---:|---|
| id | uuid | NO | gen_random_uuid() |
| sub_acc_id | bigint | NO |  |
| verse_type | text | NO |  |
| query_text | text | NO |  |
| query_norm | text | NO |  |
| query_vec | jsonb | YES |  |
| top_aesthetics | ARRAY | YES |  |
| times_used | integer | NO | 1 |
| last_used_at | timestamp with time zone | NO | now() |
| created_at | timestamp with time zone | NO | now() |
| updated_at | timestamp with time zone | NO | now() |
| use_count | integer | NO | 1 |
| meta | jsonb | NO | '{}'::jsonb |
| query_emb | USER-DEFINED | YES |  |

Constraints/relations:
- CHECK: 2200_50453_10_not_null
- CHECK: 2200_50453_11_not_null
- CHECK: 2200_50453_12_not_null
- CHECK: 2200_50453_13_not_null
- CHECK: 2200_50453_1_not_null
- CHECK: 2200_50453_2_not_null
- CHECK: 2200_50453_3_not_null
- CHECK: 2200_50453_4_not_null
- CHECK: 2200_50453_5_not_null
- CHECK: 2200_50453_8_not_null
- CHECK: 2200_50453_9_not_null
- PRIMARY KEY: id -> verse_search_history.id

### verse_seed_asset_events

| Column | Type | Nullable | Default |
|---|---|---:|---|
| id | uuid | NO | gen_random_uuid() |
| verse_type | text | NO | 'aesthetics'::text |
| asset_id | uuid | NO |  |
| subaccount_id | bigint | NO |  |
| event_type | text | NO |  |
| event_value | double precision | YES |  |
| metadata | jsonb | NO | '{}'::jsonb |
| created_at | timestamp with time zone | NO | now() |

Constraints/relations:
- CHECK: 2200_124540_1_not_null
- CHECK: 2200_124540_2_not_null
- CHECK: 2200_124540_3_not_null
- CHECK: 2200_124540_4_not_null
- CHECK: 2200_124540_5_not_null
- CHECK: 2200_124540_7_not_null
- CHECK: 2200_124540_8_not_null
- CHECK: verse_seed_asset_events_type_check -> verse_seed_asset_events.event_type
- FOREIGN KEY: asset_id -> verse_seed_assets.id
- FOREIGN KEY: subaccount_id -> verse_sub_accounts.id
- PRIMARY KEY: id -> verse_seed_asset_events.id

### verse_seed_asset_features

| Column | Type | Nullable | Default |
|---|---|---:|---|
| asset_id | uuid | NO |  |
| verse_type | text | NO | 'aesthetics'::text |
| aesthetic_vec | jsonb | NO | '{}'::jsonb |
| top_aesthetics | ARRAY | NO | '{}'::text[] |
| created_at | timestamp with time zone | NO | now() |
| updated_at | timestamp with time zone | NO | now() |
| img_emb | USER-DEFINED | YES |  |
| txt_emb | USER-DEFINED | YES |  |
| emb_model | text | YES |  |
| emb_version | integer | YES |  |
| emb_updated_at | timestamp with time zone | YES |  |
| top_aesthetic | text | YES |  |
| top_aesthetic_sim | real | YES |  |

Constraints/relations:
- CHECK: 2200_124491_1_not_null
- CHECK: 2200_124491_2_not_null
- CHECK: 2200_124491_3_not_null
- CHECK: 2200_124491_4_not_null
- CHECK: 2200_124491_5_not_null
- CHECK: 2200_124491_6_not_null
- FOREIGN KEY: asset_id -> verse_seed_assets.id
- PRIMARY KEY: asset_id -> verse_seed_asset_features.asset_id

### verse_seed_assets

| Column | Type | Nullable | Default |
|---|---|---:|---|
| id | uuid | NO | gen_random_uuid() |
| verse_type | text | NO | 'aesthetics'::text |
| source_platform | text | NO |  |
| source_asset_id | text | NO |  |
| source_url | text | YES |  |
| source_page_url | text | YES |  |
| creator_name | text | YES |  |
| creator_url | text | YES |  |
| license_type | text | YES |  |
| license_url | text | YES |  |
| attribution_text | text | YES |  |
| can_store_binary | boolean | NO | false |
| hotlink_only | boolean | NO | false |
| storage_object_key | text | YES |  |
| image_url | text | NO |  |
| thumb_url | text | YES |  |
| width | integer | YES |  |
| height | integer | YES |  |
| caption_raw | text | YES |  |
| tags_raw | ARRAY | NO | '{}'::text[] |
| source_payload | jsonb | NO | '{}'::jsonb |
| status | text | NO | 'discovered'::text |
| dedupe_hash | text | YES |  |
| feed_eligible | boolean | NO | false |
| curated_label | text | NO | 'Curated by Rora'::text |
| moderation_status | text | NO | 'approved'::text |
| processed_at | timestamp with time zone | YES |  |
| published_at | timestamp with time zone | YES |  |
| created_at | timestamp with time zone | NO | now() |
| updated_at | timestamp with time zone | NO | now() |
| promoted_post_id | bigint | YES |  |

Constraints/relations:
- CHECK: 2200_124464_12_not_null
- CHECK: 2200_124464_13_not_null
- CHECK: 2200_124464_15_not_null
- CHECK: 2200_124464_1_not_null
- CHECK: 2200_124464_20_not_null
- CHECK: 2200_124464_21_not_null
- CHECK: 2200_124464_22_not_null
- CHECK: 2200_124464_24_not_null
- CHECK: 2200_124464_25_not_null
- CHECK: 2200_124464_26_not_null
- CHECK: 2200_124464_29_not_null
- CHECK: 2200_124464_2_not_null
- CHECK: 2200_124464_30_not_null
- CHECK: 2200_124464_3_not_null
- CHECK: 2200_124464_4_not_null
- CHECK: verse_seed_assets_moderation_check -> verse_seed_assets.moderation_status
- CHECK: verse_seed_assets_status_check -> verse_seed_assets.status
- FOREIGN KEY: promoted_post_id -> rora_posts.id
- PRIMARY KEY: id -> verse_seed_assets.id
- UNIQUE: source_platform -> verse_seed_assets.source_platform

### verse_seed_embedding_jobs

| Column | Type | Nullable | Default |
|---|---|---:|---|
| id | uuid | NO | gen_random_uuid() |
| asset_id | uuid | NO |  |
| verse_type | text | NO | 'aesthetics'::text |
| payload | jsonb | NO | '{}'::jsonb |
| status | text | NO | 'pending'::text |
| priority | integer | NO | 100 |
| attempt_count | integer | NO | 0 |
| last_error | text | YES |  |
| claimed_by | text | YES |  |
| claimed_at | timestamp with time zone | YES |  |
| available_at | timestamp with time zone | NO | now() |
| created_at | timestamp with time zone | NO | now() |
| updated_at | timestamp with time zone | NO | now() |

Constraints/relations:
- CHECK: 2200_124513_11_not_null
- CHECK: 2200_124513_12_not_null
- CHECK: 2200_124513_13_not_null
- CHECK: 2200_124513_1_not_null
- CHECK: 2200_124513_2_not_null
- CHECK: 2200_124513_3_not_null
- CHECK: 2200_124513_4_not_null
- CHECK: 2200_124513_5_not_null
- CHECK: 2200_124513_6_not_null
- CHECK: 2200_124513_7_not_null
- CHECK: verse_seed_embedding_jobs_status_check -> verse_seed_embedding_jobs.status
- FOREIGN KEY: asset_id -> verse_seed_assets.id
- PRIMARY KEY: id -> verse_seed_embedding_jobs.id
- UNIQUE: asset_id -> verse_seed_embedding_jobs.asset_id

### verse_seed_fetch_state

| Column | Type | Nullable | Default |
|---|---|---:|---|
| id | uuid | NO | gen_random_uuid() |
| source_platform | text | NO |  |
| verse_type | text | NO | 'aesthetics'::text |
| family_key | text | NO |  |
| query_variant | text | NO |  |
| last_page | integer | NO | 1 |
| last_run_at | timestamp with time zone | YES |  |
| duplicate_streak | integer | NO | 0 |
| cooldown_until | timestamp with time zone | YES |  |
| times_used | integer | NO | 0 |
| last_result_count | integer | NO | 0 |
| created_at | timestamp with time zone | NO | now() |
| updated_at | timestamp with time zone | NO | now() |

Constraints/relations:
- CHECK: 2200_125694_10_not_null
- CHECK: 2200_125694_11_not_null
- CHECK: 2200_125694_12_not_null
- CHECK: 2200_125694_13_not_null
- CHECK: 2200_125694_1_not_null
- CHECK: 2200_125694_2_not_null
- CHECK: 2200_125694_3_not_null
- CHECK: 2200_125694_4_not_null
- CHECK: 2200_125694_5_not_null
- CHECK: 2200_125694_6_not_null
- CHECK: 2200_125694_8_not_null
- CHECK: verse_seed_fetch_state_duplicate_streak_check -> verse_seed_fetch_state.duplicate_streak
- CHECK: verse_seed_fetch_state_last_page_check -> verse_seed_fetch_state.last_page
- CHECK: verse_seed_fetch_state_last_result_count_check -> verse_seed_fetch_state.last_result_count
- CHECK: verse_seed_fetch_state_times_used_check -> verse_seed_fetch_state.times_used
- PRIMARY KEY: id -> verse_seed_fetch_state.id
- UNIQUE: query_variant -> verse_seed_fetch_state.verse_type
- UNIQUE: verse_type -> verse_seed_fetch_state.verse_type
- UNIQUE: verse_type -> verse_seed_fetch_state.source_platform
- UNIQUE: verse_type -> verse_seed_fetch_state.query_variant

### verse_settings

| Column | Type | Nullable | Default |
|---|---|---:|---|
| id | uuid | NO | gen_random_uuid() |
| user_id | uuid | NO |  |
| verse_type | text | NO | 'aesthetics'::text |
| settings_key | text | NO | 'default'::text |
| settings | jsonb | NO | '{}'::jsonb |
| schema_version | integer | NO | 1 |
| created_at | timestamp with time zone | NO | now() |
| updated_at | timestamp with time zone | NO | now() |

Constraints/relations:
- CHECK: 2200_79274_1_not_null
- CHECK: 2200_79274_2_not_null
- CHECK: 2200_79274_3_not_null
- CHECK: 2200_79274_4_not_null
- CHECK: 2200_79274_5_not_null
- CHECK: 2200_79274_6_not_null
- CHECK: 2200_79274_7_not_null
- CHECK: 2200_79274_8_not_null
- CHECK: verse_settings_key_nonempty -> verse_settings.settings_key
- CHECK: verse_settings_settings_is_object -> verse_settings.settings
- CHECK: verse_settings_verse_type_nonempty -> verse_settings.verse_type
- PRIMARY KEY: id -> verse_settings.id
- UNIQUE: verse_type -> verse_settings.verse_type
- UNIQUE: settings_key -> verse_settings.settings_key
- UNIQUE: settings_key -> verse_settings.user_id
- UNIQUE: settings_key -> verse_settings.verse_type
- UNIQUE: user_id -> verse_settings.settings_key
- UNIQUE: verse_type -> verse_settings.user_id
- UNIQUE: verse_type -> verse_settings.settings_key
- UNIQUE: user_id -> verse_settings.verse_type

### verse_setup_tasks

| Column | Type | Nullable | Default |
|---|---|---:|---|
| verse_id | bigint | NO |  |
| user_id | bigint | NO |  |
| task_key | text | NO |  |
| completed_at | timestamp with time zone | NO | now() |

Constraints/relations:
- CHECK: 2200_149045_1_not_null
- CHECK: 2200_149045_2_not_null
- CHECK: 2200_149045_3_not_null
- CHECK: 2200_149045_4_not_null
- CHECK: verse_setup_tasks_task_key_check -> verse_setup_tasks.task_key
- PRIMARY KEY: task_key -> verse_setup_tasks.verse_id
- PRIMARY KEY: verse_id -> verse_setup_tasks.task_key
- PRIMARY KEY: user_id -> verse_setup_tasks.verse_id
- PRIMARY KEY: user_id -> verse_setup_tasks.user_id
- PRIMARY KEY: user_id -> verse_setup_tasks.task_key
- PRIMARY KEY: verse_id -> verse_setup_tasks.verse_id
- PRIMARY KEY: verse_id -> verse_setup_tasks.user_id
- PRIMARY KEY: task_key -> verse_setup_tasks.user_id
- PRIMARY KEY: task_key -> verse_setup_tasks.task_key

### verse_sub_accounts

| Column | Type | Nullable | Default |
|---|---|---:|---|
| id | bigint | NO | nextval('verse_sub_accounts_id_seq'::regclass) |
| user_id | bigint | NO |  |
| versetype | text | NO |  |
| profiledata | jsonb | YES |  |
| acc_settings | jsonb | YES |  |
| is_default | boolean | YES | false |
| is_pinned | boolean | YES | false |
| display_slot | integer | YES |  |
| deactivated_at | timestamp with time zone | YES |  |
| last_active_at | timestamp with time zone | YES |  |
| created_at | timestamp with time zone | YES | now() |
| purge_after | timestamp with time zone | YES |  |
| purged_at | timestamp with time zone | YES |  |
| leave_reason | text | YES |  |
| show_backer_badge | boolean | NO | true |
| verse_id | bigint | YES |  |

Constraints/relations:
- CHECK: 2200_17544_15_not_null
- CHECK: 2200_17544_1_not_null
- CHECK: 2200_17544_2_not_null
- CHECK: 2200_17544_3_not_null
- FOREIGN KEY: verse_id -> verses.verse_id
- PRIMARY KEY: id -> verse_sub_accounts.id

### verse_taste_update_tripwire

| Column | Type | Nullable | Default |
|---|---|---:|---|
| id | uuid | NO | gen_random_uuid() |
| user_id | uuid | NO |  |
| timestamp | timestamp with time zone | NO | now() |
| event_type | text | NO |  |
| post_id | uuid | YES |  |
| post_aesthetic | text | YES |  |
| alpha_applied | real | YES |  |
| taste_emb_magnitude | real | YES |  |
| top3_aesthetic_sims | jsonb | YES |  |
| wave_version | text | NO |  |

Constraints/relations:
- CHECK: 2200_131126_10_not_null
- CHECK: 2200_131126_1_not_null
- CHECK: 2200_131126_2_not_null
- CHECK: 2200_131126_3_not_null
- CHECK: 2200_131126_4_not_null
- PRIMARY KEY: id -> verse_taste_update_tripwire.id

### verse_tracker_tripwire

| Column | Type | Nullable | Default |
|---|---|---:|---|
| id | uuid | NO | gen_random_uuid() |
| user_id | uuid | NO |  |
| timestamp | timestamp with time zone | NO | now() |
| core_primary | text | YES |  |
| core_top3 | jsonb | YES |  |
| core_confidence | real | YES |  |
| lately_primary | text | YES |  |
| lately_top3 | jsonb | YES |  |
| lately_confidence | real | YES |  |
| relationship | text | YES |  |
| core_lately_sim | real | YES |  |
| wave_version | text | NO |  |

Constraints/relations:
- CHECK: 2200_131147_12_not_null
- CHECK: 2200_131147_1_not_null
- CHECK: 2200_131147_2_not_null
- CHECK: 2200_131147_3_not_null
- PRIMARY KEY: id -> verse_tracker_tripwire.id

### verse_user_settings

| Column | Type | Nullable | Default |
|---|---|---:|---|
| id | bigint | NO |  |
| user_id | bigint | NO |  |
| verse_type | text | NO |  |
| settings | jsonb | NO | '{}'::jsonb |
| created_at | timestamp with time zone | NO | now() |
| updated_at | timestamp with time zone | NO | now() |

Constraints/relations:
- CHECK: 2200_80446_1_not_null
- CHECK: 2200_80446_2_not_null
- CHECK: 2200_80446_3_not_null
- CHECK: 2200_80446_4_not_null
- CHECK: 2200_80446_5_not_null
- CHECK: 2200_80446_6_not_null
- FOREIGN KEY: user_id -> rora.id
- PRIMARY KEY: id -> verse_user_settings.id
- UNIQUE: user_id -> verse_user_settings.user_id
- UNIQUE: user_id -> verse_user_settings.verse_type
- UNIQUE: verse_type -> verse_user_settings.verse_type
- UNIQUE: verse_type -> verse_user_settings.user_id

### verse_user_tag_weights

| Column | Type | Nullable | Default |
|---|---|---:|---|
| user_id | bigint | NO |  |
| tag | text | NO |  |
| weight | double precision | YES | 0 |
| updated_at | timestamp with time zone | YES | now() |

Constraints/relations:
- CHECK: 2200_101263_1_not_null
- CHECK: 2200_101263_2_not_null
- PRIMARY KEY: user_id -> verse_user_tag_weights.tag
- PRIMARY KEY: tag -> verse_user_tag_weights.user_id
- PRIMARY KEY: tag -> verse_user_tag_weights.tag
- PRIMARY KEY: user_id -> verse_user_tag_weights.user_id

### verse_user_verse_stats

| Column | Type | Nullable | Default |
|---|---|---:|---|
| user_id | bigint | NO |  |
| verse_key | text | NO |  |
| impressions | integer | YES | 0 |
| clicks | integer | YES | 0 |
| enters | integer | YES | 0 |
| joins | integer | YES | 0 |
| dismisses | integer | YES | 0 |
| likes | integer | YES | 0 |
| last_impression_at | timestamp with time zone | YES |  |
| last_click_at | timestamp with time zone | YES |  |
| last_enter_at | timestamp with time zone | YES |  |
| last_join_at | timestamp with time zone | YES |  |
| last_dismiss_at | timestamp with time zone | YES |  |
| last_like_at | timestamp with time zone | YES |  |
| updated_at | timestamp with time zone | YES | now() |

Constraints/relations:
- CHECK: 2200_101249_1_not_null
- CHECK: 2200_101249_2_not_null
- PRIMARY KEY: verse_key -> verse_user_verse_stats.user_id
- PRIMARY KEY: verse_key -> verse_user_verse_stats.verse_key
- PRIMARY KEY: user_id -> verse_user_verse_stats.user_id
- PRIMARY KEY: user_id -> verse_user_verse_stats.verse_key

### verses

| Column | Type | Nullable | Default |
|---|---|---:|---|
| id | integer | NO | nextval('verses_id_seq'::regclass) |
| verse_id | integer | NO |  |
| compiled_payload | jsonb | NO |  |
| owner_user_id | bigint | YES |  |
| slug | text | NO |  |
| template_key | text | NO | 'aesthetics'::text |
| visibility | text | NO | 'invite_only'::text |
| status | text | NO | 'active'::text |
| builder_config | jsonb | YES |  |
| payload_version | integer | NO | 1 |
| governance | jsonb | NO | '{"ads": "never", "roraCanIndex": false, "specUpgrades": "owner_approval", "roraCanRecommend": false}'::jsonb |
| is_predefined | boolean | NO | false |

Constraints/relations:
- CHECK: 2200_17550_10_not_null
- CHECK: 2200_17550_11_not_null
- CHECK: 2200_17550_12_not_null
- CHECK: 2200_17550_1_not_null
- CHECK: 2200_17550_2_not_null
- CHECK: 2200_17550_3_not_null
- CHECK: 2200_17550_5_not_null
- CHECK: 2200_17550_6_not_null
- CHECK: 2200_17550_7_not_null
- CHECK: 2200_17550_8_not_null
- FOREIGN KEY: owner_user_id -> rora.id
- PRIMARY KEY: id -> verses.id
- UNIQUE: verse_id -> verses.verse_id

### waitlist_signups

| Column | Type | Nullable | Default |
|---|---|---:|---|
| id | bigint | NO | nextval('waitlist_signups_id_seq'::regclass) |
| email | text | NO |  |
| name | text | YES |  |
| instagram_handle | text | YES |  |
| reason | text | YES |  |
| source | text | YES | 'waitlist'::text |
| created_at | timestamp with time zone | YES | now() |

Constraints/relations:
- CHECK: 2200_112046_1_not_null
- CHECK: 2200_112046_2_not_null
- PRIMARY KEY: id -> waitlist_signups.id
- UNIQUE: email -> waitlist_signups.email

