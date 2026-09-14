# Closure before owner rollout — September 14, 2026

**Brief:** `docs/parking.md` ("Rora — targeted closure before owner rollout"). **Serving:** backend `7d26fa12`, unchanged.
**Code commit:** `e6377a28` on `main`, not pushed. Companion: [HANDOFF.md](HANDOFF.md) (the one sequence, changes
marked ⟳), [REPORT.md](REPORT.md), [policy-redline.md](policy-redline.md), [privacy-r8-proposed.md](privacy-r8-proposed.md),
[evidence/closure-2026-09-14/](evidence/closure-2026-09-14/index.json).

| Item | Cause / wording issue | Change | Verification | Remaining owner dependency |
|---|---|---|---|---|
| **Account deletion, scheduler and purge checks** | The manifest census read only columns with known reference names, so 21 existing columns looked "gone" and foreign keys under other names were never seen. Four real gaps: `privacy_choices.user_id`, `learning_cleanup_state.user_id`, `account_restore_restrictions.user_id` and `media_storage_references.owner_user_id`, plus `friend_activity_events.friend_user_id`, found by the foreign-key census. Running the real worker on the sealed schema exposed three purge defects. (1) The purge refused every account while a foreign key was unclassified. (2) The contact and deletion-window guards refused the purge's content-free detachment of another member's comment or reply in a blocked thread. (3) Once addresses are sealed, the staff-record review could not match a note naming the person by address, and the sealed SQL's second overload made its one-argument call ambiguous. The scheduler test gave jobs no lease stand-in, so the durable claim never succeeded: a stale test, not a timer fault. The retention and media proofs stopped on setup (fixed container host and paths, missing fixture rows). | Dispositions below. The census reads every column and every foreign key to the account table. `purge-detachment-guards-v1` and `admin-erasure-subject-address-v1` are applied. The sealed SQL's overload is removed. Cleanup opens the sealed subject address and passes it to the review and the purge, and stops, with the step recorded, if it cannot. The scheduler test runs against durable-lease rules. The five proofs run on the isolated current schema. | `accountLifecycleWorker` 14/14 on the sealed schema, through `POST /account/deletion` (password, 30-day period asserted) and the real account and media schedulers:<br>• An address-only staff note blocks erasure until reviewed.<br>• A safety hold blocks across retries.<br>• After the hold ends, a restarted worker purges.<br>• Dispositions and sessions are checked, plus regressions for the old manifest and guard.<br>The synthetic request's timestamps were moved back in the isolated database. The production period (720 h) is unchanged, and nothing calls the purge directly. Other results: manifest 6/6 (production catalog, sealed clone); guards 5/5; scheduler unit tests 7/7 (60 s default, lease, no overlap, next due, stop, failure isolation); retention 7/7; cache 4/4; combined media 11/11; media authority 6/6; full schema 15/15. | Application rollout, for the service changes. The migrations are live. |
| **Messaging seat reopening** | The failing check reopened a seat after every seat was closed. That is an ended conversation, which the 9 Sept removal contract freezes for cleanup, so the test was obsolete. Exercising the real boundary found five defects. (1) Main direct messages had no database block guard: a send racing a block, or an edit after one, could land. (2) A message's asynchronous reopen could undo a close made after the send. (3) "Talk to X" returned the frozen, ended thread. (4) Block, ended-conversation and deletion-window refusals surfaced as 500. (5) A message stored as the conversation ended was reported as refused (409), inviting a duplicate retry. | Corrected check: a reopen inside a live conversation leaves the other seat closed. `main-message-block-guard-v1` is applied: it refuses a new or re-worded message between blocked participants, and representation-only updates stay exempt. Delivery reopens only seats closed before the send began. Direct-thread lookup skips ended conversations. Refusals map to 403 `blocked_user`, 409 `conversation_closed` and 403 `account_pending_deletion`. The sender's read marker after storage is best-effort. Two group-service checks now expect `purged: false` until the two-pass removal completes. | `messagingSeatAuthority` 15/15, sealed, two participants and an outsider, through handlers and the realtime hub.<br>• Positive: a conversation with the doorbell to the recipient only; one-sided close and reopen; delivery reopen with history.<br>• Negative: the outsider is refused; blocks refuse send, edit and new threads, and the database refuses a blocked insert with the service check skipped; the deletion window refuses; an ended conversation refuses reopen and send.<br>• Concurrency: close vs reopen 7/1, close vs send 10/2, block vs send 9/3 orderings, with no bypass; a stored-then-ended send returns 201.<br>• Maintenance: retire, restore and retire leave seats and doorbells unchanged.<br>Old proof 15/15; group-service proof 15/15. | Application rollout. The guard is live. |
| **Privacy P10/P12** | P10 said copies are "kept for seven days" and removed information remains "up to that period". The job kept the seven newest points by count, removed nothing while backups failed, kept older points after skipped days (a 10-day-old point after a gap, a 19-day-old one after failures in the controlled-clock contrast), and had no review for failures. P12 relied on "as this protection is rolled out", and "to send you a sign-in code" could read as decrypting a code. | The retention rule and review are implemented and installed; P10 and P12 are final, quoted below. Candidate `privacy:2026-09-13.r8:fe243316a59ba868` (new digest), with the redline and companion regenerated. `current`, `upcoming`, the release selection, T19 and history are unchanged. | Code: `infra/vps/recovery-backup.py` keeps the newest point of each of the last seven UTC days and removes the rest on every run. The most recent successful point is kept past the window while backups fail, the review is escalated, and the next success removes it. Tests: controlled-clock suite 9/9 on the workstation and on the server; a command-line failure on the server; one real run (2 points kept, 2 same-day duplicates removed, review clear); journal priorities 3/2 confirmed. Rollout mapping: P12's coverage is the state after HANDOFF steps 6–10, which were rehearsed on the changed SQL. | Your wording review and the publication and notice decision. P12 may become active only after steps 6–10 pass. |

## Account-deletion dispositions

| Field | Disposition | Why |
|---|---|---|
| `privacy_choices.user_id` | cascade | the person's own privacy choices end with the account |
| `learning_cleanup_state.user_id` | cascade | the same purge deletes every table the queue targets before the account row |
| `account_restore_restrictions.user_id` | purge | a restore restriction has nothing left to hide; `account_erasure_ledger` keeps the id from a later restore |
| `media_storage_references.owner_user_id` | anonymise | a reference kept by another member's surviving row keeps protecting the shared object |
| `friend_activity_events.friend_user_id` | purge | the departing person's own feed about others |
| the 21 "gone" columns | no change | all exist; the old census never read columns outside its name list |

Wider-scan note, unchanged: Verse structure rows (rooms, channels, invites) keep a creator id under the settled Verse
continuity rules.

## Final wording (candidate, awaiting your approval and the publication/notice process)

**#p10 — Retention, deletion and remaining copies** (appended as the section's last paragraph)

> Encrypted recovery copies of the database, stored files and service configuration are made daily. We keep at most one copy for each of the last seven days: each backup run removes copies from before that period, so a copy is normally removed about seven days after it was made. They are stored on the same server that runs the service, so they help recover from mistakes and software or data failures but would not survive the loss of that server together with its storage. Each copy is encrypted to a recovery key that is not kept on that server. If backups fail, older copies are still removed on that schedule, but the most recent successful copy is kept even when it is more than seven days old, so that the service can still be restored; each failure is flagged for review, and a copy kept this way is removed by the next successful backup. A restored copy is checked against current deletion and restriction records before it is used, so information you removed is not brought back into service, but the copy itself remains until it is removed as described here. Information removed from, or newly encrypted in, the live service can therefore remain in recovery copies for about seven days, or longer while backups are failing. This schedule covers only these recovery copies; other backup and migration copies are handled as described under “Backups and provider copies” above. The daily account counts described above are aggregate numbers and are kept while they are needed to operate the service.

**#p12 — International processing and security** (appended as the section's last paragraph)

> Some stored information is additionally protected with keys that Rora’s servers hold separately from the database. Sign-in session records, account email addresses, birthdays and the text of private messages and conversation previews are stored encrypted. Verification codes and invitation links are stored only as hashed values, which are used to check a code or link when it is presented; a hashed value is not decrypted. A copy of the database alone therefore reveals less. This is not end-to-end encryption: Rora’s systems decrypt the encrypted information when it is needed to provide the service, for example to show you your messages, to send a verification code to your email address, or for authorized staff to review a report. It does not cover everything Rora stores: posts and comments shown to their audience, usernames and profile details, attached files, and information about who communicated with whom and when are protected by access controls rather than by this additional protection. Encryption does not decide who may see information, and it does not replace the access limits, retention limits and audience choices described elsewhere in this notice.

Exact changes: [policy-redline.md](policy-redline.md) §0 (word-level against `6514b3ab595a06aa`), §A (against r7) and §B
(against the notice in effect). Complete text: [privacy-r8-proposed.md](privacy-r8-proposed.md).

## Commits, migrations, legal checks

- **Commits:** `e6377a28` (code, SQL, tests, retention job, bindings), `076fbc46` (candidate wording, redline,
  handoff, report, evidence) and `cdee4300` (re-records the `backend-logic/package.json` binding after the new test
  scripts). None is pushed.
- **Isolated environment:** torn down after the runs. The decrypted recovery point it was built from, its state file
  and the synthetic key file were deleted. Nothing private entered Git.
- **Applied to production through the ledger (14 Sept), `verify` 29/29:**
  - `2026-09-14:purge-detachment-guards-v1`: `77803e94a1305f22…`
  - `2026-09-14:admin-erasure-subject-address-v1`: `0a655c63626fe9da…`
  - `2026-09-14:main-message-block-guard-v1`: `23f19cc02267e540…`

  The sealed phase is not applied; its file is now `95d8382f7c804df9…`.
- **Recovery job:** installed script `6c3938074582517c…` equals the repository. The real run at 22:18 UTC succeeded
  (471 objects). The timer and schedule are unchanged.
- **Where the deletion worker runs:** only in `rora` (`node server.js`), which holds the application keys needed to
  open a sealed subject address. `scrapper` and `verse rec worker` start other scripts, and `audience daily` is a no-op
  (Railway start commands, read 14 Sept).
- **Build and integrity:**
  - The frontend build passes its legal integrity check.
  - `assertLegalArtifactIntegrity()` verifies 304 bound sources. Six changed bindings were re-recorded.
  - The Dockerfile check passes.
- **`checkLegalRelease.mjs`:** exactly the four existing prerequisites, all scoped to **activating the intended
  Terms r5 / Privacy r6 pair**. None gates the application rollout or this encryption work.
  - `release_prerequisites_unresolved`: `activationAllowed` is false.
  - `terms_selection_mismatch`: the Terms in effect are still `2026-03-12` during notice.
  - `privacy_selection_mismatch`: the Privacy notice in effect is still `2026-09-05`.
  - `release_evidence_incomplete`: ten owner-recorded flags are false: contact_and_market_scope, origin_and_cdn,
    retained_copies, deployed_scheduling, provider_configuration, mailbox_delivery, absence_and_removal,
    age_and_regions, advance_notice, admin_data_handling.
- **Regressions:** vitest 160/160 (20 files), `legalArtifactGuard` 2/2, `riskPolicyRelease` 1/1, archive proof 15 checks.

## The one sequence (HANDOFF §B; ⟳ = changed)

1. Preflight: ⟳ 29/29, and the backup review must be clear.
2. Your push. ⟳ It now also carries the closure fixes.
3. verify-deploy and the A01–A10 check.
4. Backfill.
5. A recovery point newer than the backfill, then seal-precheck: ⟳ the review must be clear.
6. apply-sealed. ⟳ The file changed; rehearsed with today's migrations present.
7. Your sealed modes.
8. verify-sealed-live.
9. retire.
10. post-verify: ⟳ the review must be clear.

⟳ Retained points can include one older than seven days while backups fail, so keys stay until no retained point
names them (§C). ⟳ Privacy r8 may become active only after step 10.

## Owner actions

1. **Retrieve the recovery bundle** (REPORT §3). Custody is still "prepared for owner retrieval"; no receipt exists.
2. **Review the Privacy r8 wording** above and decide on publication and notice.
3. **Decide disposal authorization for the inventoried old copies** (REPORT §5.4). Nothing was disposed of.
4. **Perform the application rollout** with HANDOFF §B.
