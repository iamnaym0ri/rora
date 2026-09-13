# Growth reconciliation, recoverable backups and staged encryption — September 13, 2026

**Brief:** `docs/parking2.md` (execution brief for the Growth/backup/encryption programme).
**Baseline:** `40592621` (Platform Growth) on top of the A01–A10 remediation (`e5e33529`, `73333277`).
**Runtime source for this pass:** the commits listed in §7. **No application deployment or push was performed.**
Companion documents in this folder: [THREAT-MODEL.md](THREAT-MODEL.md) (attackers, corrections to the audit,
field/copy coverage matrix), [HANDOFF.md](HANDOFF.md) (the executable deployment sequence and the single
owner-only table), [policy-redline.md](policy-redline.md) / [policy-selection.json](policy-selection.json)
(the r8 Privacy candidate, unapproved), `evidence/` (receipts without private content).

Encryption here is server-side. Rora's backend holds the keys and reads what it wrote. Nothing below claims
that Rora is immune to breaches, complaints or lawsuits; it records what the code and the database now do.

---

## 1. Status

| Area | Implemented (source) | Migration applied (production) | Backfill / data | Live verified | Owner-dependent |
|---|---|---|---|---|---|
| **Growth** | ledger series v2, split identifiable route, estimate labels, portal rebuilt | `2026-09-13:platform-growth-ledger-v1` ✓ (baseline opening total 40, triggers armed) | n/a — counts only | 13/13 ledger checks; ledger pgproof 7/7; portal spec 5/5 | push (code); the `audience daily` cron source is disconnected (reversible) |
| **Backup / recovery** | script fixes, `RequiresMountsFor`, installer; refreshed job installed on the VPS | n/a | n/a | one real sealed point taken and restored in isolation (`evidence/recovery-rehearsal-2026-09-13.json`); **not off-host** | independent destination, custodian key, retention approval; then `approved/keyRecoveryTested → true`, enable timer |
| **Keys** | three families, versioned ids, active/read keys, rotation plan, provisioning without printing | — | k1 provisioned to Railway `rora` (skipDeploys) and the workstation env file | keyring status shows data/index/verifier k1 active | — |
| **Sessions / tokens** | sealed session store (hashed key, sealed payload, two clear metadata keys); keyed verification codes; hashed invite tokens; sealed inbox copy | `2026-09-13:protected-sessions-v1` ✓, `2026-09-13:protected-tokens-v1` ✓ (18 invite rows hashed, plaintext removed) | sessions: legacy rows upgrade on read, backfill script ready; `SESSION_DATABASE_URL` provisioned for the narrow role | store pgproof 13/13; role proof (CRUD on `session` only, accounts refused) | push; then `protectedSessionsBackfill.mjs run`; then `RORA_SESSION_LEGACY_READS=false` when legacy count is 0 |
| **Private identifiers (email)** | codec, dual-write in every writer, index-first lookups, backfill, prepared retirement SQL | `2026-09-13:protected-fields-v1` ✓ (columns + unique index tokens) | **not backfilled** — belongs after the dual deployment | pgproof 6/6 (step 1), 8/8 (prepared step 2), codec 9/9, auth suites in off and dual | push with `RORA_PROTECTED_FIELDS=dual`; backfill; step 2 + `sealed`; retirement |
| **Birthdays** | same codec; derivatives `age_band`/`is_minor`; age enforcement reads either representation; prepared SQL keeps ≥16 and protective-defaults rules | same migration | same | same | same |
| **Conversations / previews** | **designed, not implemented** (§6) | — | — | — | a later pass; depends on the send/guard function rewrite |
| **Diagnostics (IPs)** | audit, moderation, run-ledger and privileged-session rows store network prefixes | — | existing rows keep exact addresses until their retention expires | 113 privilege/audit tests | push |
| **Storage layer** | assessed (§5); no disk move | — | — | guest volume unencrypted (verified); OVH and Railway volume encryption **unverified** | volume purchase / maintenance window if a LUKS volume is wanted |

`rora_legal_migrations` ledger rows added this pass, in order: `2026-09-12:platform-growth-v1` (recorded;
idempotent re-run of the 12 Sept file), `2026-09-13:protected-sessions-v1`, `2026-09-13:protected-tokens-v1`,
`2026-09-13:platform-growth-ledger-v1`, `2026-09-13:protected-fields-v1`. Hashes are printed by
`node scripts/protectedDataMigrations.mjs preflight`. Every one is additive and compatible with the deployed code
(`7d26fa12`), which was checked by reading the deployed code's own paths: it never reads the new columns, its
session rows are read by the new store, and its invite lookup by `token` still resolves rows it minted.

## 2. What was found, and corrected, before building (§2 of the brief)

See [THREAT-MODEL.md](THREAT-MODEL.md). The two corrections that changed the design: the session cookie is
signed, so the exposure was the payload rather than a replayable id (both are now protected, for different
reasons); and a keyed verifier, not a salt, is what makes a six-digit code safe against offline guessing.

## 3. Growth (§3)

- **Definitions.** *Total accounts*: rows in the account table now. *Pending deletion*: accounts with an open
  deletion request (shown separately). *New today / registrations*: committed inserts on a UTC day
  (`platform_account_ledger_daily`, from baseline `2026-09-13`, opening total 40). *Reconstruction*: surviving
  accounts by creation day (all days). *Online / active*: distinct accounts with a retained session used inside
  the window; an expired or revoked session leaves no evidence, so these can only undercount and are labelled
  estimates. UTC everywhere.
- **Continuity.** Two AFTER ROW triggers count inside the row's own transaction; retries never double-count
  (a rolled-back insert is not counted, proved); concurrent inserts each count (proved). Days before the baseline
  carry NULL ledger counts and are drawn as a break, never zero. No per-user browsing history was created.
- **Purpose.** Aggregates stay on `GET /platform/growth`; the identifiable newest-accounts list moved to
  `GET /platform/growth/recent`, which additionally requires the right the Users screen requires. SSE frames carry
  a time, never an account. The paused Audience workload, its legal guard and its records are untouched.
- **Cron.** The `audience daily` Railway service crashed nightly on a missing variable and would refuse by design if
  given one. Its deploy source was disconnected (no new runs); everything else about the service is intact.
  Rollback: `railway service source connect --repo iamnaym0ri/rora --branch main --service "audience daily" -p
  694d97d3-76cc-4fac-a1e0-1c376221b722 -e 85b92c97-449a-42ec-9919-0be2d81e43b8`.

## 4. Backups (§4)

- **State found.** The A08 job, config and units were staged on the VPS on 13 Sept 00:59 UTC with
  `approved:false`, the timer disabled and no destination mounted. No point had ever been taken.
- **Finished.** Explicit `urllib.parse` import; `statusFile` in config so a rehearsal cannot overwrite the
  production status; `RequiresMountsFor=/mnt/rora-approved-recovery` on the unit; `infra/vps/install-recovery.sh`.
  The refreshed job is installed on the VPS (script sha256 prefix `1da06f7b…`), timer still disabled, production
  config untouched.
- **Rehearsal (what is proved).** One real point taken by the job on the VPS into a loop-backed volume, sealed to a
  rehearsal certificate whose private key existed only on the workstation: 112,875,237 bytes, 471 objects, 17.5 s;
  the storage census fence held. Decrypted here with `--decrypt`, 489 file hashes verified. A fresh read-only
  authority snapshot was captured from production and the point was restored with the repository's
  `restoreQuarantine.mjs` into an isolated PostgreSQL 17.6 container (production-shaped bootstrap role, preloaded
  extensions, internal network, no ports): state `quarantine_only`, restored counts equal to the capture census
  (accounts 40, DMs 44, invites 18, storage rows 471, ledger 43; sessions 0 by overlay design). First attempt failed
  with `approved_independent_mount_required` because a bind mount on the same filesystem is not a mountpoint — the
  job's check is correct. All rehearsal artefacts were removed from both machines.
- **Not proved, and why.** Off-host survivability (the destination was on the VPS), recovery with the custodian's
  key (does not exist), the isolated Storage-API import step (objects were hash-verified, not served). These are the
  owner items in HANDOFF.md; nothing in code blocks them.
- **Recommendation for the unsettled decisions.** Destination: an OVH Object Storage bucket in a different region
  from the VPS, written by `rclone` from the job's destination directory, versioning on, a write-only key on the
  VPS. Retention: seven daily points (the staged proposal); note the 90-day tombstone review window exceeds it, so a
  restore must reapply current deletion/restriction state (the importer already does). Custodian: the owner, key
  generated on the owner's machine per release-checks §5, private key encrypted with a passphrase, never on the VPS.
- **Backup failures never disable deletion, safety or privacy processing:** the job is a separate unit with its
  own status file; the essential worker does not read it.

## 5. Keys and the storage layer (§5, §9)

- `shared/protectedData.js`: AES-256-GCM through Node's `crypto`, 12-byte random nonces, 16-byte tags, additional
  data `v1|<purpose>|<context>`; formats `v1.<purpose>.<kid>.<payload>`, `bidx.v1.<purpose>.<kid>.<mac>`,
  `vfy.v1.<purpose>.<kid>.<mac>`; HKDF purpose subkeys; independent data / index / verifier families. Missing key,
  unknown format, purpose mismatch and failed authentication are distinct explicit errors; nothing reinterprets a
  damaged value as plaintext. Rotation: add material, deploy, activate, run the re-encryption driver
  (`protectedKeys.mjs plan-rotation` prints the exact steps), retire. Old-key reads, new-key writes, tamper
  rejection, context binding and interrupted rotation (idempotent re-run) are proved with synthetic keys.
- Keys live in Railway service variables and nowhere in the database; they were written in-process with
  `skipDeploys` (no restart) and to the workstation env file so backfills seal rows the deployment can read.
  Latency: sealing a session payload is one AES-GCM call on ~1 KB (microseconds); no page decrypts a table.
- **Storage layer.** The VPS root volume is plain ext4 (verified on the host: no `dm-crypt`, `/etc/crypttab` empty,
  no swap). Railway's volume documentation does not state encryption at rest — recorded as *unverified*, not as
  exposure; Redis on that volume holds only rate-limit counters and doorbell frames. OVH block-store encryption
  is unverifiable from the guest — *unverified*. A LUKS volume for `/opt/rora-data` would protect against
  disk/snapshot theft (not against a live system) and needs a second block volume and a maintenance window: an
  owner purchase, prepared in HANDOFF.md, not performed. Vector indexes and Storage bytes stay readable on disk and
  are covered by backup sealing, not by application encryption.

## 6. Field coverage and residual plaintext (§6–§8)

The coverage matrix is in THREAT-MODEL.md §3. Plaintext that remains after this pass, and why:

| Where | Why it is still plaintext | Retirement condition |
|---|---|---|
| `rora.email`, `pending_signups.email`, `email_verification_codes.email`, `oauth_identities.email`, `waitlist_signups.email`, `username_reservations.reserved_for_email` | dual mode keeps the authoritative plaintext until the sealed readers are deployed and every row is sealed; reservations were scoped out (substring admin search) | deploy `dual` → backfill → apply the prepared step 2 → `sealed` → per-column `UPDATE … SET email = NULL` once `protected_fields_progress_v1()` shows zero unsealed rows and the legacy `roraShell` login is retired |
| `rora.birth_date` | same; `rora_birth_date_eligible`, `save_user` and the age triggers read it until step 2 | same sequence; step 2 makes the derivatives authoritative |
| `rora_main_settings.settings.account.email` and `session.sess.user.email` | a fourth copy in settings and the session projection; the session copy is now sealed with the payload | remove the settings copy in a later pass (`identityService.syncMainSettingsAccountSnapshot`) |
| `session` rows written by the deployed code | legacy rows until the new store replaces it | `protectedSessionsBackfill.mjs`; `RORA_SESSION_LEGACY_READS=false` at legacy count 0 |
| `verse_invites` rows minted by the deployed code after the migration | old code inserts `token` | `fetchInviteByToken` falls back to `token`; a one-line UPDATE (the migration's own statement) hashes them after the push; then `RORA_INVITE_LEGACY_LOOKUP=false` |
| Existing audit/moderation/run/privileged-session `ip_address` values | new writes store prefixes; old rows keep exact addresses | expire under their own retention (no mass rewrite of audit evidence) |
| DM, main message and Verse chat bodies; inbox previews; notification text | not converted — see below | a later pass |
| Storage object bytes, vector embeddings, `migration_backup.*` | disk/backup layer; embeddings cannot be sealed and searched; the backup schema needs a retention decision | volume encryption (owner); retention decision (owner) for `migration_backup` |

**Conversations (designed, not implemented).** The inventory: DM bodies (`dm_messages.content`), Main
messages (`main_messages.body`), Verse chat (`verse_chat_messages.content`), inbox previews
(`inbox_events.message/body_preview`), notification text, plus attachments metadata and the
`migration_backup` copies. Twenty SQL send/guard functions (`apply_channel_hub_message_send`,
`allowed_contact_content_v1`, `guard_blocked_contact_v1`, …) run before a body is stored; they check block,
lifecycle and membership state, not content, but that is not verified line by line. The compatible design is the
same three-step shape used for identifiers: (1) additive `content_enc` columns bound to `<table>:<id>` — which
requires the record id before sealing, so sends become insert-then-seal in one transaction or use a
pre-allocated id; (2) dual-write in the three send paths and preview writers, decrypt after audience/role
authorization in the read paths, previews sealed for their recipient like invite copies; (3) retirement after the
guard functions are re-proved against ciphertext. Search and export stay application-side over decrypted rows for
the beta's volumes (≈115 rows today); no searchable-encryption machinery. It was not started in this pass because
it cannot be made safe without re-proving those twenty functions, and the identifier rollout already establishes
the pattern and the tooling it would reuse.

## 7. Verification and commits

| Suite | Result |
|---|---|
| `tests/protectedData.test.mjs` | 16 / 16 |
| `tests/protectedTokens.test.mjs` | 11 / 11 |
| `tests/protectedFields.test.mjs` | 9 / 9 |
| `tests/ipMinimization.test.mjs` | 3 / 3 |
| `tests/protectedSessionStore.pgproof.mjs` (PostgreSQL 17.6) | 13 / 13 |
| `tests/platformGrowthLedger.pgproof.mjs` | 7 / 7 |
| `tests/protectedFields.pgproof.mjs` | 6 / 6 |
| `tests/protectedFieldsSealed.pgproof.mjs` (prepared step 2) | 8 / 8 |
| `tests/platformGrowth.test.mjs`, `privilegeListContracts`, allowlist, dev-proxy parity | 111 / 111 |
| signup, OAuth link, Discord, birthday, eligibility, age privacy, legal auth boundary, privilege routes — **off** | 154 / 154 |
| same suites — **dual** with synthetic keys | 83 / 83 (+ settings 76/76, OAuth contract 72/72) |
| privilege audit durability / failed-login audit / control-plane lifecycle | 113 / 113 |
| `tests/settingsContract.contract.mjs`, `tests/authOAuthContract.mjs`, `privilegeContract.mjs`, `privStreamIsolated` | 76/76, 72/72, 29/29, 11/11 |
| `rora-admin-portal` `growth.spec.ts` | 5 / 5 (portal.spec.ts: the same 10 pre-existing failures as at HEAD, baselined 12 Sept) |
| live: `protectedDataMigrations.mjs verify` | 17 / 17 |
| live: session role proof | identity, no superuser/BYPASSRLS, CRUD on `session`, `rora` refused |

Not exercised: real provider OAuth, production multipart routes, the production scheduler, the Storage-API import
of a recovery point, `tests/accountLifecycle.contract.mjs` (fails at HEAD on an unrelated source assertion).

Commits: `8c4dbe43` protected-data foundation, sessions, tokens · `efb27fe3` growth ledger and split ·
`beb13d76` recovery fixes · `2b9abb61` threat model, rehearsal receipt, disposable Postgres options ·
`ab45f33a` protected fields · (final) IP minimisation, r8 candidate, bindings, this report.

## 8. Policy

`policy-redline.md` stages `privacy:2026-09-13.r8:ce00cce6fef49cc2`: r7 plus three paragraphs on operational
growth counts, encrypted recovery copies, and server-side protection with its limits. `current` and `upcoming`
are unchanged; `activationAllowed` stays false; the legal source bindings were re-recorded for the files this pass
changed so the release check reports only its four pre-existing prerequisites. Approval, publication and notice
events are the owner's (HANDOFF.md).

## 9. A01–A10 recheck

Untouched areas keep their 12 Sept evidence. Touched: A07 (raw session ids) — sealed store and prefix-only IPs
extend it; A08 (backups) — code finished and a real rehearsal added; the owner items are unchanged. A02's
independence is preserved: the essential worker and the deletion path have no dependency on keys, the backup job
or any policy flag introduced here (a missing key stops the session store, not the sweeps).
