# Threat model and coverage matrix — protected data, September 13–14, 2026

This corrects the assumptions of the 2026-09-12 encryption audit before anything built on it, and
records what each measure defends against and what it does not.

## 1. Attackers, distinguished

| Attacker | Has | Does not have | What stops them today |
|---|---|---|---|
| **DB-read** — a copy of the database or read access to it | every table's bytes | backend process memory, Railway variables, the signing secret | field sealing, hashed row keys, keyed verifiers, keyed blind indexes |
| **DB-write** — can change rows | the above plus writes | keys | context binding (a ciphertext moved to another row or purpose fails), triggers and constraints; NOT stopped: deleting rows, replaying old ciphertext into its own row |
| **Disk/snapshot theft** — the VPS volume or a provider image | Postgres data files, WAL, Storage bytes, the stack's `.env` (service-role key, JWT secret) | Railway variables | nothing at the volume layer (plain ext4, §9 of the report); at the application layer the same sealing as DB-read |
| **Backup theft** — a recovery point | the sealed archive (same server as the database, `/var/backups/rora-recovery`) | the recipient private key, and for sealed columns the application keys | CMS AES-256-GCM to a public certificate whose private key is not on the server; sealed columns inside a decrypted point still need the application keys. A decrypted point also contains the data plane's configuration, including `supabase/.env` (database password, JWT secret, service keys), so the recovery key must be guarded like those credentials |
| **Backend compromise** — code execution on Railway | every key, every secret, live decryption | — | nothing here; this is what authorization, logging minimisation and patching are for |
| **Key loss** — the data key material is gone | — | — | sealed rows are unreadable. Sessions, codes and invite tokens recover by re-issue; sealed addresses, birthdays and message text do not — which is why the private recovery bundle holds the application keys beside the backup key, and retirement of readable copies is gated on it |
| **Server loss** — the VPS and its disk together | — | — | nothing: recovery points are on the same server by the owner's decision for this beta. Off-host copies are a documented future improvement |

## 2. Corrections to the audit

- **A raw session id is not a replayable cookie.** The browser cookie is `s:<id>.<HMAC-SHA256(id, SESSION_SECRET)>`; express-session refuses an unsigned or mis-signed value, and nothing else in the backend accepts a bare id (privileged portal, internal bearer routes and realtime were all checked: `docs/reports/protected-data-2026-09-13/REPORT.md` §6). A DB reader with the id needs the signing secret too. What the id DID expose was the payload beside it — profile fields, OAuth state, two-factor state — and that is what is sealed now. The id is additionally hashed at rest so that a leaked signing secret plus a table copy is still not enough.
- **Provider disk encryption was unverified, not absent.** The guest volume carries no LUKS/dm-crypt (verified on the host). Whether OVH encrypts the underlying block store is not verifiable from the guest and is left as *unverified* in the owner facts.
- **An email as a salt is not a secret.** Short codes now use an HMAC under an independent verifier key, bound to purpose and address; a dump of digests cannot be searched through the 900,000-code space without the key.
- **Key recovery and rotation come first.** Three families, versioned ids, an active write key, older read keys, a restartable rotation plan and a provisioning script that never prints material exist and are tested before any column is converted.
- **Growth is not wholly anonymous.** Its newest-accounts list is identifiable and now sits behind its own route and check; its activity figures read account-linked session rows and are labelled estimates. Its counts are aggregate.
- **This is server-side encryption.** An authorized backend decrypts. It does not fix unauthorized API access, excessive retention, unsafe audiences or misleading consent, and no policy text may say otherwise.

## 3. Coverage matrix

Legend: **sealed** = AES-256-GCM envelope bound to table, row and field (or to recipient and object for activity previews) · **hashed** = one-way lookup token · **keyed** = HMAC verifier or blind index · **clear** = readable by design · **prefix** = truncated · **ledger** = counts only. "Ready" means implemented, proved in isolation on the restored production point, and waiting for the owner's deployment; "live" means applied and in effect in production today.

| Field family | Layer when rolled out | State today | Readable metadata left | Evidence |
|---|---|---|---|---|
| Session payload and key (`session`) | **sealed** payload, **hashed** key | live schema; the deployed build still writes legacy rows until the push | account id, last activity, expiry | store proof 13/13; rehearsal: legacy row honoured, revocation across builds |
| Verification codes | **keyed** verifier; address as **keyed** index, readable address retired | live schema; readable address kept until sealed mode | purpose, attempts, expiry | tokens 11/11; rehearsal: codes in sealed mode store no address |
| Verse invites | **hashed** token + tail; inbox copy **sealed** | **live** (18 rows hashed) | verse, creator, expiry, use count, last six characters | invites 7/7 + lookup 4/4; rehearsal: resolved with the fallback retired |
| Account email (`rora`) | **sealed** + **keyed** index | ready (additive columns live, not backfilled) | none | fields proof 11/11; rehearsal: signup, login, reset, change, 2FA in sealed mode |
| Email copies: pending signup, OAuth identity, waitlist, username reservation and request | **sealed** + **keyed** index; readable copy retired | ready | reservation status and handle | fields proof; rehearsal: OAuth completion, reservation search by full and part address |
| Settings snapshot (`rora_main_settings.settings.account.email`) | **removed**; resolved from the account at read time | ready | none | rehearsal: settings response carries the address, row stores none |
| Birthday | **sealed**; readable `age_band`/`is_minor` guarded by the database | ready | age band, minor flag (no date) | sealed-step proof 8/8; age guard + recheck tests; rehearsal: 16-year-old admitted with protective defaults, 15 refused, forged derivative refused |
| Message bodies (DM, Verse chat, Main) | **sealed** | ready | sender, thread/room/channel, time, reply target, edit time, attachment/media columns, `[attachment]`/`[media]` markers | conversations proof 12/12; rehearsal: send/read/edit/delete, old-build edit after sealing |
| DM thread preview, activity preview | **sealed** | ready | last sender, last time; activity type, actor, recipient, object | same |
| Shared post text inside a Main message (`meta.sharedContent.text`) | **clear** | — | the shared post's text as shown to its audience | not sealed: it copies audience content that is itself readable (§5 of the report) |
| Inbox and notification text | **clear** | — | post/comment text previews and templated sentences | not sealed: no private message text is copied there (event types checked) |
| Attachments and media bytes (Storage) | **clear on disk**; private buckets behind the gateway | — | object keys, sizes, types, owners | message encryption does **not** cover file bytes; backups encrypt them in transit to the recovery point only |
| Attachment metadata (`channel_hub_message_attachments`, `attachments`, `media_url`, storage columns) | **clear** | — | display name, MIME type, size, SHA-256, object key | not covered; needed by media authority, fences and cleanup |
| Routing identifiers | **clear** | — | who messaged whom and when, membership, read state, unread signals, receipts | not covered by design; protected by access control and retention |
| IP addresses in audit/moderation/run/privileged rows | **prefix** (/24, /48) | live code path after the push; old rows expire | network prefix | privilege tests |
| Recovery points | **sealed** (CMS AES-256-GCM) | **live**: daily timer, same server; the newest point of each of the last seven UTC days, removed on every run; the most recent successful point kept past that while backups fail, with an escalated review, until the next success | manifest inside the envelope only | real point decrypted with the prepared key; database, Storage API serving and denial, sealed field opened with bundle keys |
| Growth counts | **ledger** | **live** | two integers per day | ledger proof 7/7; rehearsal: recent signups carry no address |
| `migration_backup.*` (16 plaintext tables from the 2026-08-30 URL rewrite) | **removed** | **live**: dropped through the ledger on 2026-09-14 (`url-rewrite-snapshots-retired-v1`) | none in the database; the rows remain in recovery points taken before that date until the job removes them | purpose inventory (381 of 384 rows identical to live rows, 3 expired sessions, no dependents or readers); proof 6/6; verify 26/26 |
| Copies outside production: workstation dumps and Storage copies from 29 Aug–3 Sep, the retired local stack's volume, a stopped legal-release restore container, the frozen managed Supabase project | **clear** | not touched: no approved expiry | every row and file as of its capture, including people deleted since | listed with sizes and a recommended disposal in the report; an owner decision |

## 4. What a compromise still yields

After the rollout, a DB-read attacker gets account ids, handles and public profile data; who messaged whom and when; attachment metadata; post and comment text shown to its audience; age bands and minor flags; hashed session keys and invite tokens they cannot use; verification and index tokens they cannot search without the keys; and sealed payloads, addresses, birthdays and message text they cannot open. Until the rollout, addresses, birthdays and message bodies remain readable exactly as before. A backend attacker gets everything the backend can read. A thief of the server and its disk gets the same as a DB-read attacker plus the encrypted recovery points, which need a key that is not on that server. Someone with access to the owner's workstation gets the recovery bundle and, until they are disposed of, the plaintext pre-cutover copies listed in the report. Neither statement is a promise about complaints or lawsuits; both are what the code does.
