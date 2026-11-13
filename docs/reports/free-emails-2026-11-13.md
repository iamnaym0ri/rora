# Free five emails and clear the Verses of accounts 28 and 30 (owner brief 12 Nov, run 12 Nov 2026)

Server report. Emails appear only as **E1–E5**; accounts other than 28 and 30 only as their step-0 tag
(`left(sha256('rora-free-emails-2026-11-13|' || id), 12)`, first 8 shown). No address, other account id, username or
provider id is printed here or in the evidence.

## Status

| | |
|---|---|
| Owner go | The owner pre-approved the whole brief ("I pre approve anything this brief says … dont await my permission"), then during step 0: **keep the rora brand account and its E2** ("please keep it, otherwise the aesthetic verse will loose everything in its feed"; "the number of email being freed drops to two"), and confirmed all three other holders for deletion ("As long as its not @iamnaym0ri, @mr.jj or @rora they can be deleted"). Keyed steps: the owner chose a dedicated Railway SSH key (registered for this job, removed at the end). |
| Base | Live API `094adc5f` on `5e5732f3` (2.2.16), main `8c5906f9`. |
| Backup | Fresh recovery point `rora-recovery-20261112T195345Z.cms` (existing `rora-recovery.service`), succeeded 19:54:14Z, off-host copy verified by download 19:54:41Z, before the first write. |
| Done | E1 and E3 are free. E2 stays on the rora brand account (owner). 28 is on **E4**, 30 on **E5**; 28's three live sessions carry E4. Three accounts deleted for good. No Verse is owned by 28 or 30. |
| Also shipped | Release **2.2.16a** (API only): new accounts' Aesthetic persona gets its membership ("No subaccount found"). See section 7. |
| Report branch | `server/free-emails-2026-11-13` (this report, SQL, tools, evidence). |

## 1. Step 0 (read only)

**How the lookup ran.** Production is in protected-fields `sealed` mode: every account address (43/43), provider address
(12/12), waitlist and reservation address is sealed with only its blind index readable, so the lookup needs the INDEX
key, which only Railway holds. Per the brief's rule I stopped and proposed; the owner chose a dedicated SSH key. A new
`ed25519` key (`~/.ssh/rora-railway-ops`, comment `rora-railway-ops-free-emails-2026-11-13`) was registered on the
owner's Railway account, and every keyed script ran **inside the live API container** over `railway ssh`
(`rssh.sh`, own `known_hosts`), addresses on stdin, never printed. Nothing was copied to rora-Server; no variable was
set; no Deploy pressed. Plain read-only SQL ran on rora-data-vps in `supabase-db`.

**Who holds each address** (`tools/step0-lookup.mjs`, the same `emailIndexCandidates` lookup sign-up uses, over
`rora`, `oauth_identities`, `pending_signups`, `email_verification_codes`, `username_reservations`,
`username_reservation_requests`, `waitlist_signups`):

| | Account email | Provider identity | Pending / code / reservation | Waitlist |
|---|---|---|---|---|
| E1 | 28 | 28 Apple, 28 Discord | none | 1 entry (does not block sign-up) |
| E2 | other `85a6a523` = the **rora brand account** | none | none | none |
| E3 | other `5554ff89` | `5554ff89` Google | none | none |
| E4 | other `3950a548` | `3950a548` Google | none | 1 entry (does not block sign-up) |
| E5 | other `13e51988` | none | none | none |

- 28's current email: E1. 30's: none of E1–E5. Both have a password (30's address was unverified).
- Nothing else held or blocked any address: no pending sign-up or email change (both tables were empty), no reservation,
  no Kickstarter request, no backer code or legal task address, `auth.users` empty.
- **"Used to hold": Rora keeps no history.** No table records a former address or its blind index; email changes
  (`confirmEmailChange`) overwrite the sealed column and log nothing addressable; the two earlier completed deletions
  were erased. Only current holders can be found.

**The other accounts** (no legal hold on any; no real user is a member of, or posted in, any of their Verses):

| Tag | Created | Activity | Verses | Media |
|---|---|---|---|---|
| `85a6a523` (E2) | 25 Mar, password | the rora brand account: **3,187 of Rora's 3,320 posts, all in the aesthetics Verse feed** | 0 | 7 |
| `5554ff89` (E3) | 12 Nov, Google | none | 0 | 0 |
| `3950a548` (E4) | 25 Mar, password | a designated test account; Google E4 linked 12 Nov; 25 posts (last 4 Sep), last DM 9 Oct | 28 test Verses (16 active) | 4 (39 kB) |
| `13e51988` (E5) | 14 Apr, password | none | 0 | 0 |

**28 and 30:** 28 owns 42 Verses (36 active), 30 owns 2; 29 and 10 posts in them; 117 / 33 owned media objects
(75 MB / 19 MB, mostly Main and profile); other users in their Verses: only the owner's own accounts.

## 2. Decisions recorded

- **D1 rora brand account kept with E2** (owner). E2 is therefore not freed; two emails (E1, E3) are.
- **D2 all three other holders deleted** (owner rule: anything that is not @iamnaym0ri, @mr.jj or @rora).
- **D3 the "Verse deletion path" does not exist.** verseArch has archive/restore only, and "B6 Track A deletion" is the
  account-deletion manifest. Worse, Config Core history (`verse_configs` → `verse_config_revisions`, `verse_events`) is
  append-only by design (`variant_config_reject_mutation`) and FK-restricts a Verse delete; 66 of the 72 Verses carry it.
  So W1 **deletes outright the 6 without history** and **erases the other 66 in place** — the disposition Rora's own
  account erasure gives an owner's Verses (`finalize_deleted_owner_verses`): ownerless, archived, payload and governance
  cleared, slug released as `erased-<id>` (so names can be reused when reseeding), every member, persona, post, chat,
  resource, favourite, search and analytics row gone. Only the immutable config history (399 rows) remains. I did not
  weaken the append-only guard; removing the shells too would be a separate migration if the owner wants it.
- **D4 notices.** The deleted accounts got nothing. Members of 28/30's Verses got the ordinary "A Verse you joined has
  closed" inbox notice (14, all to 30). The E4 holder's Verses were announced by its own account deletion (5 notices,
  all to the owner's accounts).
- **D5 sessions kept.** `confirmEmailChange` also rewrites the session user; W4 did the same for every live session of
  28 and 30 with the deployed store's codec, compare-and-swap per row (30 had no live session at the time).
- **D6 two pre-existing purge blockers** stopped the E4 holder's deletion; both were fixed narrowly (W2b, W2c), see 3.

## 3. What ran (all on 12 Nov, UTC)

| Step | When | What | Proof |
|---|---|---|---|
| W0 | 19:53–19:54 | Fresh recovery point, off-host copy verified | `evidence/w0-backup.txt` |
| W2 | 19:54:55 | `sql/w2-delete-confirmed-accounts.sql` (sha `b76a7d99…`): `request_account_deletion_v2` for the 3 tags, then the zero-hold precedent of `close_confirmed_underage_account_v1` (purge_after and dormancy restore_after = now, `holdDays 0`, not `forced`). The essential worker's sweep then purged `5554ff89` and `13e51988` at 20:27–20:28. | `tools/w2.pgproof.mjs` 5/5 |
| W2b | 20:32:45 | `sql/w2b-routing-activator.sql` (sha `d2136eb3…`). `3950a548` had activated the still-active intelligence routing revision (4 Sep, before privileged activation). The manifest anonymises that column, but `intelligence_routing_active_shape` (added `NOT VALID`) re-checks the legacy row on any update, so every purge rolled back. One transaction: constraint dropped, this account's attribution anonymised (2 rows), constraint re-added byte-identical and `NOT VALID` (compared). Routing itself untouched. | `tools/w2b.pgproof.mjs` 5/5 + live rehearsal (rolled back): purge then completes |
| W2c | 20:43:38 | The same account's database purge takes **11.7 s**; the API reaches Postgres through PostgREST as `authenticator` (`statement_timeout=8s`), so the worker's attempts were cancelled (`57014`, 20:28 and 20:34). `tools/w2c-finish-purge.mjs` ran the deployed `purgeAccount` sequence in the container (claim → `runCleanupPrerequisites` incl. legal hold → `revokeAppleForCleanup` → purge → steps → `finish_account_purge_v2`), with only the purge statement over the container's direct connection (120 s). Database 11.3 s, 127 manifest entries, 758 rows; sessions 0 left; **purged 20:44**. | live rehearsal of the purge (rolled back) |
| W3 | 20:44:32 | 28's Apple and Discord links (both carried E1) removed through `deleteOAuthIdentity` → `disconnect_oauth_identity_v1` (Settings → Disconnect). 28 keeps its password. | in W4's run |
| W4 | 20:44:33 | `tools/w3w4-move-emails.mjs`: refused unless E4/E5 free; `identityModel.updateEmail(28, E4)`, `(30, E5)` (sealed address + blind index via `emailColumns`, `email_verified` true); 28's 3 live sessions carry E4 (0 races). | `tools/w4-sessions.pgproof.mjs` 4/4 |
| W1 | 20:44:55 | `sql/w1-wipe-owned-verses.sql` (sha `25566967…`), 72 Verses: 6 deleted, 66 erased in place; 63 personas, 39 posts, 41 chat messages, 17 Channel Hub stages and everything under them; favourites cleaned (only 28 had any: two of these Verses). Rehearsed on production first (44 Verses, then all 72, both rolled back). | `tools/w1.pgproof.mjs` 5/5 |
| W1 after | 20:45:05 | `tools/w1-container.mjs`: 14 notices; 33 pre-registry files (12 private resource, 4 media, 17 Channel Hub) removed through `removeFencedMediaObject` (0 kept, 0 failed, hold checks applied). Registered media went through the media index's own cleanup queue. | |

Every proof runs on a disposable PostgreSQL (the data plane's own image) loaded with a **schema-only dump of
production** (`tools/proof-schema.mjs`; 292 tables, 652 functions; synthetic rows only). Each covers: only the targets
change, holds refuse, a re-run is a no-op, and no notice reaches a deleted account.

## 4. Verification (step 4)

| Check | Result |
|---|---|
| E1 | no account, provider link, pending sign-up, code or reservation (one waitlist entry, which does not block) |
| E2 | the rora brand account (kept, owner) |
| E3 | nothing |
| E4 | account 28 only |
| E5 | account 30 only |
| Phones | 28: 3 live sessions kept, now carrying E4. 30: no live session existed at 20:44 (the A16 was not signed in as 30 then); its password works with E5. |
| Verses | owned by 28 or 30: **0**. 9 memberships remain: the predefined Aesthetic (both), Car, Tech, Anime, and 3 Verses owned by other people. Those were never owned by 28/30 and were left. |
| Storage | before 533 objects / 159 MB, after 490 / 129 MB (−43 objects, −30 MB); the media cleanup queue removed 4 more and kept 4 shared ones; `photodna-runtime` never touched. |
| Real users | other accounts 41 → 38: exactly the three confirmed deletions. The brand account's 3,187 aesthetics posts are intact. |
| Health | `ok` on `5e5732f3`; 18/19 workers ok. `essential.account_deletion` = failed by design while **5 completed deletions await the owner's review in the admin portal** (2 earlier, 3 today). |

| Count | Before (19:54Z) | After (20:45Z) |
|---|---|---|
| Accounts | 43 | 40 |
| Other than 28/30 | 41 | 38 |
| Provider links | 12 | 8 (28/30: 0) |
| Verses | 86 | 80 (28/30 own 0) |
| Posts | 3,320 | 3,256 |
| Storage objects / bytes | 533 / 159 MB | 490 / 129 MB |
| Live sessions of 28/30 | 3 | 3 |

## 5. What the owner should expect / do

- Both phones stay signed in; Settings shows the new address. 28 (iPhone) on E4, 30 (A16) on E5. Main, friends and
  DMs stay; the three deleted accounts are gone from friends and show as deleted in old DMs.
- 28 no longer has Apple or Discord connected (both carried E1). Sign in with the password, or reconnect in Settings.
- The Verse lists show no owned Verses. Account 30 has 14 "A Verse you joined has closed" inbox notices.
- Admin portal: review the 5 completed deletions so `essential.account_deletion` returns to ok.
- E1 and E3 can now be used for new accounts (email, and the Apple ID behind E1). **The Google account behind E2
  still matches the rora brand account**, so a Google sign-up with it will be offered linking, not a new account.

## 6. Rollback

- Accounts deleted for good cannot be restored, except from recovery point `rora-recovery-20261112T195345Z.cms`
  (owner key, quarantine restore per `infra/vps/recovery-runbook.md`).
- W2b: the same transaction re-run with the old attribution is not possible (anonymised by design); the constraint is
  unchanged.
- W3/W4: the owner can reconnect Apple/Discord on 28 in Settings, and change either address with Settings → Email.
- W1: not reversible except from the recovery point.

## 7. "No subaccount found" in the Aesthetic Verse (owner question, same day)

- **Cause:** sign-up places every new account in Aesthetic (Verse 1) through `subAccCreation(user, "aesthetics", 1)`
  (`starterVerseService.js`). Since 26 May (`c3ecdf427`) the predefined branch drops the Verse id: the account gets its
  persona but **no `verse_memberships` row**. Every request after entry carries `verseId=1` and resolves the persona
  only through the active membership (Phase 10B), so feed, settings, explore, DMs and the tracker answered 404 "No
  subaccount found". Production: all 5 accounts made since June lacked it; the 28 older ones had it.
- **Fix** (`d665e1af`, + binding `ece8ea92`): `identityModel.ensurePredefinedMembership` adds the missing membership
  linked to the existing persona (never a second persona, never reactivates a left or banned membership);
  `subAccCreation` calls it for predefined Verses; opening a predefined Verse repairs an already-stuck account.
  `tests/predefinedVerseMembership.test.mjs` 5 RED on base → 8/8; whole backend vitest 320 files / 4,953 tests.
  `verseService.js` is a legal-bound source: binding re-recorded (357 bound, integrity PASS).
- **Release 2.2.16a, API only:** `phone:freeze-check` and `phone:freeze-gate` PASS (app and web-phone byte-identical to
  `release/2.2.16`); main `8c5906f9..ece8ea92` (pre-push hook PASS); tag `release/2.2.16a`. API deploy: see receipt
  below. No backfill is applied: the deployed API repairs a stuck account the next time it opens the Verse
  (`scripts/sql/PLATFORM_SWEEP_2026-11-12_aesthetic_membership_backfill.sql` is written and proven, not applied).
- Seen, not changed: leaving Aesthetic with a Verse id goes through a database function that refuses predefined Verses.

## 8. Findings for the next brief

1. **Heavy accounts cannot be purged by the worker:** `purge_account_database_v2` exceeds PostgREST's 8 s
   `authenticator` timeout (11.7 s here). Move the purge's database phase to a direct connection or split it.
2. **Manifest vs. constraint:** `intelligence_routing_revisions` (and likely `intelligence_pricing_revisions`) cannot be
   anonymised for a legacy activator under the `NOT VALID` shape constraint. Give the purge a sanctioned path.
3. **No standalone Verse deletion exists**, and Config Core history makes hard deletion impossible by design. Decide
   whether erased shells should ever be removed.
4. **Rora keeps no record of former addresses**, so "used to hold" can only be answered by the owner.

## 9. Receipt

- **2.2.16a API deploy:**
  - CI green on `ece8ea92` (branch run and main run: Baseline, Secret Scan, Backend Suites incl. Legal Artifact
    Integrity).
  - `rel.mjs deploy` triggered `c443805b` at 20:53:07Z; it was **SUCCESS at about 21:15Z**.
  - `/health` ok with `deployedSha` `ece8ea92`.
  - Variables fingerprint `64a7b117e1b81e53` is unchanged.
  - The prior deployment `094adc5f` is REMOVED and can be rolled back to.
  - prod-pin `5e5732f3..ece8ea92` (fast-forward).
  - Phones unchanged (2.2.16).
  - Rollback: `094adc5f` (5e5732f3), then reconcile prod-pin.
- **After the deploy:**
  - 28 still has 3 live sessions, all carrying E4.
  - E1–E5 holders are as in section 4 (`evidence/final-check.json`).
  - Workers: only `essential.account_deletion` is not ok (the admin-portal review).
- **Access cleaned up:**
  - The dedicated SSH key was removed from the owner's Railway account ("No SSH keys registered with Railway").
  - A connection attempt is now refused.
  - The private key, public key and `known_hosts` were deleted on rora-Server.
  - The container's `/tmp/fe` was removed.
  - The address file on rora-Server was deleted after the final check.

## 10. The Pexels feed (release 2.2.16b, embed worker only; owner question, same night)

- **Symptom:** the aesthetics Verse had no new post since 9 Sep. The `scrapper` service was fine: it fetched 20
  Pexels images every night and woke the worker (`/process ok`). 1,341 approved images waited in `queued`; 1,682 seed
  jobs were pending; the last one finished 9 Sep 00:36Z, and the rora brand account's last post was the same day.
- **Cause:**
  - The 9 Sep legal release (`legal-completion-2026-09-06`, finding **L-01**, Pexels/source permissions) made
    `process_seed_asset_job` raise `source_permission_review_required` and disabled its claim loop. Pexels' API terms
    (26 Aug 2026) require permission for automated AI/ML use at scale, and the step computes CLIP embeddings.
  - The 6 Oct media-safety release (`ce28e996`) then removed the loop.
- **Owner decision (12 Nov):**
  - Restore the processing *with* embeddings and aesthetic matching, but *without* safety screening ("its from a
    trusted source").
  - Release the whole backlog within a couple of hours.
  - The owner was told this lifts their own L-01 pause, and accepted: "if it is ill cross that bridge when it comes".
- **Fix:** `9e678961`.
  - `embed-worker/seed_drain.py` (stdlib only):
    - APPROVED images only; the earlier `review`/`blocked` images stay untouched;
    - bounded requeue;
    - one background drain thread.
  - `process_seed_asset_job` is restored without screening.
  - The drain is woken on worker startup and on every `/process` (the scrapper's nightly wake), and its counts are in
    the worker's `/health`.
  - Proof `proofs/seed_drain_contract.py`: 11 tests, 7 RED on main, 11 GREEN; the CI proof set is 10/10.
  - The worker's legal binding was re-recorded (357 bound, PASS).
- **Release:**
  - CI green (branch and main).
  - Phone freeze check and gate PASS. The gate first failed on a local tooling fault: Playwright's
    `chromium_headless_shell-1208` had been pruned from the cache, and was reinstalled. The other registered
    Playwright install, `rora-audience`, uses 1243, which is unaffected.
  - main `ece8ea92..9e678961`; tag `release/2.2.16b`.
- **Worker deploy:** `tools/deploy-worker.mjs`, CI-gated:
  - `adorable-analysis` deployment `e5ab313f` on `9e678961`, SUCCESS 00:06Z (13 Nov);
  - prior `8934d6d5` on `1813399e` (it was SLEEPING: Railway sleeps the idle worker) is the rollback;
  - no `embed-worker/` change existed between the two;
  - API, website and phone apps unchanged.
- **Progress** (`evidence/seed-drain-watch.txt`):
  - the drain started with the deploy, at about 33 images a minute, 0 errors;
  - the API's promotion job (60 every 5 minutes) posted the first 60 at about 00:10Z, all public in the aesthetics
    Verse with features attached and visible/clean;
  - expected: all images processed by about 00:55Z, and all posted by about 02:05Z.
