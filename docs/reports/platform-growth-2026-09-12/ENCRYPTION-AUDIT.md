# Rora — Data-at-Rest Encryption Audit (read-only, 2026-09-12)

Scope: production data plane (self-hosted Supabase on the OVH VPS `rora-data-vps`), the Railway backend
(`backend-logic`), Redis, Storage, logs, backups. Nothing was modified. No secret value was printed;
all value classifications below come from in-process regex checks (scripts in this scratchpad:
`db_intro.cjs`, `db_cols.cjs`, `db_follow.cjs`, `db_fn.cjs`; raw outputs `db_cols.out`, `db_follow.out`).

## 0. Headline

1. **Nothing is encrypted at rest below the application.** Postgres data (427 MB) and Storage bytes
   (222 MB) sit on a plain ext4 root partition of a single 100 GB disk; no LUKS/dm-crypt, no Postgres
   TDE, `pgsodium` not installed, `supabase_vault` installed but holds 0 secrets.
2. **The session store is the single worst finding**: `public.session.sid` is the raw session id and
   `sess` is plaintext JSON carrying `user.{id,email,role,...}`. A DB read = immediate takeover of every
   live session (≈147 rows, 85 with a payload, ~80% of sampled rows carry a signed-in user).
3. Application-level crypto that exists is sound where it exists: bcrypt (cost 10 users / 14 portal),
   AES-256-GCM for privileged TOTP secrets and connector tokens, sha256 for high-entropy tokens,
   HMAC-tokenized signup eligibility, OAuth provider tokens never persisted, pino log minimization.
4. **No backups run.** `rora-recovery.timer` is `disabled/inactive`, its destination mount does not
   exist, config example has `approved:false`. The only active timer is `dpkg-db-backup`.
5. Plaintext personal data: ~250 email rows across 6 tables, `rora.birth_date` (4 rows, growing),
   DMs/main messages/verse chat (115 rows + inbox previews), IPs + user agents in 5 audit/moderation
   tables, and a stale `migration_backup` schema duplicating messages/sessions/profiles.

## 1. Database layer

| Item | Finding | Evidence |
|---|---|---|
| Version | PostgreSQL 17.6 (`supabase/postgres:17.6.1.136`, container `supabase-db`) | `db_intro.cjs`; `docker ps` on VPS |
| Hosting | Self-hosted Supabase docker stack on OVH VPS, Ubuntu cloud image, kernel 7.0.0-14-generic; reachable only over Tailscale (`ufw`: allow on `tailscale0` only — public :22 times out) | ssh via tailnet peer `rora-data-vps` |
| Extensions | `pgcrypto@1.3`, `supabase_vault@0.3.1`, `pg_trgm`, `vector@0.8.2`, `pg_net`, `pg_stat_statements`, `uuid-ossp`. **`pgsodium` available, NOT installed.** No `pg_tde`. `vault.secrets` = 0 rows | `pg_extension`, `pg_available_extensions` |
| pgcrypto in use? | No function in `public/auth/storage` calls `pgp_sym_encrypt/decrypt`, `encrypt(` or `crypt(`; `save_user` inserts `p_password` as given (already a bcrypt hash) | `db_fn.cjs` keyword scan |
| SSL | `ssl = off`, cert/key empty; all 31 client backends `pg_stat_ssl.ssl = false`. Transport relies on WireGuard (Tailscale) between Railway bridge and VPS; inside the docker network it is plaintext | `pg_settings`, `pg_stat_ssl` |
| Other settings | `password_encryption = scram-sha-256` (good); `log_statement = ddl`; `log_min_duration_statement = -1`; `data_checksums = off`; `wal_level = logical`; `archive_mode = off`; `listen_addresses = *` (container only; host publishes `:6543` pooler and `:8000` envoy on the tailnet IP + loopback) | `pg_settings`, `docker ps` |
| Disk | One disk `sda`: `sda1` ext4 `/` (98.9 G), `sda13` ext4 `/boot`, `sda15` vfat. `/etc/crypttab` empty, `dmsetup status` → "No devices found", `/dev/mapper` has only `control`. **No LUKS anywhere.** No swap configured (no swap-leak channel) | `lsblk -f`, `/etc/fstab`, `dmsetup` |
| Data location | Postgres: bind mount `/opt/rora-data/supabase/volumes/db/data` → `/var/lib/postgresql/data` (mode 700, 427 MB). Storage: bind `/opt/rora-data/supabase/volumes/storage` → `/var/lib/storage` (mode 755 root, 222 MB). Named docker volumes only `supabase_db-config`, `supabase_deno-cache` | `docker inspect` |
| Secrets on host | `/opt/rora-data/supabase/.env` (600 ubuntu) holds the stack's JWT/service-role/DB secrets on the same plaintext disk; operator user has passwordless sudo | `stat` |
| Roles | `postgres` (BYPASSRLS) is what `DATABASE_URL` uses for the session store; `supabase_admin` SUPER; `supabase_read_only_user`, `supabase_etl_admin` BYPASSRLS; `authenticator` for PostgREST. Backend PostgREST client is `service_role` (`shared/db.js:19-45`) | `pg_roles` |
| pg_hba | `pg_hba_file_rules` not readable as `postgres` (42501) — **not verified** | |
| Provider-side encryption | OVH block-device encryption: **not verified** (nothing in repo/docs claims it) | |
| Extra copies inside DB | schema `migration_backup` (16 tables): `session`(3), `dm_messages`(1), `main_messages`(5), `user_profiles`(6), `rora_posts`(52) … from the 2026 URL-rewrite migration | `information_schema` |

DB size 319 MB; 227 public tables; GoTrue `auth.*` tables all 0 rows (unused).

## 2. Sensitive column inventory (public schema; rows ≈ `n_live_tup`)

Legend: PT = plaintext. "RLS" = row security enabled (all tables below have it; `force` only on
`account_deletion_requests`, `verse_audit_events`, `verse_moderation_reports`). Grants: `rora`,
`dm_messages`, `pending_signups` grant SELECT to `anon`/`authenticated` (policy-gated; prior audits say 0
exposed) — `session` and `privileged_accounts` are `postgres`/`service_role` only.

### (a) Credentials, secrets, sessions
| Table.column | Type | Rows | Protection |
|---|---|---|---|
| `rora.password` | text | 40 | bcrypt `$2b$`, cost **10** (`authOnboardingService.js:442,1134`; `accountSecurityService.js:173,301`) |
| `pending_signups.password_hash` | text | 73 | bcrypt cost 10 |
| `session.sid` / `session.sess` | varchar / json | ≈147 (85 with payload) | **PT.** `sid` is the unsigned session id (cookie = HMAC-signed sid, `SESSION_SECRET`); `sess` keys: `cookie,user{id,username,email,role,pfp,banner,bio,name,isBacker,…},lastActivity,_validatedUser*,_accountBlock*,device{label,network(/24 prefix),signedInAt},oauthIntent{…},oauth2:<provider>{state}` (`server.js:194-236`) |
| `privileged_accounts.password_hash` | text | 1 | bcrypt cost **14** (`privilegeAccountModel.js:16,138`) |
| `privileged_accounts.totp_secret` | text | 1 | **AES-256-GCM** `iv:tag:ct` base64; key `PRIV_TOTP_ENCRYPTION_KEY` (32-byte hex, env) (`privilegeAccountModel.js:23-60`) |
| `privileged_accounts.ip_allowlist` | jsonb | 1 | PT (by design) |
| `privileged_sessions.session_token_hash`, `.step_up_token_hash` | text | 27 | sha256 of 48/32 random bytes — adequate (`privilegeAuthService.js:50-54,332-341`) |
| `privileged_execution_intents.intent_token_hash` | text | 0 | sha256 of 32 random bytes (`executionIntentService.js:86,135`) |
| `user_connectors.access_token_enc`, `.refresh_token_enc` | text | 0 | AES-256-GCM, key `CONNECTOR_TOKEN_ENC_KEY` (`spotifyConnectorService.js:23,31-70`) |
| `oauth_identities` | — | 8 | `provider, provider_user_id, email` only — **no OAuth tokens stored**; passport verify callbacks discard `accessToken/refreshToken` (`passportSetup.js:77-82,123-145`) |
| `email_verification_codes.code_hash` | text | 107 | **unsalted sha256 of a short code** (`accountSecurityService.js:52`, `identityService.js:630`, `authOnboardingService.js:55`) — offline-brute-forceable, but single-use, attempt-capped, expiring |
| `verse_invites.token` | text | 18 | **PT** 32-byte base64url (`verseService.js:18538`, `inboxService.js:1730`) — invite hijack if DB read |
| `backer_claim_codes.code_hash`, `username_reservations.claim_code_hash` | text | 4 / 1 | sha256 + prefix/last4 (`backerClaimCode.js:41`, `usernameReservation.js:56`) |
| `signup_eligibility_decisions.session_key`, `.birth_hash` | text | 1 | sha256(sessionID) and HMAC-SHA256(sessionID, birthDate) — tokenized, no raw birthday/email/IP (`signupEligibilityService.js:10-14`) |
| `legal_admin_tasks.lookup_email_hash` | text | 0 | unsalted sha256(email) (`contactAccessService.js:22`) — rainbow-table-able |

### (b) Special-category / minors
| `rora.birth_date` | date | 4 non-null of 40 | **PT** via `save_user(p_birth_date)`; trigger `registration_birthday_required` makes it mandatory going forward |
| `rora.eligibility_review_required/_reason/_reference` | bool/text/uuid | 40 | PT (age-review state) |

### (c) Private communications (all PT)
| `dm_messages.content`, `.media_url`, `.attachments` | text/jsonb | 44 (+1 in `migration_backup`) |
| `main_messages.body`, `.meta`, `.attachments` | text/jsonb | 23 (+5 backup) |
| `verse_chat_messages.content`, `.media_url` | text | 48 |
| `inbox_events.message`, `.resolved_message`, `.body_preview` | text | 76 (15 previews) |
| `notifications.message` | text | 41 |
| `user_case_notes.body`, `appeal_submissions.appellant_statement/review_notes`, `content_reports.details`, `verse_moderation_reports.details/resolution_note` | text | 0 today |
| `bug_reports.description/resolution_notes`, `feedback_submissions.body`, `verse_presence_traces.note` | text | 4 / 2 / 3 |
| `verse_search_history.query_text` (+ trigram index) | text | 3 |
| Storage objects: `rora-media` 459, `channel-hub-attachments` 8, `rora-resource-private` 4 — all buckets `public=false`; bytes plaintext on disk; served through the backend gateway (`mediaArch/storageObjectStream.js:157,284`), private attachments via `.download()`/short signed URLs (`privateAttachmentStorage.js:60,82`, `resourceStorage.js:156`) |

### (d) Contact identifiers (all PT)
| `rora.email` (+`name`,`username`) | 40 | unique index `lower(email)` |
| `pending_signups.email` (+`provider_user_id`) | 73 | index `lower(email)` |
| `email_verification_codes.email` | 107 | index `lower(email)` |
| `oauth_identities.email` | 8 | |
| `waitlist_signups.email`, `.name`, `.instagram_handle`, `.reason` | 24 | unique index on raw `email` |
| `username_reservations.reserved_for_email`, `.reserved_for_name` | 1 | index on raw column |
| `username_reservation_requests.kickstarter_email/_backer_name` | 0 | |
| `session.sess.user.email` | ~32/40 sampled | duplicate of the email in every session row |
| `user_profiles.bio`, pictures, `privacy_settings` | 40 | PT |

### (e) Audit / legal / telemetry
| `privilege_audit_log.payload` (jsonb), `.ip_address`, `.session_id` | 238 | payload minimized by `shared/minimizeAuditPayload.js` (strips email/body/name/etc.); **IP PT** |
| `moderation_events.ip_address`, `.session_id`, `previous/new_state` | 169 (149 IPs) | **IP PT** (`moderationArch/shared/audit.js:53`) |
| `privileged_sessions.ip_address`, `.user_agent` | 27 | PT |
| `privileged_ops_runs.ip_address` | 16 | PT |
| `verse_owner_audit_events.before/after_state/metadata`, `verse_audit_events.metadata` | 882 / 108 | PT jsonb |
| `legal_closed_rights_records`, `legal_admin_tasks` | 0 | reference-only design (no bodies) — good |
| `user_verse_activity_events.context`, `friend_activity_events.payload` | 618 / 1107 | behavioural PT |
| `platform_observations` etc. | 124 k | fingerprints/hashes, no PII observed |
| Vector embeddings of user content (`verse_feed_post_features.txt_emb/img_emb`, `verse_search_history.query_emb`, …) | thousands | derived data; cannot be encrypted and still ANN-searched |

## 3. Application crypto already present (one line each; key = env var name)

- Passwords: `bcrypt` cost 10 (users), 14 (privileged portal). Hash happens in Node; `save_user` SQL just stores it. Compare sites: `mainController.js:838`, `identityService.js:229`, `accountLifecycleService.js:33`, `accountDeletionService.js:113`, `accountSecurityService.js:168,450`, `authOnboardingService.js:1438`, `roraShell/shellService.js:62`.
- Privileged TOTP: AES-256-GCM, 12-byte IV, `iv:tag:ct`, key `PRIV_TOTP_ENCRYPTION_KEY` (`privilegeAccountModel.js:23-60`); TOTP = RFC 6238 HMAC-SHA1 (`:105`); `timingSafeEqual` (`:128`).
- Connector tokens (Spotify): AES-256-GCM, key `CONNECTOR_TOKEN_ENC_KEY` (`spotifyConnectorService.js:23-70`); OAuth `state` via `randomBytes(16)`.
- Privileged sessions / step-up / execution intents: `randomBytes(48|32)` → sha256 at rest; `timingSafeEqual` on verify (`privilegeAuthService.js`, `executionIntentService.js`).
- Express session: `SESSION_SECRET` signs the cookie only (`server.js:61,195`); store payload is plaintext (`connect-pg-simple`, `server.js:227-236`).
- Signup eligibility: sha256(sessionID) key + HMAC-SHA256(sessionID, birthDate) (`signupEligibilityService.js:10-14`).
- Verification / claim / backer codes: unsalted sha256 (files above).
- Media references: HMAC-SHA256 tag, key derived from `RORA_MEDIA_REFERENCE_SECRET` else `SESSION_SECRET` (`mediaReference.js:108-170`); delivery tickets AES-256-GCM from the same secret (`mediaDeliveryProgress.js:6-27`).
- Verse config invalidation HMAC from `SESSION_SECRET` (`verseEventInvalidation.js:51-81`).
- Legal privacy-response artifacts: AES-256-GCM with a random per-case key written to a separate file outside the repo, mode 0600 (`shared/privacyResponse.js:55-70`) — filesystem artifacts only.
- Backup sealing (designed, not running): `openssl cms -encrypt -aes-256-gcm` to a recipient certificate (`infra/vps/recovery-backup.py:15-25`); bundle includes `supabase/.env` (`:82`).
- CSRF double-submit, OAuth state, account-link tokens: `randomBytes` + `timingSafeEqual` (`csrfDoubleSubmit.js`, `oauthStateStore.js`, `oauthAccountLinkService.js`).
- Key custody: all keys are flat env vars on Railway (and in the dev `.env`). No KMS, no key id/version inside any ciphertext format, no rotation tooling. `verifyBackendProductionLayout.mjs` requires only `SESSION_SECRET`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL`, `NODE_ENV`.

## 4. Other stores

- **Redis** (Railway, `REDIS_URL`): rate-limit counters `INCR/EXPIRE` (`shared/rateLimit.js:180`; privileged login limiter keyed on IP+username, `privilegeAuthService.js:29`); realtime bus pub/sub frames `{from,topic,event,data,audienceUserId}` — doorbells only, `emitMainThreadMessage` deliberately sends no body (`realtimeEmit.js:130-135`); privilege stream invalidations (`privStreamBus.js`). **No sessions or tokens in Redis.** Redis-side persistence/encryption: not verified.
- **Storage**: three private buckets; no client-side encryption anywhere (no `crypto.subtle`/libsodium in `rora-frontend` or `rora-admin-portal`); browser never talks to PostgREST/Storage directly (no `@supabase/supabase-js` in either frontend); `imgproxy` container present. Bytes on the plaintext host disk.
- **Logs**: pino wraps every log call, child binding and free-text through `minimizeLogFields`/`sanitizeLogText` (`shared/logger.js:7-13`, `shared/logPrivacy.js`) — drops `authorization/cookie/password/token/...` keys, URLs, Bearer values; requests logged as method+route only; errors as type/code/frames. Audit payloads pass `minimizeAuditPayload`. Postgres `log_statement=ddl` (no DML text). Railway/container log retention: not verified.
- **Backups**: none active. VPS: `rora-recovery.timer` disabled/inactive, `/mnt/rora-approved-recovery` absent, `/opt|/etc|/var/lib/rora-recovery` exist (root-only), no crontab, only `dpkg-db-backup.timer`. Design in `infra/vps/recovery-backup.py` (pg_dump -Fc + roles + config + storage bytes via authenticated API, CMS-sealed, retention 1-30). `infra/standby/` is the earlier logical-replication warm-standby package (managed Supabase is now the frozen rollback). Local dev `backend-logic/uploads/` holds only `.gitkeep`.

## 5. Legal exposure ranking ("if the DB/disk is read")

1. **Sessions (a) — CRITICAL.** Raw `sid` + plaintext `sess` → live account takeover for every active user, plus emails/roles in bulk. Cheapest fix with the largest payoff.
2. **Private communications (c) — HIGH.** DMs, main messages, verse chat, inbox previews, notifications all plaintext (+ duplicates in `migration_backup`). Volume is small today (≈230 rows) but it is the category with the strongest confidentiality expectation.
3. **Minors / birth dates (b) — HIGH sensitivity, low volume.** `rora.birth_date` plaintext and mandatory for new accounts; combined with `eligibility_review_*` it is an age-verification record.
4. **Contact identifiers (d) — MEDIUM-HIGH.** ~250 plaintext email rows + names; breach-notification trigger under GDPR/UK GDPR; waitlist and Kickstarter tables include external identities.
5. **Audit/legal (e) — MEDIUM.** IPs and user agents (personal data) in five tables; audit payloads are already minimized; legal case tables are reference-only.
6. **Credentials & secrets (a, rest) — LOW-MEDIUM.** bcrypt is adequate (cost 10 is the OWASP floor; consider 12 or argon2id); privileged portal is well protected; verification-code hashes are weak but short-lived; `verse_invites.token` plaintext; the stack `.env` on the same disk means disk theft yields the service-role key regardless.
7. **Vector embeddings** of user content are an under-appreciated leakage channel (inversion attacks) and cannot be encrypted without losing ANN search — document, do not encrypt.

Already adequate: password hashing; privileged-portal TOTP/session/intent handling; eligibility tokenization; claim/backer code hashing; OAuth tokens not persisted; connector-token encryption; log and audit minimization; private buckets behind the gateway; Tailscale-only network ingress.

## 6. Encryption-layer options for this stack

### (i) Volume encryption on the VPS (LUKS / dm-crypt)
- Shape: the host is a single-partition cloud image, so the realistic path is a **second OVH block volume (or a LUKS-formatted loop file) mounted at `/opt/rora-data`**, migrated by stopping the stack, rsyncing, remounting, and re-verifying with `infra/vps/verify-rora-data.sh`/`verify-storage.mjs`. Unlock policy is the real decision: manual unlock at every reboot (operator-gated availability) vs. network-bound unlock (tang/clevis) vs. key in `/etc` (which defeats the purpose).
- Protects against: disk/snapshot/decommission theft, provider-side image copies, offline volume exfiltration — and it covers **Storage bytes and WAL and the `.env`**, which app-level encryption cannot.
- Does not protect against: any live compromise (SSH/root, `docker exec`, DB credentials, PostgREST service key, Railway env leak, SQLi), backups, logs, hypervisor memory reads.
- Effort **1-2 days**, risk low-medium (one downtime window; boot-time unlock dependency; rerun the parity certification). No application change.

### (ii) Postgres-level column encryption (pgcrypto / pgsodium TCE)
- `pgp_sym_encrypt` needs the key in SQL: as a parameter it flows through Supavisor + PostgREST RPCs and can surface in `pg_stat_statements`/error logs; a per-session GUC is impractical under transaction pooling. `pgsodium` TCE (available, not installed) keeps its root key in a server-side script/file on the **same host** — it only defends against logical dumps, not host compromise, and Supabase is deprecating it.
- Breaks: `lower(email)` unique indexes and every PostgREST `.eq/.ilike` on encrypted columns; SQL functions that read the column (`save_user`, `admin_privacy_candidates_internal_v1`, `admin_json_mentions_subject_v1`, the 20 functions touching message tables such as `apply_channel_hub_message_send`); triggers on `rora` that read `birth_date` (`registration_birthday_required`, `corrected_age_privacy`).
- Effort **4-8 days**, risk medium-high. Not recommended as the primary layer; at most use `vault` for storing the app KEK if a KMS is unavailable.

### (iii) Application-level field encryption (recommended primary)
Design: AES-256-GCM envelope — per-row DEK wrapped by a versioned KEK from env (`RORA_FIELD_KEK_V1`; ciphertext format `v1.<kid>.<iv>.<tag>.<ct>` so rotation is possible — today's `iv:tag:ct` formats carry no key id). Equality lookups via **blind index** `HMAC-SHA256(RORA_BIDX_KEY, normalize(value))` in a sibling column, with the unique index moved onto it. One codec module (`shared/fieldCrypto.js`) + a `pg`-based backfill script (the `DATABASE_URL` path already exists for the session store).

Columns that need a blind index because code filters on them:
| Column | Filter sites | Note |
|---|---|---|
| `rora.email` | `identityModel.js:44 .eq("email")`, `:72 .ilike("email")`; `roraShell/shellModel.js:20,33,37` (`email.eq.` inside `.or()`); `contactAccessService.js:27 .ilike('email', escaped)` (exact match) | replace `rora_email_lower_uniq` with unique on `email_bidx`; the legacy `roraShell` path should be retired rather than ported |
| `pending_signups.email` | `authOnboardingModel.js` (index `lower(email)`) | |
| `email_verification_codes.email` | `authOnboardingModel.js:83,110 .ilike("email")` | |
| `waitlist_signups.email` | `waitlistRoute.js` (unique raw index) | |
| `username_reservations.reserved_for_email` | `adminOpsService.js:393` **substring** `ilike %x%`; `scripts/reissueUsernameReservationClaimCode.js:238` | substring search must become exact-match (or be dropped) |
| `legal_admin_tasks.lookup_email_hash` | `contactAccessService.js:22` | switch sha256 → keyed HMAC (same bidx key) |

Files/functions that change for (iii), by phase:
- **Phase A — sessions + tokens (1-2 d).** `server.js:227-236`: wrap `PgStore` (`get/set/touch/destroy`) to store `sha256(sid)` as `sid` and encrypt `sess`; drop `email/bio/pfp` from `req.session.user` where it is set (`identityService.js`, `authOnboardingService.js`) — `_validatedUserId` already carries identity. Hash `verse_invites.token` at rest (`verseService.js:18538`, `inboxService.js:1730`, invite lookup). Optional: salt verification-code hashes with the email (`accountSecurityService.js:52` etc.).
- **Phase B — emails + names (3-5 d).** `identityModel.js:27-80` (`saveUser/findUser/findUserByEmail`), `authOnboardingModel.js:77-115,245`, `roraShell/shellModel.js` (retire), `contactAccessService.js:22-27`, `adminOpsService.js:393`, `waitlistRoute.js`. SQL: replace the two `save_user(p_username,p_password,p_name,p_email[,p_birth_date])` overloads with a version taking `p_email_enc,p_email_bidx` (or a plain insert); rewrite `admin_privacy_candidates_internal_v1` / `admin_json_mentions_subject_v1(p_email)` to match on bidx; `create_legal_admin_task_v1(p_email_hash)` keeps working with the HMAC. Every `select("*")` consumer of `rora` decrypts through the codec. Backfill is trivial in size (40/73/107/24 rows); the risk is entirely in the auth code paths — `test:settings` (66 checks) and the signup/oauth test suites are the safety net.
- **Phase C — birth date (1-2 d).** Encrypt `rora.birth_date`, keep a plaintext derived `age_band`/`is_minor` boolean; rewrite triggers `registration_birthday_required` and `corrected_age_privacy` to check the derived field; `birthdayPolicy.js` computes it app-side.
- **Phase D — messages (3-5 d, highest risk).** `dm_messages.content`, `main_messages.body`, `verse_chat_messages.content`, `inbox_events.message/resolved_message/body_preview`, `notifications.message`. Writers: `messagingService.js`, the DM model, `inboxService.js`, and the SQL send path `apply_channel_hub_message_send` (must accept ciphertext; verify `allowed_contact_content_v1`, `contact_content_actor_v1`, `guard_blocked_contact_v1`, `risk_block_contact`, `guard_account_content_write` do not inspect `content` — they appear to check block/lifecycle state only, **not verified line-by-line**). Keep `media_url`/`media_storage_*` plaintext (`media_reference_index` triggers read them). No FTS index exists on message tables, so search does not break; realtime frames never carry bodies. AI moderation reads content in Node, so it keeps working. Also purge `migration_backup.*` copies.
- **Phase E — IP minimization (1 d).** `moderationArch/shared/audit.js:53`, `privilegeAuditService.js`, `privilegeAuthService.js`, `opsRunLedgerService.js`: store HMAC(ip) or the `/24` prefix `sessionDevice.js:69-96` already uses; keep raw IP only in `privileged_sessions` if the allowlist needs it.
- **Key management (1-2 d).** Versioned KEK env vars, a re-wrap script, and a documented rotation runbook; keep `PRIV_TOTP_ENCRYPTION_KEY`/`CONNECTOR_TOKEN_ENC_KEY` but migrate their formats to carry a key id.
Total ≈ **10-17 days**; risk medium (auth + chat paths), mitigated by dual-write/backfill/cut-over per column.

### (iv) What cannot be encrypted without breaking features
- `rora.username` / `user_profiles` display data: public, `ilike` searched (`identityModel.js:86,103`, `shareModel.js:213`, `privilegeRouter.js:3140,4740`), unique `lower(username)` — leave plaintext.
- Substring email search in admin ops (`adminOpsService.js:393`) — must be dropped or reduced to exact match.
- Sorting/grouping by `name`/`email` in admin listings — becomes app-side.
- `verse_search_history.query_text` with its trigram index — encrypt only if the index is dropped.
- Vector embeddings (`*_emb` columns, HNSW/IVFFlat indexes) — derived from content; encrypting kills ANN search.
- `storage.objects.name`/keys, `owned_media_objects.object_key` — identifiers the gateway routes on.
- Any column read by a SQL function or trigger (`save_user`, privacy-candidate functions, `rora` age triggers, the 20 message-table functions) until those are rewritten.
- PostgREST filters on any encrypted column other than equality via blind index; `ilike`/range filters are gone.

### Recommended order
0. **Now (≤ 0.5 d):** hash `session.sid` + encrypt `sess` (Phase A); it removes the takeover-on-read hazard. Enable the already-designed sealed backup timer with a recipient key held off-host — absence of backups is a larger legal/operational exposure than absence of encryption.
1. **LUKS volume for `/opt/rora-data` (1-2 d):** cheapest broad coverage, covers Storage bytes, WAL and the stack `.env`; no code change.
2. **App-level Phases B and C** (emails with blind index, birth date + derived age band).
3. **Phase D messages, then Phase E IPs;** purge `migration_backup`.
4. **Key rotation tooling / key ids;** move the KEK to a KMS-backed secret when one is available (Railway offers none natively).
5. Skip pgcrypto/pgsodium for columns; optionally use `vault` only as a KEK store.
6. Housekeeping surfaced along the way: raise bcrypt to 12 (or argon2id) on next password change; salt verification-code hashes; `ssl=on` inside the docker network is optional since the tailnet is already encrypted.

## Not verified
`pg_hba` rules; OVH provider-side disk encryption; Redis persistence/encryption on Railway; Railway and container log retention; contents of `/etc/rora-recovery` (root-only — timer is disabled regardless); exact behaviour of the message-table triggers/functions listed under Phase D; whether the dev machine's `.env` (which holds the production `DATABASE_URL`) lives on an encrypted disk.
