# Data-host and database observations (read-only, redacted)

## Data host (OVH VPS `vps-b16b28cb`, reached over the tailnet at 2026-09-11T05:3xZ)

- Uptime 1 week 3 days; 12 containers healthy for 10 days; `unless-stopped` restart policy on db and storage.
- Listeners: tailnet IP `:53 :6543 :8000`, loopback `:6543 :8000`, sshd `0.0.0.0:22`; ufw active with *only* `Anywhere on tailscale0` allowed; fail2ban inactive. Public probe from the internet: 22/80/443/53/5432/6543/8000 closed.
- Timers: only Ubuntu defaults (apt-daily, apt-daily-upgrade, logrotate, sysstat, e2scrub, dpkg-db-backup). No cron entries. `unattended-upgrades` enabled (auto-reboot setting not present → default off).
- Backups: `/opt/rora-data/backups` **empty** (created 2026-08-31). `/home/ubuntu/rora-backups/` holds two manual snapshots from cutover day (`ovh-pre-final-refresh-20260903T185333Z`, `ovh-post-cutover-20260903T221207Z`: 31 MB `pg_dump` custom-format + storage census + SHA256SUMS), 57 MB total, nothing newer. No dump/backup script under `/opt/rora-data` (scripts/ and health/ directories are empty). Postgres `archive_mode=off`.
- Volumes: db 401 MB, storage 219 MB; disk 13 GB / 96 GB used.

## Database metadata (Postgres 17.6 via the tailnet pooler, `application_name=recon-readonly`)

- 222 public tables, 221 with RLS, 162 policies. `USING(true)` policies: `user_profiles.authenticated_select`, `waitlist_signups` anon INSERT — both intentional. The August findings (`verse_invites USING(true)`, `verse_chat_rooms` ↔ `room_members` recursion) are repaired in the live policies (owner-scoped invite policies; `owns_verse_of_chat_room` / `is_active_chat_room_member` definer functions).
- anon holds INSERT/UPDATE/DELETE/TRUNCATE grants on 84 tables and SELECT on 83 (Supabase default privileges) — every one RLS-gated; only relevant if the PostgREST gateway were ever exposed (it is tailnet-only and the browser bundle carries no Supabase URL/key).
- 187 functions executable by PUBLIC: pgvector/pg_trgm operators plus ~20 app functions (`toggle_like`, `create_friendship`, `revoke_user_sessions`, `rora_delete_user_dependents`, …); none SECURITY DEFINER except `get_app_user_id`, so they run under the caller's RLS. `account_is_hidden` is SECURITY DEFINER (intended).
- Storage buckets all private; `rora-media` MIME allowlist `image/*, video/mp4, video/webm`, 50 MiB.
- `owned_media_objects`: 312 `independent` + 135 `owner` in `rora-media`; 8 `media_delivery_reviews`, all with `review_until = 2027-09-10T17:11:43Z`; 0 active copyright restrictions; 0 holds.
- `media_cache_invalidation`: scope `media`, generation 298 == processed 298, attempts 74, updated 2026-09-11T01:48Z → the cleanup/purge scheduler runs in production. `media_object_cleanup`: 6 removed + 4 retained, 0 pending, last completed 2026-09-10T18:23Z. `media_upload_stages`: 1 published (2026-09-10T19:44Z).
- Lifecycle: `account_deletion_requests` 0 rows; `account_erasure_ledger` present; `platform_heartbeats` last tick **2026-09-03T19:35Z**.
- Moderation: `content_reports` 0, `verse_moderation_reports` 0, `appeal_submissions` 0, `moderation_media_jobs` 0, `user_blocks` 0, `bug_reports` 4, `feedback_submissions` 2, `privileged_sessions` live 0.
- Feed functions: `all_posts_with_users_and_likes` and `all_verse_posts_with_users_and_likes_v2` reference neither `user_blocks` nor `account_is_hidden`; `verse_feed_candidates_v1` references moderation state only. `account_is_hidden` is applied by write guards, purge, media availability and lifecycle functions (10 functions), not by feed reads.
- Legal: `legal_current_documents` matches the shipped catalog (`terms:2026-03-12`, `privacy:2026-09-05`, legacy cutoff 2026-09-07T16:51Z); 2 `legal_acceptance_events` (both `existing_user`).
- Accounts: 40 rows, 38 with NULL `birth_date`, 0 `eligibility_review_required`, 37 email-verified, `created_via` password 29 / discord 7 / null 4; last login 2026-06-17; 76 session rows (expiries 2026-09-26 … 2026-10-11).
