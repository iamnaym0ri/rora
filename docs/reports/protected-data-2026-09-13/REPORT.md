# Growth, recoverable backups and staged encryption — completion report, September 14, 2026

**Brief:** `docs/parking.md` (continuation of `docs/parking2.md`). **Serving in production:** backend `7d26fa12`.
**Candidate:** the head of `main`, not pushed (§9). **Companion files:** [HANDOFF.md](HANDOFF.md) (the one rollout
sequence and rollback), [THREAT-MODEL.md](THREAT-MODEL.md) (attackers and the coverage matrix),
[MESSAGE-FUNCTIONS.md](MESSAGE-FUNCTIONS.md) (the 30 message functions, reviewed), [privacy-r8-proposed.md](privacy-r8-proposed.md)
and [policy-redline.md](policy-redline.md) (the r8 candidate), and `evidence/` (receipts without private content).
**Closure pass, 14 Sept evening:** [CLOSURE.md](CLOSURE.md) settles the account-deletion checks, messaging seat
reopening and Privacy P10/P12. Sections 1, 3, 8, 9 and 10 below are updated to match.

Encryption here is server-side: Rora's backend holds the keys and decrypts what it needs. The same-server backups
do not survive loss of that server. Nothing in this report promises protection from breaches, complaints or lawsuits.
It records what the code, the database and the providers do.

---

## 1. Status

| Area | Implemented | Applied to production | Verified live | Waiting for your push |
|---|---|---|---|---|
| Invitation compatibility | hash-first lookup with a legacy fallback | 18 tokens hashed on 13 Sept | deployed path exercised with a synthetic legacy link (§2) | fallback turned off at rollout step 7 |
| Same-server backups | explicit `same_host` mode, day-based retention with a failure exception and review, restore tooling | job installed, timer enabled, config approved and key-tested; retention and review installed 14 Sept 22:18 UTC | scheduled and manual runs succeeded; a real point restored with Storage serving and denial (§3) | — |
| Recovery bundle | key pair made on the workstation; application keys included | certificate on the VPS, no private key there | fingerprints match on both sides | your retrieval |
| Message bodies and previews | sealed writers and readers, 30 functions reviewed, guards kept, backfill, retire, restore | columns, functions, guard exemptions and triggers (`protected-conversations-v1`); Main block guard (`main-message-block-guard-v1`, 14 Sept) | 29/29 schema checks; no new function executable by `anon` or `authenticated` | dual on push, backfill, retirement |
| Addresses, birthdays, address copies | sealed everywhere, settings copy removed, reservation search kept | columns, nullable readable columns, age guard, copy triggers (`protected-fields-v1`, `protected-fields-copies-v1`) | age-derivative guard enforced by the database now | sealed SQL, sealed modes, retirement |
| Sealed authentication | sealed readers for every auth and settings flow | — | 80/80 rehearsal on a restored production point with commit `ee792b75` (§6) | rollout steps 6–10 |
| Legacy `roraShell` login | removed | — | — | push |
| Legacy URL snapshots (`migration_backup`) | retirement migration and proof | **dropped** 06:10 UTC 14 Sept | verify 26/26 | — |
| Copies outside production | inventoried (§5.4) | — | — | your disposal decision |
| Audience cron | — | no schedule, no-op start command, staged deletion discarded | effective configuration read back (§7) | stays paused |
| Growth | ledger, split recent-accounts route, estimate labels | ledger live since 13 Sept | recent accounts and counts correct after sealing (rehearsal) | push |
| Account deletion purge | manifest fully classified; sealed subject address in cleanup; detachment guards (CLOSURE.md) | `purge-detachment-guards-v1`, `admin-erasure-subject-address-v1` (14 Sept) | worker proof 14/14 on the sealed schema; manifest 6/6 on the production catalog | push |
| Privacy r8 | candidate `privacy:2026-09-13.r8:fe243316a59ba868` | — | — | your review (§8) |

## 2. Invitation compatibility

**Outcome: the deployed build cannot open a migrated invitation, and no working invitation was affected.**

- The applied tokens migration (13 Sept, 17:39 UTC) moved all 18 `verse_invites.token` values into `token_hash`
  and `token_tail` and set `token` to NULL. The deployed build (`7d26fa12`) looks invitations up by `token` only.
- A synthetic legacy invitation was run through the deployed API. It was single-use, expired after ten minutes,
  sat on a test Verse and was deleted afterwards. Its token was never recorded. Only the lookup was exercised in
  production; audience checks and acceptance were proved in isolation.

  | Case, deployed build | Answer |
  |---|---|
  | plaintext row, as the old build mints it | 200, Verse preview |
  | the same row after the migration's hash-and-clear | 404 `INVITE_NOT_FOUND` |
  | unknown token | 404 `INVITE_NOT_FOUND` |
  | expired plaintext row | 410 `INVITE_EXPIRED` |
  | expired row after hash-and-clear | 404 `INVITE_NOT_FOUND` |

- All 18 migrated invitations had already expired. The latest expiry was 3 Sept 03:20 UTC, ten days before the
  migration, and none was usable then or now. The only visible change for those dead links is "expired" becoming
  "not found". The earlier report's blanket "compatible with the deployed code" was wrong for migrated rows and is
  corrected here.
- **Fix.** No database repair exists, because the original tokens cannot be recovered by design, and none is
  needed for any live link. Invitations the deployed build mints now still carry `token` and resolve. The
  candidate looks up by hash first and falls back to `token` while `RORA_INVITE_LEGACY_LOOKUP` is on. The rollout
  backfill hashes leftovers, and step 7 turns the fallback off.
- **Proofs.** `tests/inviteTokens.pgproof.mjs` (7) covers old and new formats, invalid, expired and revoked links,
  use-limit concurrency and fallback removal. `tests/inviteLookup.test.mjs` (4) covers the lookup order. The
  rehearsal resolved a hashed invitation with the fallback off.

## 3. Same-server backups and recovery

### The job

| Item | Value |
|---|---|
| Script and units | `/opt/rora-recovery/recovery-backup.py`, `rora-recovery.service`, `rora-recovery.timer` (installed files equal `infra/vps/`) |
| Mode | `destinationMode: same_host`. The destination must be a root-owned 0700 directory that does not overlap the database or Storage sources. `independent_mount` still requires a real mount point. |
| Location | `/var/backups/rora-recovery` on `rora-data-vps`; points are root-owned 0600 files |
| Schedule | daily at 04:15 UTC plus up to five minutes, `Persistent=true`; next run 15 Sept 04:17 UTC |
| Retention | `keepDaily: 7`, the existing MVP default (not a legal requirement and not an earlier owner decision). Since 14 Sept 22:18 UTC it means: keep the newest point of each of the seven most recent UTC days (today and the six before it) and remove every other point, on every run, successful or failed, under the job's lock and only for an approved destination. The most recent successful point is kept whatever its age: while backups fail it is the last usable point, so it stays and the review is escalated, and the next successful run removes it. Before that date the rule kept the seven newest points by name and removed nothing while failing (CLOSURE.md). |
| Review | written to `status.json` as `review` (`required`, `escalated`, `reasons`, `since`, `escalatedSince`, then `lastIncident`) and logged at journal priority 3, or 2 when escalated (`journalctl -p err -u rora-recovery`). Required for a failed run, retention not applied, a newest point older than 26 h, unrecognized files, no usable point, a future-dated point, or the last usable point kept past the window; escalated for the last four, retention not applied, or a newest point older than 36 h. The rollout's preflight, seal-precheck and post-verify require it clear. |
| Contents | database dump, roles, every Storage object, and 15 data-plane configuration files (`supabase/.env`, both compose files, the gateway, database-init and pooler configuration), with a SHA-256 for every file |
| Encryption | CMS enveloped data, AES-256-GCM, to certificate `CN=Rora-Recovery`, SHA-256 fingerprint `0A:ED:5C:B3:62:F7:17:D2:0E:D9:01:F1:4F:D6:6B:20:8B:05:CC:4B:D5:CC:FE:6E:0D:BB:12:61:50:17:96:63` |
| Safety | exclusive lock against overlapping runs; refuses when free space is under twice the expected size; a point is written to a pending file and renamed only once sealed; retention never removes the newest completed point, a link, a pending file or a name the job does not write; a failure writes `state: failed` with the first failure time and the last success; the unit runs at idle I/O priority with CPU and memory caps and a read-only system |
| Headroom | 96 GB volume, 83 GB free; a point is about 113 MB |
| Independence | the essential deletion and safety workers never read the backup status |
| Limit | the points **do not survive loss of the VPS together with its disk** |

**Retained points after the 14 Sept 22:18 UTC run:**

| Point | Bytes | How it was made |
|---|---|---|
| `rora-recovery-20260913T234700Z.cms` | 113,349,368 | second manual run on 13 Sept |
| `rora-recovery-20260914T221815Z.cms` | 114,879,919 | the run that installed retention; succeeded in 24.6 s with 471 objects |

That run removed `rora-recovery-20260913T234539Z.cms` (the first run, and the point restored below) and
`rora-recovery-20260914T041639Z.cms` (the first scheduled run), each because a newer point exists for the same UTC
day. The remaining points come from the same job and certificate.

`approved` and `keyRecoveryTested` were set to true only after the real key opened a real point in a separate process.

### Restore results

- **Storage API, real point** (`evidence/storage-api-restore-2026-09-14.json`). Point `20260913T234539Z` was restored in
  an internal Docker network with no published ports. The database went through `restoreQuarantine.mjs`, which
  applied current deletion and restriction state first (receipt state `quarantine_only`; 41 accounts; all three
  buckets private). Storage objects were re-uploaded through `supabase/storage-api:v1.60.4` with
  `infra/vps/import-storage.mjs` behind a proxy standing in for Kong. All 471 objects came back with the right hash
  and size; ranges and HEAD worked. Six outsider attempts were refused: no credential, the anon key, a forged
  service token, the public URL form, the authenticated form without a credential, and listing without a credential.
  A synthetic sealed address opened only with the bundle keys; wrong keys and no keys failed with distinct errors.
  Everything was removed afterwards.
- **Sealed-runtime rehearsal** (`evidence/sealed-runtime-rehearsal-2026-09-14.json`, 80/80, commit `ee792b75`). The same
  point was restored, the whole rollout was run, and the result was sealed again with the production backup tool
  and the real certificate. It was then decrypted in a separate process with the bundle key, and its sealed message
  and address opened only with the bundle keys.
- A restored copy still contains what was deleted while that point was retained: normally about seven days, longer
  while backups fail. The restore overlay stops that data from being served; it does not erase it from the point.

### Recovery bundle — location, retrieval and custody

- **Location:** `~/.config/rora/recovery/` on this workstation (directory 0700). The archive
  `rora-recovery-bundle-2026-09-13.tar` (0600) holds `recipient.key` (RSA-3072, no passphrase), `recipient.crt`,
  `app-keys.env` (`RORA_DATA_KEY_ACTIVE`/`_K1`, `RORA_INDEX_KEY_ACTIVE`/`_K1`, `RORA_VERIFIER_KEY_ACTIVE`/`_K1`) and
  `README-RESTORE.md` (retrieval, handling, and the full restore procedure).
- **Archive SHA-256:** `4d520b289ea67536172423ddfadc33bf849e6b6fc6bc4c3578b3ef951e3d7863`
- **Retrieval:** in Windows File Explorer, copy
  `\\wsl.localhost\Ubuntu\home\iamnaym0ri\.config\rora\recovery\rora-recovery-bundle-2026-09-13.tar` onto an encrypted
  place you control, such as a BitLocker drive or a password-manager attachment. Or run
  `scp -P 4367 iamnaym0ri@127.0.0.1:.config/rora/recovery/rora-recovery-bundle-2026-09-13.tar .` from PowerShell on
  the same machine. Then compare `Get-FileHash` with the SHA-256 above.
- **Handling:** the key has no passphrase. Anyone with it and a point can read that database copy and the data
  plane's credentials inside it; with `app-keys.env` too, they can read the sealed columns. Keep this workstation copy
  until the rollout finishes, because the rollout compares key fingerprints against it.
- **Custody status: prepared for owner retrieval.** No retrieval has occurred, and no custody receipt exists.
- Verified today: the archive extracts to files identical to the bundle, the key pairs with the certificate, the
  VPS certificate has the same fingerprint, no private key exists under `/etc/rora-recovery` or
  `/var/lib/rora-recovery`, and the bundle's key fingerprints equal both the workstation environment and Railway.
- The workstation environment file that also holds these keys (`backend-logic/.env`) and the managed-project
  credentials backup beside it were readable by other local users (0644). Both are now 0600.

## 4. Messages, previews, attachments and metadata

**Covered:** DM bodies (`dm_messages.content`), Verse room and Channel Hub messages (`verse_chat_messages.content`),
Main messages (`main_messages.body`), DM thread previews (`dm_threads.last_message_text`) and activity previews
(`verse_activity_events.payload.messagePreview`). The markers `[attachment]` and `[media]` stay readable.

- **Binding.** Each value is an AES-256-GCM envelope bound to its table, row id and field; an activity preview is
  bound to its recipient and object. Ids are fixed before sealing: DM and Verse ids are random UUIDs, Main ids come
  from `allocate_main_message_id_v1()`, and a Channel Hub send passes `p_message_id` with `p_content_enc`. A replayed
  send returns the original message.
- **Function review.** [MESSAGE-FUNCTIONS.md](MESSAGE-FUNCTIONS.md) records all 30 functions, with membership,
  blocking, lifecycle, validation, size, idempotency and transaction behavior for each. None makes a decision from
  message words. The changes are listed there.
- **Guards kept.** The deletion-window guard, the block guard, media authority and upload finalization still refuse
  real writes. They exempt only a *representation-only* update, meaning an envelope added beside unchanged text, text
  emptied beside the same envelope, or text restored beside it. The proof shows an insert and an edit in a blocked
  thread, and an edit in a deletion window, are still refused, while sealing, retiring and restoring there succeed
  without touching the media cache generation.
- **Readers.** Bodies are opened after authorization. The moderation reveal writes an audit line naming the subject
  and reason, never the text, and an unopenable body shows as `message_unreadable`. Realtime frames strip envelopes.
  The Main thread list opens one message per thread, not the 3,000 rows it scans for unread counts.
- **Search and exports.** No database function or backend route searches or exports message bodies, so there is no
  search to preserve.
- **Staging.** Dual writes store both forms. The backfill uses compare-and-set, so an edit between its read and its
  write is not overwritten, and an interrupted batch simply re-runs. Retirement opens each envelope and compares it
  before emptying the text, and never retires over a corrupted envelope. Restore writes the text back. Triggers drop
  a stale envelope when an older writer changes text, and the account purge drops the preview envelope. An empty body
  is valid only with an envelope where the table allows empty text.
- **Not covered:** file bytes and attachment metadata (name, type, size, hash, object key), routing identifiers (who
  wrote to whom, when, membership, read state), and shared-post text inside a Main message, which copies content
  already visible to its audience. Inbox and notification text carry no private message text; the event types were
  checked. These stay protected by access control, retention and the media gateway, which are unchanged.

## 5. Addresses, birthdays and their copies

### 5.1 Coverage

| Copy | After the rollout |
|---|---|
| `rora.email`, `rora.birth_date` | sealed; addresses also get a keyed index; readable columns emptied |
| `pending_signups.email` (keyed by `token`) | sealed and indexed |
| `email_verification_codes` | keyed verifier; address kept only as a keyed index |
| `oauth_identities.email` | sealed and indexed |
| `waitlist_signups.email` | sealed and indexed |
| `username_reservations.reserved_for_email`, `username_reservation_requests.kickstarter_email` | sealed and indexed |
| `rora_main_settings.settings.account.email` | removed; the address is resolved from the account at read time |
| `session.sess` | sealed payload; the row key is a hash of the session id |

Production had NOT NULL on several readable address columns. They are now nullable, each with a check that some
representation is present.

### 5.2 Administration search

- Account lookups by address were always exact and case-insensitive. They use the keyed index and keep that behavior.
- **Reservation search keeps part-address matching.** In dual mode the database still matches the readable column.
  In sealed mode the first 2,000 reservations that pass the other filters are opened and matched in process, in any
  case. A full address also reaches older rows through the index, and the response says when a part-address match
  was partial. Production holds one reservation. Address sorting falls back to newest first and says so.
- The paused privileged contact lookup now uses the keyed index and opens the address after authorization, instead
  of reading a column that sealing empties.

### 5.3 Birthdays and age

- `age_band` and `is_minor` are authoritative. The database guard is **live now**. A write that changes them without a
  new sealed birthday is refused (`age_derivatives_immutable`), a readable birthday recomputes them, and a check
  keeps them consistent. A client cannot forge them.
- A daily job rechecks minors every day and adults in one-seventh partitions, so an 18th birthday moves an account to
  adult with no stored transition date. Once the sealed SQL is applied, a replaced birthday counts as a correction
  only when it comes through `review_account_birthday_v2`.
- The 16+ screen, underage refusal and teen defaults are unchanged. The rehearsal admitted a 16-year-old with
  protective defaults, refused a widened audience without an explicit choice, and refused a 15-year-old.

### 5.4 Residual plaintext outside the rollout

| Copy | Purpose and state | Action |
|---|---|---|
| `migration_backup` schema, 16 tables, 384 rows | URL-rewrite rollback snapshots; its own plan scheduled removal after cutover (3 Sept). 381 rows equal the live rows apart from three counters and one settings document; 3 were expired session payloads. No dependents, readers or API roles. | **Dropped** through the ledger (`2026-09-14:url-rewrite-snapshots-retired-v1`, proof 6/6). The rows remain in recovery points taken before 14 Sept until the job removes them. Re-applying migrations after a restore retires them again. |
| Audit, moderation and run `ip_address` values written before the prefix change | audit evidence | expire under their own retention; not rewritten |
| `rora-infra/migrations/supabase-final-dump/` (97 MB, 29 Aug) and `final-managed-20260903T162552Z/` (119 MB, 3 Sept) | full plaintext dumps from the cutover | not touched: no approved expiry; your decision |
| `rora-infra/migrations/storage/pre-url-rewrite-backup.sql` (488 KB) and `storage/backup/` (55 MB of Storage objects) | on-disk copies of the snapshots and buckets | same |
| `rora-infra/supabase/volumes` (59 MB) and the stopped container `rora-legal-restore-20260907` (222 MB layer) | retired rehearsal stack; a restored database from the 7 Sept legal rehearsal | same |
| Frozen managed Supabase project | former rollback authority; on 8 Sept it still served historical public objects | same; closing it is an account-holder action |

These copies predate every deletion since they were taken, and sit outside both deletion processing and this
encryption. Their rollback purpose ended once encrypted same-server recovery was proved. Deleting all of them is
recommended.

## 6. Sealed authentication and rolling deployment

The rehearsal restored the real point, ran the deployed build and the candidate side by side, and passed 80/80 on
commit `ee792b75`:

- **Rolling window (16).** Signups through each build; each build signs in the other's accounts; a legacy session is
  honored while legacy reads are on; revoking other sessions holds against a racing touch across builds; an old-build
  message edit after sealing is what the candidate shows; an old-build address change drops the stale index at once.
- **Sealed flows (25).** Signup, eligibility and completion with nothing readable stored; `/me` and Settings resolve
  the address; password login by index, case-insensitively and by username; wrong password refused; two-factor
  enrolment and sign-in; codes stored without an address; session list, revoke-others and logout; password reset
  ending every session, with an identical answer for unknown addresses; address change; teen admission, protective
  defaults and refusals; derivative forgery refused; Main DM send, read, preview, edit and delete.
- **Services (18).** OAuth callback, completion, linked sign-in and connected-account view; Verse DM, edit, sealed
  thread preview and activity preview; audited moderation reveal; room message; reliable Channel Hub send; Growth
  counts and recent accounts after sealing, with no addresses; reservation search by full and part address; the daily
  age recheck; hashed invitation with the fallback off; digest address resolution.
- **Retire, post-verify, recovery and rollback (13).** Retirement with sign-in, threads and Settings working after;
  post-verify; a sealed recovery point opened with the bundle keys only; rollback writing readable copies back,
  keeping every envelope, with both builds signing in afterwards.
- **`roraShell`** was the old login shell. It was retired with its routes, `mainService`/`mainModel` and
  `shared/middleman.js`; the containment coverage test and README were updated.
- **Growth through the transition.** The activity estimate reads the account id and last-activity fields, which stay
  readable in sealed sessions. The ledger, the separate recent-accounts permission and the estimate labels are
  unchanged and passed after sealing. The live-update stream code is unchanged and was not separately exercised
  after sealing.

## 7. Audience cron control

Evidence: `evidence/audience-cron-control-2026-09-14.json`, read back again on 14 Sept.

- **Changed in this pass:** the service's start command went from `npm run compute:audienceDaily` to
  `echo audience-daily-paused-2026-09-13; exit 0`, with `cronSchedule` explicitly null. An accidental deploy
  therefore runs nothing. Reverse it with `serviceInstanceUpdate` and the original command.
- **Found and discarded:** an unapplied staged environment change, created 13 Sept 16:44 UTC, that marked
  `audience daily` deleted. Applying pending changes in the dashboard would have deleted the service. It was
  discarded on 14 Sept 05:24 UTC. The environment now has no staged service changes.
- **Effective state:** no cron schedule and no next run; restart policy `NEVER`; no repository or image source, so a
  push cannot build it; latest deployment 11 Sept 21:42 UTC with none since. The service, its history and the paused
  Audience processing are kept; nothing was deleted or resumed.

## 8. Privacy r8 — proposed wording for review

**Candidate:** `privacy:2026-09-13.r8:fe243316a59ba868` (SHA-256
`fe243316a59ba8687b43d8b0a5309f56c11305d9de09ee9dbec5e919ee6915c6`), baseline r7
`privacy:2026-09-12.r7:8724ced99a5003a0`. **Status:** unapproved, not selected, no effective date, no notice sent.
`current`, `upcoming`, the release selection and Terms T19 are unchanged. The full text is in
[privacy-r8-proposed.md](privacy-r8-proposed.md); the exact redline against r7 and against the notice in effect is in
[policy-redline.md](policy-redline.md), which since the closure pass also shows the word-level change from the
previous draft. Three earlier r8 drafts were superseded and removed from the catalog: `ce00cce6fef49cc2`;
`e8a45b494378e627`, which called verification codes and invitation links "encrypted" although they are kept only as
hashes; and `6514b3ab595a06aa`, whose #p10 promised seven days that the job did not enforce and whose #p12 said "as
this protection is rolled out".

Each paragraph is appended as the last paragraph of its section.

**#p3 — Information observed or derived during use.** Describes Growth: daily counts, the session-based activity
estimate, and the newest-accounts list for staff already allowed to look up accounts.

> Rora keeps operational counts of accounts: how many exist, how many were registered or deleted on each day, and an estimate of how many were recently in use, derived from sign-in sessions that are still retained. The daily counts contain dates and numbers, not birthdays, email addresses or session identifiers. They are used to operate and plan the service and are not used to profile you. Platform staff who are already permitted to look up accounts can also see the newest accounts by handle. This is separate from the paused audience measurement described above.

**#p10 — Retention, deletion and remaining copies.** Describes the same-server encrypted backups, the retention the
job enforces (one point per day for the last seven days, removed on every run), the failure exception and its review
and pruning, the restore overlay versus physical removal, and that other backup and migration copies follow their own
handling.

> Encrypted recovery copies of the database, stored files and service configuration are made daily. We keep at most one copy for each of the last seven days: each backup run removes copies from before that period, so a copy is normally removed about seven days after it was made. They are stored on the same server that runs the service, so they help recover from mistakes and software or data failures but would not survive the loss of that server together with its storage. Each copy is encrypted to a recovery key that is not kept on that server. If backups fail, older copies are still removed on that schedule, but the most recent successful copy is kept even when it is more than seven days old, so that the service can still be restored; each failure is flagged for review, and a copy kept this way is removed by the next successful backup. A restored copy is checked against current deletion and restriction records before it is used, so information you removed is not brought back into service, but the copy itself remains until it is removed as described here. Information removed from, or newly encrypted in, the live service can therefore remain in recovery copies for about seven days, or longer while backups are failing. This schedule covers only these recovery copies; other backup and migration copies are handled as described under “Backups and provider copies” above. The daily account counts described above are aggregate numbers and are kept while they are needed to operate the service.

**#p12 — International processing and security.** Describes the completed rollout: what is encrypted, what is
only hashed, that Rora decrypts for service and review (a verification code is sent to a decrypted address, never
recovered from a hash), that encryption is not access control, and what is not covered.

> Some stored information is additionally protected with keys that Rora’s servers hold separately from the database. Sign-in session records, account email addresses, birthdays and the text of private messages and conversation previews are stored encrypted. Verification codes and invitation links are stored only as hashed values, which are used to check a code or link when it is presented; a hashed value is not decrypted. A copy of the database alone therefore reveals less. This is not end-to-end encryption: Rora’s systems decrypt the encrypted information when it is needed to provide the service, for example to show you your messages, to send a verification code to your email address, or for authorized staff to review a report. It does not cover everything Rora stores: posts and comments shown to their audience, usernames and profile details, attached files, and information about who communicated with whom and when are protected by access controls rather than by this additional protection. Encryption does not decide who may see information, and it does not replace the access limits, retention limits and audience choices described elsewhere in this notice.

Points for your review: #p12 describes the state after HANDOFF steps 6–10. The candidate may become active only
after those steps pass; a notice shown earlier would have to describe the partial coverage. #p10 describes the rule of
the installed job (`infra/vps/recovery-backup.py`, SHA-256 in `policy-selection.json`); changing `keepDaily` or the
rule needs new wording. Neither paragraph describes the plaintext copies outside production in §5.4; #p10 points to
"Backups and provider copies", which keeps them restricted pending rotation, erasure or a hold. Deleting them avoids
having to describe them.

## 9. Verification, commits and the sequence

### Production checks (14 Sept)

| Check | Result |
|---|---|
| `protectedDataMigrations.mjs preflight` | every compatible file `applied` with an equal hash; sealed phase `absent` |
| `protectedDataMigrations.mjs verify` | 26/26; 29/29 after the three closure migrations |
| `protectedRollout.mjs status` | all pass; modes `dual`; unsealed counts are informational |
| `protectedRollout.mjs verify-deploy` | only the three expected pre-push failures (serving `7d26fa12`) |
| legal release check | only its four existing prerequisites |

### Isolated and synthetic proofs

| Proof | Result |
|---|---|
| sealed-runtime rehearsal on the restored real point, commit `ee792b75` | 80/80 |
| Storage-API restore of the real point | 471/471 served, 6/6 outsiders refused |
| `npm run test:protected-data` (10 files) | 72/72 |
| database proofs: sessions 13, growth ledger 7, fields 12, sealed step 8, conversations 12, invites 7, snapshot retirement 6 | all pass |
| A01–A10, Hub, Discord and media suites (13 Sept, on the tree committed as `70002e97`) | 214/215 (vitest), Discord transport 3/3 (node:test), private attachments 32/32, reliable send 40/40, signup eligibility 6/6 |
| suites touching the 14 Sept changes: privilege routes and readiness; control plane, contact and legal boundaries; fields proof | 78/78; 41/41; 12/12 |
| closure pass (CLOSURE.md, `evidence/closure-2026-09-14/`): account lifecycle worker; messaging seat authority; changed rollout steps rehearsed; retention tests on both hosts; vitest | 14/14; 15/15; all pass (29/29, 34/34); 9/9 and 9/9; 160/160 |

### Failing assertions that predate this work

Each was reproduced on an unchanged checkout except where noted. The closure pass resolved every row except the
first and the `discordTransport` note; see the last column and CLOSURE.md.

| Suite | Behavior | Closure pass |
|---|---|---|
| `moderationPlaneHardeningContract.mjs` 23/24 | "[reporter] EVERY read path of a reporter or actor id was found and handled" fails its static census | outside the brief; unchanged |
| `legalCompletion.test.mjs` 4/5 | the scheduler test expects one sweep after two seconds of fake time and sees none | stale test (no lease stand-in); rewritten against durable leases, 7/7 |
| `discordTransport.test.mjs` | a `node:test` file; vitest reports no suite; `node --test` passes 3/3 | unchanged |
| `accountDeletionManifest.pgproof.mjs` 3/5 | four unclassified columns and 21 manifest columns not found by its name-based census | four real gaps plus `friend_activity_events.friend_user_id` classified; census reads every column and foreign key; 6/6 |
| `messagingCloseGroupsRestrict.pgproof.mjs` 14/15 | "reopening one seat does not reopen the other" | obsolete test (every seat closed = ended conversation); corrected, 15/15; real defects found on the way fixed |
| `mediaCacheLifecycle`, `combinedMediaAuthority` proofs | exit before any check (`ENOTFOUND invalid IP`, `Connection terminated`) because the environment lacks their proof database | run on the isolated current schema: 4/4, 11/11 |
| `essentialRetentionPgProof`, `legalFullSchemaPgProof`, `legalMediaAuthorityPgProof` | the same environment errors; not rerun on the unchanged checkout | run on the isolated current schema: 7/7, 15/15, 6/6 |
| `messagingGroupService.pgproof.mjs` 13/15 (found in the closure pass) | two checks expect `purged: true` from the last close or leave | stale since `c326823e` (removal completes after two CDN passes ≥60 s apart); corrected, 15/15 |

`mediaCacheLifecycle` and `essentialRetentionPgProof` rewrite committed evidence files under
`docs/reports/legal-release-execution-2026-09-07/` when run. Both files were restored from Git.

### Commits on `main` since the serving build

`0c39bd56`, `fddd844e` (Hub and Discord) · `e5e33529`, `73333277` (A01–A10) · `40592621` (Growth screen) ·
`8c4dbe43` sealed sessions, codes, invite hashes · `efb27fe3` growth ledger · `beb13d76` recovery fixes ·
`2b9abb61` threat model · `ab45f33a` protected fields · `ebb4fbbb` prefix-only IPs, first r8 · `a5efba3a` same-host
mode, invite proofs · `70002e97` sealed conversations and copies, guards, retirement, age recheck · `ea840e7f` rollout
sequence, compatible migrations applied · `ee792b75` snapshot retirement, part-address search, sealed contact lookup,
rollout fixes · `859c2219` this report, the handoff, the threat model, the rehearsal receipt, the policy script and
the unselected r8 candidate · closure pass: `e6377a28` (deletion purge, messaging authority, backup retention,
tests, bindings), `076fbc46` (r8 P10/P12 candidate, redline, handoff, report, evidence), `cdee4300` (package.json
binding).

### The one sequence

[HANDOFF.md](HANDOFF.md) §B: preflight → your push → verify-deploy (+ the A01–A10 check) → backfill → a recovery
point → seal-precheck → apply-sealed → your sealed modes → verify-sealed-live → retire → post-verify, with rollback
in §C. The live transitions have not happened; they wait for the push.

## 10. Owner checklist

1. **Retrieve the recovery bundle** (§3), check its SHA-256, store it encrypted off this workstation, and keep the
   workstation copy until the rollout is done.
2. **Review the Privacy r8 wording** (§8, candidate `fe243316a59ba868`) and decide on approval, publication and
   notice. It may become active only after HANDOFF steps 6–10 pass.
3. **Perform the application rollout** with [HANDOFF.md](HANDOFF.md) §B.
4. **Decide disposal authorization for the plaintext copies outside production** (§5.4): the dumps, Storage copies,
   retired volumes and the legal restore container, and closing the managed Supabase project. Nothing was disposed of.
