# Threat model and coverage matrix — protected data, September 13, 2026

This corrects the assumptions of the 2026-09-12 encryption audit before anything built on it, and
records what each measure defends against and what it does not.

## 1. Attackers, distinguished

| Attacker | Has | Does not have | What stops them today |
|---|---|---|---|
| **DB-read** — a copy of the database or read access to it | every table's bytes | backend process memory, Railway variables, the signing secret | field sealing, hashed row keys, keyed verifiers, keyed blind indexes |
| **DB-write** — can change rows | the above plus writes | keys | context binding (a ciphertext moved to another row or purpose fails), triggers and constraints; NOT stopped: deleting rows, replaying old ciphertext into its own row |
| **Disk/snapshot theft** — the VPS volume or a provider image | Postgres data files, WAL, Storage bytes, the stack's `.env` (service-role key, JWT secret) | Railway variables | nothing at the volume layer (plain ext4, §9 of the report); at the application layer the same sealing as DB-read |
| **Backup theft** — a recovery point | the sealed archive | the recipient private key | CMS AES-256-GCM to a public certificate whose private key is held off-host |
| **Backend compromise** — code execution on Railway | every key, every secret, live decryption | — | nothing here; this is what authorization, logging minimisation and patching are for |
| **Key loss** — the data key material is gone | — | — | sealed rows are unreadable; sessions expire and people sign in again; verification codes and invite tokens are reissued; email/birthday ciphertext would be LOST — which is why key recovery is settled before those columns are converted (§5) |

## 2. Corrections to the audit

- **A raw session id is not a replayable cookie.** The browser cookie is `s:<id>.<HMAC-SHA256(id, SESSION_SECRET)>`; express-session refuses an unsigned or mis-signed value, and nothing else in the backend accepts a bare id (privileged portal, internal bearer routes and realtime were all checked: `docs/reports/protected-data-2026-09-13/REPORT.md` §6). A DB reader with the id needs the signing secret too. What the id DID expose was the payload beside it — profile fields, OAuth state, two-factor state — and that is what is sealed now. The id is additionally hashed at rest so that a leaked signing secret plus a table copy is still not enough.
- **Provider disk encryption was unverified, not absent.** The guest volume carries no LUKS/dm-crypt (verified on the host). Whether OVH encrypts the underlying block store is not verifiable from the guest and is left as *unverified* in the owner facts.
- **An email as a salt is not a secret.** Short codes now use an HMAC under an independent verifier key, bound to purpose and address; a dump of digests cannot be searched through the 900,000-code space without the key.
- **Key recovery and rotation come first.** Three families, versioned ids, an active write key, older read keys, a restartable rotation plan and a provisioning script that never prints material exist and are tested before any column is converted.
- **Growth is not wholly anonymous.** Its newest-accounts list is identifiable and now sits behind its own route and check; its activity figures read account-linked session rows and are labelled estimates. Its counts are aggregate.
- **This is server-side encryption.** An authorized backend decrypts. It does not fix unauthorized API access, excessive retention, unsafe audiences or misleading consent, and no policy text may say otherwise.

## 3. Coverage matrix

Legend: **sealed** = AES-256-GCM envelope bound to record and purpose · **hashed** = one-way lookup token · **keyed** = HMAC verifier or blind index · **clear** = plaintext by design · **ledger** = counts only.

| Field family | Readers / writers | SQL dependencies | Duplicate copies | Layer now | Readable metadata left in the clear | Completion evidence |
|---|---|---|---|---|---|---|
| Session payload (`session.sess`) | express-session store; settings device list; security revocation; account deletion; lifecycle pruner; Growth summary; audience release; purge | 8 functions read `sess->'user'->>'id'` / `sess->>'lastActivity'` | none (the browser holds only the signed id) | **sealed** (new rows); legacy rows read until expiry or backfill | account id, last activity, expiry | pgproof 13/13; retirement counter `legacyRowCount()`; `RORA_SESSION_LEGACY_READS=false` when 0 |
| Session id (`session.sid`) | store only | none read it as a value | signed cookie | **hashed** | — | same |
| Verification codes (`email_verification_codes.code_hash`) | signup, reset, email change, 2FA | `bump_verification_attempt_v1` | none | **keyed** verifier (new); legacy unkeyed rows recognised through their 10-minute window | address, purpose, attempts, expiry | 4 flow sites moved; contract tests |
| Verse invite token (`verse_invites`) | mint, resolve, accept, revoke, preview header | none | recipient inbox copy | **hashed** (`token_hash`) + tail; inbox copy **sealed** for (verse, recipient) | verse, creator, expiry, use count, last six characters | migration hashed all 18 rows; `fetchInviteByToken` legacy fallback until backfill, then `RORA_INVITE_LEGACY_LOOKUP=false` |
| Account email (`rora.email` + 5 copies) | login, recovery, uniqueness, admin/rights search, OAuth, waitlist, reservations, sessions | `save_user` overloads, `lower(email)` unique index, privacy-candidate functions, `lookup_email_hash` | `pending_signups`, `email_verification_codes`, `oauth_identities`, `waitlist_signups`, `username_reservations`, `session.sess.user.email` | **clear** (design in report §7; not converted in this pass) | — | — |
| Birthday (`rora.birth_date`) | eligibility, age defaults, triggers | `registration_birthday_required`, `corrected_age_privacy`, audience release | none | **clear** (design in report §7) | — | — |
| Private messages and previews | DM, main messages, verse chat, inbox previews, notifications | ~20 send/guard functions | `migration_backup.*`, inbox previews | **clear** (design in report §8) | — | — |
| IP addresses in audit/moderation | privileged sessions, audit log, moderation events, ops runs | none | — | **clear** (design in report §8) | — | — |
| Storage bytes (media) | gateway, imgproxy, CDN for public media | — | CDN copies of public media | **clear on disk**; private buckets behind the gateway | — | covered by backup sealing, not file encryption (§9) |
| Recovery points | recovery job | — | destination + off-host copy (owner) | **sealed** (CMS AES-256-GCM to an off-host key) | manifest inside the envelope only | rehearsal decrypt + isolated restore (report §4) |
| Growth counts | Growth screen | ledger triggers | — | **ledger** (two integers per day) | — | pgproof 7/7; live 13/13 |

## 4. What a compromise still yields

A DB-read attacker after this pass: account ids and handles, usernames, public profile data, emails
and birthdays (until §7 lands), message bodies (until §8), which accounts have live sessions and when,
hashed session keys and invite tokens they cannot use, verification digests they cannot search, and
sealed session payloads they cannot open. A backend attacker: everything. Neither statement is a
promise about complaints or lawsuits; both are what the code does.
